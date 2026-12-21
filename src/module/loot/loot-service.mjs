/**
 * Treasure board: storage and the executor side (Foundry glue; the rules are in rules/loot/board.mjs).
 * The OPEN board is one world setting (only a GM writes it, every client reads it and repaints on `createSetting` / `updateSetting`).
 * Players and a second GM window send their wishes to the executor GM (actions/gm-executor.mjs), which checks WHO may do WHAT and writes.
 * A closed board goes to the GM-only journal "Dark Heresy: loot log (GM only)" and a summary card to the chat.
 */
import { migrateBoard } from '../rules/loot/migrate.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { book } from '../rules/solar.mjs';
import { cloneItemData } from '../rules/item-copy.mjs';
import { itemsForLine } from '../rules/creator-equipment.mjs';
import * as B from '../rules/loot/board.mjs';
import { rollLoot, typesOf } from '../rules/loot/tables.mjs';
import { planLootDamage, mergeResults, applyPlan } from '../rules/loot/loot-damage.mjs';
import { writeCondition, conditionOf } from '../rules/loot/condition.mjs';
import { withoutTaken, overviewRow, editRow } from '../rules/loot/salvage.mjs';
import { ZONES } from '../rules/loot/zones.mjs';
import { handsOfActor, handOfWeapon } from '../rules/hands.mjs';
import { describeWeapon } from '../rules/hands.mjs';
import { isOneHanded } from '../rules/combat-talents.mjs';
import { correctCause, publicPart, DEATH_FLAG, isLive } from '../rules/death-record.mjs';
import { recordOf, recordDeath } from '../combat/death-service.mjs';
import * as store from './death-store.mjs';

export const LOOT_BOARD = 'lootBoard';
const SOCKET = `system.${SYSTEM_ID}`;
const T = (k, p) => tr(`DH2.Loot.${k}`, p);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export function registerLootSettings() {
    game.settings.register(SYSTEM_ID, LOOT_BOARD, { scope: 'world', config: false, type: Object, default: {} });
    // the key `lootWear` of the older craftsmanship wear is reused: same meaning (damage of the loot on or off), the thresholds of the old rule are gone
    game.settings.register(SYSTEM_ID, 'lootWear', { name: 'DH2.Loot.Damage.On', hint: 'DH2.Loot.Damage.OnHint', scope: 'world', config: true, type: Boolean, default: true });
    game.settings.register(SYSTEM_ID, 'lootAnimations', { name: 'DH2.Loot.Damage.Animations', hint: 'DH2.Loot.Damage.AnimationsHint', scope: 'world', config: true, type: Boolean, default: true });
    game.settings.register(SYSTEM_ID, 'lootSounds', { name: 'DH2.Loot.Sounds', hint: 'DH2.Loot.SoundsHint', scope: 'client', config: true, type: Boolean, default: true });
    game.settings.register(SYSTEM_ID, 'lootCompact', { name: 'DH2.Loot.Compact', hint: 'DH2.Loot.CompactHint', scope: 'client', config: true, type: Boolean, default: true });
    game.settings.register(SYSTEM_ID, 'lootHideDestroyed', { name: 'DH2.Loot.HideDestroyed', hint: 'DH2.Loot.HideDestroyedHint', scope: 'client', config: true, type: Boolean, default: false });
    game.settings.register(SYSTEM_ID, 'lootReduceMotion', { name: 'DH2.Loot.ReduceMotion', hint: 'DH2.Loot.ReduceMotionHint', scope: 'client', config: true, type: Boolean, default: false });
}

/** The current board (open or draft), or null */
export const currentBoard = () => B.normalizeBoard(game.settings.get(SYSTEM_ID, LOOT_BOARD));
const save = (board) => game.settings.set(SYSTEM_ID, LOOT_BOARD, board ?? {});

/** The seats of the board: active users (not GMs) whose current character is an acolyte they own. Frozen when the board is opened. */
export function seatsNow() {
    const out = [];
    for (const u of game.users) {
        if (!u.active || u.isGM) continue;
        const actor = u.character;
        if (!actor || actor.type !== 'acolyte' || !actor.testUserPermission(u, 'OWNER')) continue;
        out.push({ userId: u.id, actorId: actor.id, name: actor.name, img: actor.img, color: u.color?.css ?? String(u.color ?? '') });
    }
    return out;
}

/* --------------------------------- executor --------------------------------- */

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | loot', e)));

/** Tells a user why something was refused (a notice on THAT client, in its language) */
function notice(userId, key, params = {}) {
    if (userId === game.user.id) return ui.notifications.warn(T(key, params));
    game.socket.emit(SOCKET, { type: 'loot-notice', userId, key, params });
}

