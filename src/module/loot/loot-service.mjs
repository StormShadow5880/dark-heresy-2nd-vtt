/**
 * Treasure board: storage and the executor side (Foundry glue; the rules are in rules/loot/board.mjs).
 * The OPEN board is one world setting (only a GM writes it, every client reads it and repaints on `createSetting` / `updateSetting`).
 * Players and a second GM window send their wishes to the executor GM (actions/gm-executor.mjs), which checks WHO may do WHAT and writes.
 * A closed board goes to the GM-only journal "Dark Heresy: loot log (GM only)" and a summary card to the chat.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { book } from '../rules/solar.mjs';
import { cloneItemData } from '../rules/item-copy.mjs';
import { itemsForLine } from '../rules/creator-equipment.mjs';
import * as B from '../rules/loot/board.mjs';
import { rollLoot, typesOf } from '../rules/loot/tables.mjs';

export const LOOT_BOARD = 'lootBoard';
const SOCKET = `system.${SYSTEM_ID}`;
const T = (k, d) => tr(`DH2.Loot.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export function registerLootSettings() {
    game.settings.register(SYSTEM_ID, LOOT_BOARD, { scope: 'world', config: false, type: Object, default: {} });
}

/** The current board (open or draft), or null */
export const currentBoard = () => B.normalizeBoard(game.settings.get(SYSTEM_ID, LOOT_BOARD));
const save = (board) => game.settings.set(SYSTEM_ID, LOOT_BOARD, board ?? {});

/** The characters of ACTIVE players (not GMs): who can take part. For a player only the own ones. */
export function claimants(user = game.user) {
    return game.actors.filter((a) => {
        if (a.type !== 'acolyte') return false;
        if (user.isGM) return game.users.some((u) => u.active && !u.isGM && a.testUserPermission(u, 'OWNER'));
        return a.testUserPermission(user, 'OWNER');
    });
}

/* --------------------------------- executor --------------------------------- */

const PLAYER_OPS = new Set(['claim', 'unclaim', 'money']);
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | loot', e)));
const tell = (userId, text) => ChatMessage.create({ content: `<div class="dh-ui dh-card"><p class="dh-note">${esc(text)}</p></div>`, whisper: [userId] });

/** May this user mark for this character? */
function mayMark(user, actor) {
    if (!user || actor?.type !== 'acolyte') return false;
    if (user.isGM) return true;
    return user.active && actor.testUserPermission(user, 'OWNER');
}

async function run(d) {
    const user = game.users.get(d.userId);
    if (!user) return;
    const a = d.args ?? {};
    if (!PLAYER_OPS.has(d.op) && !user.isGM) return tell(d.userId, T('GmOnly'));
    let board = currentBoard();
    if (d.op === 'new') {
        if (board) return tell(d.userId, T('BoardExists'));
        board = B.emptyBoard({ name: String(a.name ?? ''), now: game.time.worldTime });
        return save(board);
    }
    if (!board) return;
    let r = { ok: true };
    if (d.op === 'claim' || d.op === 'unclaim' || d.op === 'money') {
        const actor = game.actors.get(a.actorId);
        if (!mayMark(user, actor)) return tell(d.userId, T('NotYours'));
        if (d.op === 'claim') r = B.claimLine(board, a.lineId, actor.id);
        else if (d.op === 'unclaim') r = B.unclaimLine(board, a.lineId, actor.id);
        else r = B.setMoneyClaim(board, actor.id, a.amount);
    } else if (d.op === 'addLines') r = B.addLines(board, Array.isArray(a.lines) ? a.lines : []);
    else if (d.op === 'addMoney') r = B.addMoney(board, a.amount);
    else if (d.op === 'setMoneyTotal') r = B.setMoneyTotal(board, a.amount);
    else if (d.op === 'remove') r = B.removeLine(board, a.lineId);
    else if (d.op === 'split') r = B.splitLine(board, a.lineId, a.qty);
    else if (d.op === 'assign') r = B.assignLine(board, a.lineId, a.actorId || null);
    else if (d.op === 'rename') board.name = String(a.name ?? '');
    else if (d.op === 'open') {
        r = B.openBoard(board, game.time.worldTime);
        if (r.ok) game.socket.emit(SOCKET, { type: 'loot-opened', boardId: board.id });
    } else if (d.op === 'discard') return save(null);
    else if (d.op === 'close') return closeBoard(board, d.userId);
    else return;
    if (!r.ok) return tell(d.userId, T(`Rejected.${r.reason}`, T('Rejected.other')));
    return save(board);
}

const shared = (d) => enqueue(() => runOnce({ id: d.opId, kind: 'loot', label: d.op }, () => run(d)));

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
    if (!check.ok) return tell(userId, T(check.reason === 'disputed' ? 'CloseDisputed' : 'Rejected.not-open'));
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
    await writeLog(board);
    await chatSummary(board);
    await save(null);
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
        lines: board.lines.map((l) => ({ name: l.name, qty: l.qty, source: l.source, kind: l.kind, claims: l.claims.map(names), to: l.delivered?.actorName ?? null })),
        money: { total: board.money.total, taken: Object.entries(board.money.delivered).map(([id, n]) => ({ actor: names(id), amount: n })), rest: B.moneyRest(board) },
    };
    const doc = await logDoc();
    await doc.setFlag(SYSTEM_ID, 'lootJson', JSON.stringify([entry, ...readLog()].slice(0, 100)));
}

async function chatSummary(board) {
    const byActor = new Map();
    for (const l of board.lines) if (l.delivered) (byActor.get(l.delivered.actorName) ?? byActor.set(l.delivered.actorName, []).get(l.delivered.actorName)).push(`${l.qty > 1 ? `${l.qty}× ` : ''}${l.name}`);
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

/** The lines of the tokens (snapshot now; the tokens may disappear later) */
export function linesOfTokens(tokens) {
    const lines = [];
    let skipped = 0;
    for (const t of tokens) {
        const actor = t.actor;
        if (!actor) continue;
        const r = B.linesFromItems(t.name || actor.name, actor.items.map((i) => i.toObject()));
        lines.push(...r.lines);
        skipped += r.skipped;
    }
    return { lines, skipped };
}

export function registerLoot() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'loot-op' && isExecutor()) shared(data);
        if (data?.type === 'loot-opened' && !game.user.isGM) openForPlayer();
    });
    // the very first save CREATES the setting document (createSetting), later saves update it (updateSetting)
    for (const h of ['createSetting', 'updateSetting']) Hooks.on(h, (s) => { if (s.key === `${SYSTEM_ID}.${LOOT_BOARD}`) ui.controls?.render?.(); });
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
            datas.push(data);
        }
        lines.push(...B.linesFromItems(T('RandomSource', { name: t.name || actor.name }), datas).lines);
    }
    return { lines, money };
}
