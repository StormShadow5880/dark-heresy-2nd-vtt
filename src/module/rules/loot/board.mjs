/**
 * Treasure board (pure): the loot of a scene is collected on ONE board that all players see live.
 * Players only MARK what they want (claims); the GM decides disputes and closes the board; only then items and Solar are delivered.
 *
 * Board: { v, id, name, status: 'draft'|'open'|'closed', openedAt, closedAt, players: { userId: { actorId, name, img, color } },
 *          lines: [{ id, kind: 'item'|'ammo', source, name, img, type, qty, data, loaded?, linkedTo?, claims: [actorId], assignee, delivered }],
 *          money: { total, claims: { actorId: amount }, delivered: { actorId: amount } } }
 * `data` is a SNAPSHOT of the item (toObject) taken when the line was added: the source token may be deleted afterwards.
 * PLAYERS are frozen when the board is opened: each active user takes part ONLY with the character the user has at that moment; every claim is
 * bound to that character, a later change of the user's character moves nothing. Users without a valid character only watch.
 * Money: free to share, everybody enters what they take; the sum of all entries never exceeds the pool.
 */
import { normalizeStage } from '../market/stages.mjs';
import { LOOTABLE_TYPES, isLootable } from './lootable.mjs';
import { zonesOfItem } from './zones.mjs';
import { lineKey } from './loot-damage.mjs';
import { conditionOf, isState, writeCondition } from './condition.mjs';

export { LOOTABLE_TYPES, isLootable };

const randomId = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = '';
    for (let i = 0; i < 12; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
};
const deep = (v) => JSON.parse(JSON.stringify(v));
const isInt = (n) => Number.isSafeInteger(n) && n >= 0;

export function emptyBoard({ id = randomId(), name = '', now = null } = {}) {
    return { v: 1, id, name, status: 'draft', openedAt: null, closedAt: null, createdAt: now, players: {}, lines: [], money: { total: 0, claims: {}, delivered: {} } };
}

/** Repairs a stored board (a missing field never breaks the window) */
export function normalizeBoard(raw) {
    if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.lines)) return null;
    const b = deep(raw);
    b.status = ['draft', 'open', 'closed'].includes(b.status) ? b.status : 'draft';
    b.players = b.players && typeof b.players === 'object' && !Array.isArray(b.players) ? b.players : {};
    b.money = { total: isInt(b.money?.total) ? b.money.total : 0, claims: b.money?.claims ?? {}, delivered: b.money?.delivered ?? {} };
    b.lines = b.lines.filter((l) => l && l.id).map((l) => ({ claims: [], assignee: null, delivered: null, qty: 1, ...l, claims: Array.isArray(l.claims) ? l.claims : [] }));
    return b;
}

const quantityOf = (data) => (isInt(Number(data?.system?.quantity)) && Number(data.system.quantity) > 0 ? Number(data.system.quantity) : 1);

/**
 * The lines of ONE actor's items (complete item data). A weapon with loaded ammunition becomes two lines: the weapon (without the
 * ammunition and with an empty clip, so nothing is counted twice) and an own ammunition line that remembers the weapon.
 * Items that are not lootable are skipped and counted in `skipped`.
 */
export function linesFromItems(source, items, { newId = randomId, deathId = null, hands = {}, tokenUuid = null } = {}) {
    const lines = [];
    let skipped = 0;
    for (const raw of items ?? []) {
        if (!isLootable(raw)) { skipped += 1; continue; }
        const data = deep(raw);
        const id = newId();
        const where = zonesOfItem(data, { hand: hands });
        // originKey: stable, never changes when a stack is split or the line is added again (the loot damage is stored under it)
        const line = { id, kind: 'item', source, name: data.name, img: data.img ?? '', type: data.type, qty: quantityOf(data), stage: normalizeStage(data.system?.availability), sourceUuid: data._stats?.compendiumSource ?? null, data, claims: [], assignee: null, delivered: null, originKey: deathId ? lineKey(deathId, raw._id ?? data._id) : null, origin: tokenUuid, where };
        lines.push(line);
        if (data.type === 'weapon') {
            const nested = data.flags?.['dark-heresy-2nd']?.nested ?? [];
            const ammo = nested.filter((n) => n?.type === 'ammunition');
            if (ammo.length) {
                data.flags['dark-heresy-2nd'].nested = nested.filter((n) => n?.type !== 'ammunition');
                const loaded = Number(data.system?.clip?.value) || 0;
                if (data.system?.clip) data.system.clip.value = 0;
                ammo.forEach((a, i) => lines.push({ id: newId(), kind: 'ammo', source, name: a.name, img: a.img ?? '', type: 'ammunition', qty: quantityOf(a), stage: normalizeStage(a.system?.availability), sourceUuid: a._stats?.compendiumSource ?? null, data: deep(a), loaded: i === 0 ? loaded : 0, linkedTo: id, claims: [], assignee: null, delivered: null, originKey: deathId ? lineKey(deathId, raw._id ?? data._id, a._id ?? `ammo${i}`) : null, origin: tokenUuid, where }));
            }
        }
    }
    return { lines, skipped };
}