const REASONS = { 'gm-only': 'GmOnly', exists: 'BoardExists', 'no-board': 'NoBoardNow' };

async function run(d) {
    const user = game.users.get(d.userId);
    if (!user) return;
    if (d.op === 'discard') return user.isGM ? save(null) : notice(d.userId, 'GmOnly');
    const board = currentBoard();
    if (d.op === 'close') {
        if (!user.isGM) return notice(d.userId, 'GmOnly');
        if (!board || board.status === 'closed') return;
        return closeBoard(board, d.userId);
    }
    if (d.op === 'reassess') {
        if (!user.isGM) return notice(d.userId, 'GmOnly');
        return reassess(board, d.args ?? {});
    }
    const seats = d.op === 'open' || d.op === 'syncPlayers' ? seatsNow() : [];
    const r = B.applyOp(board, { op: d.op, args: d.args ?? {} }, { userId: d.userId, isGM: user.isGM, active: user.active, players: seats, now: game.time.worldTime });
    if (!r.ok) return notice(d.userId, REASONS[r.reason] ?? `Rejected.${r.reason}`, { available: r.available ?? '' });
    await save(r.board);
    if (r.opened) game.socket.emit(SOCKET, { type: 'loot-opened', boardId: r.board.id });
}

const shared = (d) => enqueue(() => runOnce({ id: d.opId, kind: 'loot', label: d.op }, () => run(d)));

/**
 * The GM corrects the cause (zone, area) of a death whose loot is already on the board: the SAME rolls are read on the new table; lines the GM set by hand
 * keep their state; only lines never rolled before get a new roll.
 */
async function reassess(board, { deathId, cause = null, zone = null, area = false }) {
    if (!board || board.status === 'closed' || !deathId) return;
    const lines = board.lines.filter((l) => !l.delivered && l.originKey?.startsWith(`${deathId}:`) && l.data);
    if (!lines.length) return;
    const entry = await store.entryOf(deathId);
    const overrides = Object.fromEntries(lines.filter((l) => l.damage?.manual && l.originKey).map((l) => [l.originKey, conditionOf(l.data).state]));
    const plan = planLootDamage(lines, { cause, zone, area: !!area }, entry?.results ?? {}, { overrides });
    applyPlan(lines, plan.entries, writeCondition);
    await store.mutate((all) => (all[deathId] ? { ...all, [deathId]: { ...all[deathId], results: mergeResults(all[deathId].results, plan.results), record: correctCause(all[deathId].record, { cause, hitLocation: zone, areaOfEffect: !!area }) } } : all));
    try {
        const tokenDoc = entry?.tokenUuid ? await fromUuid(entry.tokenUuid) : null;
        const rec = tokenDoc ? recordOf(tokenDoc) : null;
        if (rec) await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, publicPart(correctCause(rec, { cause, hitLocation: zone, areaOfEffect: !!area })));
    } catch { /* the token is gone: the board keeps everything it needs */ }
    await save(board);
}

/** Delivers one line to a character (once: an item carries the id of its line) */
async function deliverLine(board, line, actor) {
    const mark = `${board.id}:${line.id}`;
    const have = actor.items.find((i) => i.getFlag(SYSTEM_ID, 'lootLine') === mark);
    if (have) return [have];
    const base = line.data;
    const data = [];
    for (const x of itemsForLine({ name: line.name, quantity: line.qty }, base, base)) {
        const { data: d } = cloneItemData({ ...x, _id: undefined }, { quantity: x.system.quantity });
        d.flags = { ...(d.flags ?? {}), [SYSTEM_ID]: { ...(d.flags?.[SYSTEM_ID] ?? {}), lootLine: mark } };
        data.push(d);
    }
    return actor.createEmbeddedDocuments('Item', data);
}