export function addLines(board, lines) {
    if (board.status === 'closed') return { ok: false, reason: 'closed' };
    board.lines.push(...lines);
    return { ok: true };
}

export function addMoney(board, amount) {
    if (board.status === 'closed') return { ok: false, reason: 'closed' };
    const n = Number(amount);
    if (!isInt(n) || n <= 0) return { ok: false, reason: 'amount' };
    board.money.total += n;
    return { ok: true };
}

/** The pool can only be lowered down to what is already taken */
export function setMoneyTotal(board, amount) {
    if (board.status === 'closed') return { ok: false, reason: 'closed' };
    const n = Number(amount);
    if (!isInt(n)) return { ok: false, reason: 'amount' };
    if (n < moneyTaken(board)) return { ok: false, reason: 'taken' };
    board.money.total = n;
    return { ok: true };
}

export const moneyTaken = (board) => Object.values(board.money.claims).reduce((s, v) => s + (Number(v) || 0), 0);
export const moneyRest = (board) => board.money.total - moneyTaken(board);

const find = (board, id) => board.lines.find((l) => l.id === id);

/** The character a user takes part with (frozen at the opening), or null: that user only watches */
export const actorOfUser = (board, userId) => board.players?.[userId]?.actorId ?? null;
export const isParticipant = (board, actorId) => !!actorId && Object.values(board.players ?? {}).some((p) => p.actorId === actorId);
export const playerOfActor = (board, actorId) => Object.entries(board.players ?? {}).map(([userId, p]) => ({ userId, ...p })).find((p) => p.actorId === actorId) ?? null;

export function removeLine(board, lineId) {
    const line = find(board, lineId);
    if (!line) return { ok: false, reason: 'line' };
    if (board.status === 'closed' || line.delivered) return { ok: false, reason: 'closed' };
    board.lines = board.lines.filter((l) => l.id !== lineId && l.linkedTo !== lineId);
    return { ok: true };
}

/** Splits `qty` pieces off a stack into a new line (the GM shares a stack); claims of the old line are reset */
export function splitLine(board, lineId, qty, { newId = randomId } = {}) {
    const line = find(board, lineId);
    const n = Number(qty);
    if (!line) return { ok: false, reason: 'line' };
    if (board.status === 'closed' || line.delivered) return { ok: false, reason: 'closed' };
    if (!isInt(n) || n < 1 || n >= line.qty) return { ok: false, reason: 'amount' };
    const copy = { ...deep(line), id: newId(), qty: n, claims: [], assignee: null, delivered: null, linkedTo: undefined };
    copy.data.system = { ...copy.data.system, quantity: n };
    line.qty -= n;
    line.data.system = { ...line.data.system, quantity: line.qty };
    line.claims = [];
    line.assignee = null;
    board.lines.splice(board.lines.indexOf(line) + 1, 0, copy);
    return { ok: true, id: copy.id };
}

/** A player marks a line for a character. A line the GM already assigned, or delivered, cannot be marked. */
export function claimLine(board, lineId, actorId) {
    const line = find(board, lineId);
    if (!line) return { ok: false, reason: 'line' };
    if (board.status !== 'open') return { ok: false, reason: 'not-open' };
    if (line.delivered || line.assignee) return { ok: false, reason: 'taken' };
    if (!actorId || !isParticipant(board, actorId)) return { ok: false, reason: 'not-participant' };
    if (!line.claims.includes(actorId)) line.claims.push(actorId);
    return { ok: true };
}

export function unclaimLine(board, lineId, actorId) {
    const line = find(board, lineId);
    if (!line) return { ok: false, reason: 'line' };
    if (board.status !== 'open') return { ok: false, reason: 'not-open' };
    if (line.delivered) return { ok: false, reason: 'taken' };
    line.claims = line.claims.filter((a) => a !== actorId);
    return { ok: true };
}

/** What a character takes of the money (0 removes the entry); the sum of all entries never exceeds the pool */
export function setMoneyClaim(board, actorId, amount) {
    if (board.status !== 'open') return { ok: false, reason: 'not-open' };
    const n = Number(amount);
    if (!actorId || !isParticipant(board, actorId)) return { ok: false, reason: 'not-participant' };
    if (!isInt(n)) return { ok: false, reason: 'amount' };
    if (board.money.delivered[actorId]) return { ok: false, reason: 'taken' };
    const others = moneyTaken(board) - (Number(board.money.claims[actorId]) || 0);
    if (others + n > board.money.total) return { ok: false, reason: 'exceeds', available: Math.max(0, board.money.total - others) };
    if (n === 0) delete board.money.claims[actorId];
    else board.money.claims[actorId] = n;
    return { ok: true };
}

/** GM: decides a line for one character (or clears the decision with null). Claims stay visible. */
export function assignLine(board, lineId, actorId) {
    const line = find(board, lineId);
    if (!line) return { ok: false, reason: 'line' };
    if (board.status === 'closed' || line.delivered) return { ok: false, reason: 'closed' };
    if (actorId && !isParticipant(board, actorId)) return { ok: false, reason: 'not-participant' };
    line.assignee = actorId || null;
    return { ok: true };
}

/** The character that gets the line: the GM's decision, else the only one who marked it, else nobody */
export function winnerOf(line) {
    if (line.assignee) return line.assignee;
    return line.claims.length === 1 ? line.claims[0] : null;
}

/** 'delivered' | 'assigned' | 'disputed' | 'claimed' | 'free' */
export function lineState(line) {
    if (line.delivered) return 'delivered';
    if (line.assignee) return 'assigned';
    if (line.claims.length > 1) return 'disputed';
    if (line.claims.length === 1) return 'claimed';
    return 'free';
}

/** The board can be closed when no line is disputed */
export function canClose(board) {
    const disputed = board.lines.filter((l) => lineState(l) === 'disputed').map((l) => l.id);
    return { ok: board.status === 'open' && !disputed.length, disputed, reason: board.status !== 'open' ? 'not-open' : disputed.length ? 'disputed' : null };
}

/** Who gets what (nothing is changed): per character the lines and the Solar; lines nobody took; the rest of the pool */
export function closePlan(board) {
    const perActor = {};
    const get = (id) => (perActor[id] ??= { items: [], solar: 0 });
    const notTaken = [];
    for (const l of board.lines) {
        if (l.delivered) continue;
        const w = winnerOf(l);
        if (w) get(w).items.push(l.id);
        else notTaken.push(l.id);
    }
    for (const [id, n] of Object.entries(board.money.claims)) if (!board.money.delivered[id] && Number(n) > 0) get(id).solar = Number(n);
    return { perActor, notTaken, rest: moneyRest(board) };
}

export const markDelivered = (board, lineId, info) => { const l = find(board, lineId); if (l) l.delivered = info; };
export const markMoneyDelivered = (board, actorId, amount) => { board.money.delivered[actorId] = amount; };

/**
 * Opens (GM): from now on the players see the board and can mark. `players` = [{ userId, actorId, name, img, color }] of the ACTIVE users
 * with a valid character at this moment; they are frozen here.
 */
export function openBoard(board, now = null, players = []) {
    if (board.status === 'closed') return { ok: false, reason: 'closed' };
    if (board.status === 'draft') board.players = Object.fromEntries(players.filter((p) => p.userId && p.actorId).map((p) => [p.userId, { actorId: p.actorId, name: p.name ?? '', img: p.img ?? '', color: p.color ?? '' }]));
    board.status = 'open';
    board.openedAt ??= now;
    return { ok: true };
}

/** GM: takes in users that are not on the board yet (late joiners). Seats already given are never changed. */
export function syncPlayers(board, players = []) {
    if (board.status !== 'open') return { ok: false, reason: 'not-open' };
    let added = 0;
    for (const p of players) {
        if (!p.userId || !p.actorId || board.players[p.userId] || isParticipant(board, p.actorId)) continue;
        board.players[p.userId] = { actorId: p.actorId, name: p.name ?? '', img: p.img ?? '', color: p.color ?? '' };
        added += 1;
    }
    return { ok: true, added };
}