/** Executor: delivers everything the plan says; every delivered part is saved at once, so a repeated close never gives twice */
async function closeBoard(board, userId) {
    const check = B.canClose(board);
    if (!check.ok) return notice(userId, check.reason === 'disputed' ? 'CloseDisputed' : 'Rejected.not-open');
    const plan = B.closePlan(board);
    const problems = [];
    for (const [actorId, part] of Object.entries(plan.perActor)) {
        const actor = game.actors.get(actorId);
        if (!actor) { problems.push(actorId); continue; }
        for (const lineId of part.items) {
            const line = board.lines.find((l) => l.id === lineId);
            try {
                const created = await deliverLine(board, line, actor);
                B.markDelivered(board, lineId, { actorId, actorName: actor.name, items: created.map((i) => i.id) });
                await save(board);
            } catch (e) { console.error('Dark Heresy 2e | loot delivery', e); problems.push(line.name); }
        }
        if (part.solar > 0) {
            const res = book(accountOf(actor), { id: `loot:${board.id}:${actorId}`, kind: 'earn', amount: part.solar, who: 'loot', note: board.name || 'Loot', at: game.time?.worldTime ?? null });
            if (res.ok) await actor.update({ 'system.solar': res.account.balance, [`flags.${SYSTEM_ID}.solarLog`]: res.account.log });
            if (res.ok || res.reason === 'duplicate') { B.markMoneyDelivered(board, actorId, part.solar); await save(board); } else problems.push(`${actor.name}: Solar`);
        }
    }
    if (problems.length) { ui.notifications.warn(T('CloseProblems', { list: problems.join(', ') })); return; }
    B.closeBoard(board, game.time.worldTime);
    await rememberDistributed(board).catch((e) => console.warn('Dark Heresy 2e | loot memory', e));
    await writeLog(board);
    await chatSummary(board);
    // the closed board STAYS (seal, protocol for everybody) until the GM starts a new one
    await save(board);
}

/* ----------------------------------- log ------------------------------------ */

async function logDoc() {
    let doc = game.journal?.find((j) => j.getFlag(SYSTEM_ID, 'lootStore'));
    if (!doc) doc = await JournalEntry.create({ name: 'Dark Heresy: loot log (GM only)', ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { [SYSTEM_ID]: { lootStore: true } } });
    return doc;
}

/** Closed boards, newest first (without the item data: only what was decided) */
export function readLog() {
    const doc = game.journal?.find((j) => j.getFlag(SYSTEM_ID, 'lootStore'));
    try { return JSON.parse(doc?.getFlag(SYSTEM_ID, 'lootJson') ?? '[]'); } catch { return []; }
}

async function writeLog(board) {
    const names = (id) => game.actors.get(id)?.name ?? id;
    const entry = {
        id: board.id, name: board.name, openedAt: board.openedAt, closedAt: board.closedAt, at: Date.now(),
        lines: board.lines.map((l) => ({ name: l.name, qty: l.qty, source: l.source, kind: l.kind, claims: l.claims.map(names), to: l.delivered?.actorName ?? null, state: l.condition ?? 'intact', cause: l.damage?.cause ?? null, manual: l.damage?.manual ? 1 : undefined })),
        money: { total: board.money.total, taken: Object.entries(board.money.delivered).map(([id, n]) => ({ actor: names(id), amount: n })), rest: B.moneyRest(board) },
    };
    const doc = await logDoc();
    await doc.setFlag(SYSTEM_ID, 'lootJson', JSON.stringify([entry, ...readLog()].slice(0, 100)));
}