/** A new board; only when there is none or the last one is closed */
export function newBoard(existing, { name = '', now = null, id } = {}) {
    if (existing && existing.status !== 'closed') return { ok: false, reason: 'exists' };
    return { ok: true, board: emptyBoard({ id, name, now }) };
}

/** Closed: the board stays visible (seal, protocol); the item snapshots are no longer needed and are dropped */
export function closeBoard(board, now = null) {
    board.status = 'closed';
    board.closedAt = now;
    for (const l of board.lines) {
        if (l.data) l.condition = conditionOf(l.data).state; // the protocol keeps the state, not the item
        l.data = null;
    }
}

/** Operations that every participant may send; the others are GM only */
export const PLAYER_OPS = Object.freeze(['claim', 'unclaim', 'money']);

/**
 * The ONE place that decides what an operation does to the board (pure; the executor GM applies it and saves the result).
 * op: { op, args }, ctx: { userId, isGM, active (bool, default true), players: [...] for `open` / `syncPlayers`, now }
 * Players never name the character: it is the one frozen for the user, so nobody can act for somebody else.
 * @returns {{ ok: boolean, reason?: string, available?: number, board?: object, opened?: boolean }}
 */
export function applyOp(board, { op, args = {} }, ctx = {}) {
    const { userId, isGM = false, active = true, players = [], now = null } = ctx;
    if (!PLAYER_OPS.includes(op) && !isGM) return { ok: false, reason: 'gm-only' };
    if (op === 'new') {
        const r = newBoard(board, { name: String(args.name ?? ''), now });
        return r.ok ? { ok: true, board: r.board } : r;
    }
    if (!board) return { ok: false, reason: 'no-board' };
    let r = { ok: true };
    if (PLAYER_OPS.includes(op)) {
        if (!active) return { ok: false, reason: 'inactive' };
        const actorId = actorOfUser(board, userId);
        if (!actorId) return { ok: false, reason: 'not-participant' };
        if (op === 'claim') r = claimLine(board, args.lineId, actorId);
        else if (op === 'unclaim') r = unclaimLine(board, args.lineId, actorId);
        else r = setMoneyClaim(board, actorId, args.amount);
    } else if (op === 'addLines') r = addLines(board, Array.isArray(args.lines) ? args.lines : []);
    else if (op === 'addMoney') r = addMoney(board, args.amount);
    else if (op === 'setMoneyTotal') r = setMoneyTotal(board, args.amount);
    else if (op === 'remove') r = removeLine(board, args.lineId);
    else if (op === 'split') r = splitLine(board, args.lineId, args.qty);
    else if (op === 'assign') r = assignLine(board, args.lineId, args.actorId || null);
    else if (op === 'unwear') { // legacy: a line that carries an old craftsmanship wear marker (no new ones are made)
        const l = board.lines.find((x) => x.id === args.lineId);
        if (!l) r = { ok: false, reason: 'line' };
        else if (board.status === 'closed' || l.delivered) r = { ok: false, reason: 'closed' };
        else if (l.wear) { l.data.system = { ...l.data.system, craftsmanship: l.wear.from }; l.wear = null; }
    } else if (op === 'setCondition') { // GM: the final state of an item is the GM's word (keeps the cause, marks the line as set by hand)
        const l = board.lines.find((x) => x.id === args.lineId);
        if (!l?.data) r = { ok: false, reason: 'line' };
        else if (board.status === 'closed' || l.delivered) r = { ok: false, reason: 'closed' };
        else if (!isState(args.state)) r = { ok: false, reason: 'amount' };
        else {
            const before = conditionOf(l.data).state;
            writeCondition(l.data, args.state, l.damage?.cause ?? 'manual');
            l.baseCondition ??= before;
            l.damage = { cause: l.damage?.cause ?? null, previous: l.damage?.previous ?? before, manual: true };
        }
    } else if (op === 'rename') board.name = String(args.name ?? '');
    else if (op === 'syncPlayers') r = syncPlayers(board, players);
    else if (op === 'open') {
        r = openBoard(board, now, players);
        if (r.ok) return { ...r, board, opened: true };
    } else return { ok: false, reason: 'unknown-op' };
    return r.ok ? { ...r, board } : r;
}