async function chatSummary(board) {
    const byActor = new Map();
    for (const l of board.lines) if (l.delivered) (byActor.get(l.delivered.actorName) ?? byActor.set(l.delivered.actorName, []).get(l.delivered.actorName)).push(`${l.qty > 1 ? `${l.qty}× ` : ''}${l.name}${l.condition && l.condition !== 'intact' ? ` (${T(`Condition.${l.condition}`)})` : ''}`);
    for (const [id, n] of Object.entries(board.money.delivered)) { const nm = game.actors.get(id)?.name ?? id; (byActor.get(nm) ?? byActor.set(nm, []).get(nm)).push(`${n} Solar`); }
    const left = board.lines.filter((l) => !l.delivered).map((l) => l.name);
    const rows = [...byActor].map(([n, ls]) => `<p class="dh-note"><b>${esc(n)}</b>: ${esc(ls.join(', '))}</p>`).join('');
    await ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(T('Title'))}${board.name ? `: ${esc(board.name)}` : ''}</div>${rows}${left.length ? `<p class="dh-note">${esc(T('NotTaken'))}: ${esc(left.join(', '))}</p>` : ''}</div>` });
}

/* ---------------------------------- client ---------------------------------- */

/** Every client asks through here (op: see run) */
export function lootOp(op, args = {}) {
    const d = { type: 'loot-op', op, args, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(d);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(d);
}

/** Loot damage (house rule) on or off */
export const wearOn = () => game.settings.get(SYSTEM_ID, 'lootWear');

/** The hand of every equipped weapon of an actor: { itemId: 'primary' | 'off' | 'both' } (nothing known: no entry) */
function handsOf(actor) {
    try {
        const resolved = handsOfActor(actor, SYSTEM_ID);
        const out = {};
        for (const w of actor.items.filter((i) => i.type === 'weapon' && i.system.equipped)) {
            const hand = handOfWeapon(resolved, { id: w.id, oneHanded: isOneHanded(describeWeapon(w)) });
            if (hand) out[w.id] = hand;
        }
        return out;
    } catch { return {}; }
}

/** The enemy tokens of a selection with what is known about their death (for the overview of the salvage dialog) */
export async function salvageRows(tokens) {
    const all = await store.readAll();
    const done = (rec) => !!rec?.lootProcessed;
    return tokens.filter((t) => t.actor && t.actor.type !== 'acolyte').map((t) => {
        const rec = recordOf(t.document ?? t);
        const live = isLive(rec) ? rec : null;
        return { id: t.id, token: t, ...overviewRow({ tokenName: t.name || t.actor.name, record: live, processed: done(live) }), deathId: live?.deathId ?? null, entry: live ? all[live.deathId] ?? null : null };
    });
}

/**
 * Salvage: builds the lines of the chosen enemies with the loot damage (house rule). Nothing of the source token changes except the death record
 * (public part on the token, rolls in the GM store). Rolls that exist are never rolled again; items already on the board or distributed are skipped.
 * @param rows rows of the overview after the GM's edits (cause, zone, area, skip)
 * @param mode 'auto' | 'manual' | 'none'
 * @returns {{ lines, skipped, summary: object[] }}
 */
export async function salvageTokens(rows, mode = 'auto') {
    const board = currentBoard();
    const boardKeys = new Set((board?.lines ?? []).map((l) => l.originKey).filter(Boolean));
    const lines = [];
    const summary = [];
    let skipped = 0;
    for (const row of rows) {
        const tokenDoc = row.token.document ?? row.token;
        const actor = row.token.actor;
        if (!actor) continue;
        // the death record of this token (a defeated enemy from before the system gets one now, marked as manual)
        let rec = recordOf(tokenDoc);
        if (!isLive(rec)) {
            const made = await recordDeath({ tokenUuid: tokenDoc.uuid, eventId: `salvage:${board?.id ?? 'none'}:${tokenDoc.id}`, lootCause: row.cause, hitLocation: row.zone, areaOfEffect: row.area, deathTrigger: 'manual', resolution: 'manual', silent: true, force: true, role: actor.system?.type ?? null });
            rec = made ? recordOf(tokenDoc) : null;
        } else if (row.cause !== rec.lootCause || (row.zone ?? null) !== (rec.hitLocation ?? null) || !!row.area !== !!rec.areaOfEffect) {
            const fixed = correctCause(rec, { cause: row.cause, hitLocation: row.zone ?? rec.hitLocation, areaOfEffect: row.area });
            await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, publicPart(fixed));
            await store.mutate((all) => (all[fixed.deathId] ? { ...all, [fixed.deathId]: { ...all[fixed.deathId], record: { ...all[fixed.deathId].record, ...correctCause(all[fixed.deathId].record, { cause: row.cause, hitLocation: row.zone ?? rec.hitLocation, areaOfEffect: row.area }) } } } : all));
            rec = fixed;
        }
        const deathId = rec?.deathId ?? null;
        const entry = deathId ? await store.entryOf(deathId) : null;
        const made = B.linesFromItems(row.token.name || actor.name, actor.items.map((i) => i.toObject()), { deathId, hands: handsOf(actor), tokenUuid: tokenDoc.uuid });
        const fresh = withoutTaken(made.lines, boardKeys, new Set(Object.keys(entry?.done ?? {})));
        skipped += made.skipped;
        const info = { name: row.token.name || actor.name, cause: row.cause, items: fresh.length, damaged: 0, destroyed: 0, rolled: 0, review: 0 };
        if (wearOn() && mode === 'auto' && !row.skip && deathId) {
            const plan = planLootDamage(fresh, { cause: row.cause, zone: row.zone, area: !!row.area }, entry?.results ?? {});
            applyPlan(fresh, plan.entries, writeCondition);
            await store.mutate((all) => (all[deathId] ? { ...all, [deathId]: { ...all[deathId], results: mergeResults(all[deathId].results, plan.results) } } : all));
            info.rolled = plan.rolled;
            info.review = plan.needsReview;
            info.damaged = plan.entries.filter((e) => e.final === 'damaged' && e.previous !== 'damaged').length;
            info.destroyed = plan.entries.filter((e) => e.final === 'destroyed' && e.previous !== 'destroyed').length;
        }
        if (deathId) {
            await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, { ...publicPart(rec), lootProcessed: true, lootBoardId: board?.id ?? null });
            await store.mutate((all) => (all[deathId] ? { ...all, [deathId]: { ...all[deathId], boardId: board?.id ?? null } } : all));
        }
        lines.push(...fresh);
        summary.push(info);
    }
    return { lines, skipped, summary };
}

/** The distributed lines are remembered per death: they are never salvaged again (executor, at the close of the board) */
async function rememberDistributed(board) {
    const keys = board.lines.filter((l) => l.delivered && l.originKey).map((l) => l.originKey);
    if (!keys.length) return;
    await store.mutate((all) => {
        const next = { ...all };
        for (const k of keys) {
            const deathId = k.split(':')[0];
            if (next[deathId]) next[deathId] = { ...next[deathId], done: { ...(next[deathId].done ?? {}), [k]: 1 } };
        }
        return next;
    });
}

export function registerLoot() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'loot-op' && isExecutor()) shared(data);
        if (data?.type === 'loot-opened' && !game.user.isGM) openForPlayer();
        if (data?.type === 'loot-notice' && data.userId === game.user.id) ui.notifications.warn(T(data.key, data.params));
    });
    // the very first save CREATES the setting document (createSetting), later saves update it (updateSetting)
    for (const h of ['createSetting', 'updateSetting']) Hooks.on(h, (s) => { if (s.key === `${SYSTEM_ID}.${LOOT_BOARD}`) ui.controls?.render?.(); });
    // somebody comes online later: the executor adds that seat (existing seats never change)
    const sync = () => { if (isExecutor() && currentBoard()?.status === 'open') lootOp('syncPlayers'); };
    Hooks.on('userConnected', (u, connected) => connected && sync());
    Hooks.on('updateUser', (u, change) => 'character' in change && sync());
    // an older stored board gets its stable origin keys once (rules/loot/migrate.mjs); nothing is rolled, nothing is reopened
    if (isExecutor()) {
        const stored = currentBoard();
        const m = stored?.id ? migrateBoard(stored) : { changed: false };
        if (m.changed) save(m.board).catch((e) => console.warn('Dark Heresy 2e | loot board migration', e));
    }
    // joining later: a notice instead of forcing the window open
    const b = currentBoard();
    if (b?.status === 'open' && !game.user.isGM) ui.notifications.info(T('OpenNotice'));
}

async function openForPlayer() {
    const { LootWindow } = await import('./loot-window.mjs');
    LootWindow.open();
}

/* ----------------------------- random loot (tables) ----------------------------- */

const LOOT_PACK = `${SYSTEM_ID}.loot-tables`;
let tableCache = null;

/** The tables of the compendium as { type: [{ range, loot }] } */
async function lootTables() {
    if (tableCache) return tableCache;
    const pack = game.packs.get(LOOT_PACK);
    if (!pack) return null;
    const out = {};
    for (const doc of await pack.getDocuments()) {
        const type = doc.getFlag(SYSTEM_ID, 'lootType');
        if (type) out[type] = doc.results.map((r) => ({ range: r.range, loot: r.getFlag(SYSTEM_ID, 'loot') ?? { kind: 'none' } }));
    }
    return (tableCache = out);
}

/** Rolls the random loot of the selected tokens and puts it on the board (GM). Returns { lines, money, tokens } */
export async function rollRandomLoot(tokens) {
    const tables = await lootTables();
    if (!tables || !Object.keys(tables).length) { ui.notifications.warn(T('RandomNoTables')); return null; }
    const die = (n) => Math.floor(Math.random() * n) + 1;
    const lines = [];
    let money = 0;
    for (const t of tokens) {
        const actor = t.actor;
        if (!actor || actor.type === 'acolyte') continue;
        const hints = { traits: actor.items.filter((i) => i.type === 'trait').map((i) => i.name), faction: actor.system.faction, subfaction: actor.system.subfaction };
        const r = rollLoot({ types: typesOf(actor.system.lootTypes, hints), role: actor.system.type, tables, die });
        money += r.money;
        const datas = [];
        for (const it of r.items) {
            const pack = game.packs.get(`${SYSTEM_ID}.${it.pack}`);
            const entry = pack?.index.find((e) => e.name === it.name);
            const doc = entry ? await pack.getDocument(entry._id) : null;
            if (!doc) continue;
            const data = doc.toObject();
            data.system = { ...data.system, quantity: it.qty };
            data._stats = { ...(data._stats ?? {}), compendiumSource: doc.uuid };
            datas.push(data);
        }
        lines.push(...B.linesFromItems(T('RandomSource', { name: t.name || actor.name }), datas).lines);
    }
    return { lines, money };
}
