/**
 * Manufactorum 2.0: orders. A player's order is an unbinding request (flag `marketOrders` of the character, rules/market/orders.mjs); it books
 * nothing. The authoritative status lives in the GM-only journal `market-orders`; a mirror is written to the character for display.
 * Everything the player sends is untrusted: the executor looks at the item, the quality, the price, the right to buy, the stock and the Solar again.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { marketState, readPrivate, releaseItem, writePrivateKeys } from './location-store.mjs';
import { enqueue } from './intake.mjs';
import { modeFor } from './trade-service.mjs';
import { resolveLines, runOrder } from './order-service.mjs';
import * as O from '../rules/market/orders.mjs';

const RECORDS = 'market-orders';
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const setting = (k, d) => { try { return game.settings.get(SYSTEM_ID, k) ?? d; } catch { return d; } };
export const maxOpen = () => Math.max(1, Number(setting('marketMaxOpenOrders', O.DEFAULT_MAX_OPEN)) || O.DEFAULT_MAX_OPEN);

export function registerOrderSettings() {
    game.settings.register(SYSTEM_ID, 'marketMaxOpenOrders', { name: 'DH2.Market.Settings.MaxOrders', hint: 'DH2.Market.Settings.MaxOrdersHint', scope: 'world', config: true, type: Number, default: O.DEFAULT_MAX_OPEN, range: { min: 1, max: 100, step: 1 } });
}

/* ------------------------------ player ------------------------------ */

const records = () => readPrivate(RECORDS);
const mirrorOf = (actor) => actor?.getFlag?.(SYSTEM_ID, O.MIRROR_FLAG) ?? {};

/** The status of an order as the player sees it (the mirror written by the GM; an order the GM has not looked at is open) */
export const statusOf = (actor, orderId) => mirrorOf(actor)[orderId]?.status ?? 'open';

/** The orders of one character with their status (for the window) */
export function ordersOf(actor) {
    const mirror = mirrorOf(actor);
    return O.readRequests(actor?.getFlag?.(SYSTEM_ID, O.REQUEST_FLAG)).map((request) => ({ request, state: mirror[request.orderId] ?? { status: request.withdrawn ? 'cancelled' : 'open' } }));
}

/** The budget of a character: Solar minus the open orders (an aid, not a reservation) */
export function budgetOf(actor) {
    return O.budget(Number(accountOf(actor)?.balance) || 0, O.readRequests(actor?.getFlag?.(SYSTEM_ID, O.REQUEST_FLAG)), (r) => statusOf(actor, r.orderId));
}

/** Places an order. Only the character's owner; only when the trade mode allows orders; nothing is booked */
export async function placeOrder({ actor, entry, quality, quantity, quotedPrice }) {
    if (!actor?.isOwner && !game.user.isGM) return { ok: false, reason: 'owner' };
    if (modeFor(actor.id) === 'closed') return { ok: false, reason: 'closed' };
    const state = marketState();
    const raw = { orderId: foundry.utils.randomID(16), actorId: actor.id, userId: game.user.id, marketId: state.activeId, marketGeneration: state.visit?.visitId, itemUuid: entry.uuid ?? entry.key, name: entry.name, quality: quality ?? 'common', quantity, quotedPrice, createdAt: Date.now() };
    const open = (r) => O.OPEN.has(statusOf(actor, r.orderId)) && !r.withdrawn;
    const r = O.addRequest(actor.getFlag(SYSTEM_ID, O.REQUEST_FLAG), raw, { maxOpen: maxOpen(), isOpen: open });
    if (!r.ok) return { ok: false, reason: r.reason };
    await actor.setFlag(SYSTEM_ID, O.REQUEST_FLAG, r.list);
    notifyGM();
    return { ok: true, orderId: raw.orderId };
}

/** The owner withdraws an order that is still open (an order that the GM is processing or that is finished cannot be touched) */
export async function cancelOrder(actor, orderId) {
    if (!actor?.isOwner && !game.user.isGM) return false;
    if (!O.CANCELLABLE.has(statusOf(actor, orderId))) return false;
    await actor.setFlag(SYSTEM_ID, O.REQUEST_FLAG, O.withdraw(actor.getFlag(SYSTEM_ID, O.REQUEST_FLAG), orderId));
    notifyGM();
    return true;
}

/** The player agrees to the new price the GM named: the request gets the new quoted price and is open again */
export async function confirmPrice(actor, orderId) {
    const offer = mirrorOf(actor)[orderId]?.offer;
    if (!Number.isSafeInteger(offer) || statusOf(actor, orderId) !== 'priceChanged') return false;
    const list = O.readRequests(actor.getFlag(SYSTEM_ID, O.REQUEST_FLAG)).map((r) => (r.orderId === orderId ? { ...r, quotedPrice: offer } : r));
    await actor.setFlag(SYSTEM_ID, O.REQUEST_FLAG, list);
    notifyGM();
    return true;
}

/* ------------------------------ GM ------------------------------ */

const listeners = new Set();
export const onOrdersChanged = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const notifyGM = () => listeners.forEach((fn) => fn());
if (typeof Hooks !== 'undefined') Hooks.on('updateActor', (actor, change) => { if (change?.flags?.[SYSTEM_ID]?.[O.REQUEST_FLAG] !== undefined || change?.flags?.[SYSTEM_ID]?.[O.MIRROR_FLAG] !== undefined) notifyGM(); });

let chain = Promise.resolve();
/** One thing at a time: two clicks, two GM windows or "run all" together with a single order cannot overlap */
const serial = (fn) => (chain = chain.catch(() => {}).then(fn));

/** All orders of all characters with the record of the GM (GM only) */
export function allOrders() {
    if (!game.user.isGM) return [];
    const recs = records();
    const out = [];
    for (const actor of game.actors.filter((a) => a.type === 'acolyte')) {
        for (const request of O.readRequests(actor.getFlag(SYSTEM_ID, O.REQUEST_FLAG))) out.push({ actor, request, record: recs[request.orderId] ?? { status: request.withdrawn ? 'cancelled' : 'open' } });
    }
    return out;
}

/** The facts of one order, determined here (nothing of the request is believed except what was asked: item, quality, quantity) */
async function factsOf({ actor, request }) {
    const source = await fromUuid(request.itemUuid).catch(() => null);
    const itemOk = !!source && source.documentName === 'Item' && !!source.pack?.startsWith(SYSTEM_ID);
    if (!itemOk) return { itemOk: false };
    const [line] = await resolveLines([{ key: request.itemUuid, name: request.name, qty: request.quantity, quality: request.quality }], actor);
    const state = marketState();
    return {
        itemOk: true,
        qualityOk: line.status !== 'missingData',
        tradable: !['notTradable', 'tradeDisabled'].includes(line.status),
        rowStatus: line.free ? 'found' : line.status,
        unit: line.unit,
        stockKey: line.stockKey ? `${state.activeId}|${line.stockKey}` : null,
        stock: line.stock ?? null,
        actorKey: actor.id,
        balance: Number(accountOf(actor)?.balance) || 0,
        market: { locationId: state.activeId, visitId: state.visit?.visitId },
        requisition: ['outOfStock', 'retryPossible', 'unchecked'].includes(line.status),
        free: !!line.free,
        line,
    };
}

/** Dry run: analyses every open order and writes the result into the records (no Solar, no item, no stock is touched) */
export async function checkAll() {
    return serial(async () => {
        if (!game.user.isGM) return new Map();
        const all = allOrders().filter((o) => !O.FINAL.has(o.record.status));
        if (!all.length) return new Map(); // nothing to look at: nothing is written
        const facts = new Map();
        for (const o of all) facts.set(o.request.orderId, await factsOf(o));
        const result = O.analyse(all, facts);
        await storeAnalysis(all, result, facts);
        return result;
    });
}

async function storeAnalysis(all, result, facts) {
    const changed = {};
    const mirrors = new Map();
    for (const o of all) {
        const a = result.get(o.request.orderId);
        if (!a) continue;
        const keep = ['review'].includes(o.record.status) ? o.record.status : O.statusOfVerdict(a.verdict);
        const status = a.verdict === 'cancelled' ? 'cancelled' : o.record.status === 'priceChanged' && a.verdict === 'priceChanged' ? 'priceChanged' : keep;
        const rec = { ...o.record, status, reasons: a.reasons, unit: a.unit, total: a.total, checkedAt: Date.now(), ...(status === 'cancelled' ? { finishedAt: Date.now() } : {}) };
        if (a.verdict === 'priceChanged') rec.offer = a.unit;
        changed[o.request.orderId] = rec;
        const list = mirrors.get(o.actor.id) ?? { actor: o.actor, data: {} };
        list.data[o.request.orderId] = { status: rec.status, reasons: rec.reasons, total: rec.total, unit: rec.unit, offer: rec.offer ?? null, rejected: rec.rejectReason ?? '' };
        mirrors.set(o.actor.id, list);
    }
    await writePrivateKeys(RECORDS, changed); // only the records that were looked at, in one update
    for (const { actor, data } of mirrors.values()) await actor.setFlag(SYSTEM_ID, O.MIRROR_FLAG, { ...mirrorOf(actor), ...data });
    notifyGM();
}

/** What "run all valid" would do (shown to the GM first): the count and the sum */
export async function previewBatch() {
    const result = await checkAll();
    return { ...O.batchPlan(result), result };
}

async function setRecord(order, patch) {
    const rec = { ...order.record, ...patch };
    await writePrivateKeys(RECORDS, { [order.request.orderId]: rec });
    await order.actor.setFlag(SYSTEM_ID, O.MIRROR_FLAG, { ...mirrorOf(order.actor), [order.request.orderId]: { status: rec.status, reasons: rec.reasons ?? [], total: rec.total ?? null, unit: rec.unit ?? null, offer: rec.offer ?? null, rejected: rec.rejectReason ?? '' } });
    notifyGM();
}
const find = (orderId) => allOrders().find((o) => o.request.orderId === orderId);

/**
 * Executes ONE order through the central purchase (same flow as a direct purchase: debit, stock, items, journal).
 * Re-checks everything first; `assigned` = the GM chose this order in a conflict (competition for stock or Solar is the GM's decision then;
 * the booking still checks the stock and the Solar itself).
 */
export function executeOrder(orderId, { assigned = false } = {}) {
    return serial(async () => {
        if (!isExecutor()) return { ok: false, reason: 'noExecutor' };
        const order = find(orderId);
        if (!order || O.FINAL.has(order.record.status)) return { ok: false, reason: 'finished' };
        if (order.record.status === 'review') return { ok: false, reason: 'busy' };
        const facts = new Map([[orderId, await factsOf(order)]]);
        const a = O.analyse([order], facts).get(orderId);
        const soft = a.verdict === 'conflict' && assigned && a.reasons.every((r) => ['stockCompetition', 'sharedFunds'].includes(r));
        if (a.verdict !== 'valid' && !soft) {
            await setRecord(order, { status: O.statusOfVerdict(a.verdict), reasons: a.reasons, unit: a.unit, total: a.total, ...(a.verdict === 'priceChanged' ? { offer: a.unit } : {}) });
            return { ok: false, reason: a.verdict, reasons: a.reasons };
        }
        await setRecord(order, { status: 'review', reasons: [] });
        const f = facts.get(orderId);
        const result = await enqueue(() => runOrder({ actorId: order.actor.id, userId: order.request.userId ?? game.user.id, orderId, lines: [{ key: order.request.itemUuid, name: order.request.name, qty: order.request.quantity, quality: order.request.quality }] })).catch((e) => ({ status: 'failed', error: e })) ?? { status: 'failed' };
        if (result?.status === 'done') {
            await setRecord(order, { status: 'delivered', finishedAt: Date.now(), total: f.unit * order.request.quantity });
            return { ok: true };
        }
        const dup = result?.status === 'duplicate';
        await setRecord(order, dup ? { status: 'delivered', finishedAt: Date.now() } : { status: 'conflict', reasons: [result?.status ?? 'failed'] });
        return { ok: dup, reason: result?.status };
    });
}

/** "Run all valid": only orders without conflict; each one is checked again right before it is booked */
export async function executeAllValid() {
    const plan = await previewBatch();
    const done = [];
    const failed = [];
    for (const id of plan.ids) ((await executeOrder(id)).ok ? done : failed).push(id);
    return { done, failed };
}

/** Approval: the item needs the GM's word. A once-release for this character is issued; the order is checked again */
/** The record status that belongs to the verdict of a check */
export const statusFor = (verdict) => O.statusOfVerdict(verdict);

export async function approveOrder(orderId) {
    const order = find(orderId);
    if (!order || O.FINAL.has(order.record.status)) return false;
    await releaseItem(order.request.itemUuid, { actorId: order.actor.id, once: true });
    await setRecord(order, { status: 'open', approvedAt: Date.now() });
    await checkAll();
    return true;
}

export async function rejectOrder(orderId, reason = '') {
    const order = find(orderId);
    if (!order || O.FINAL.has(order.record.status)) return false;
    await setRecord(order, { status: 'rejected', rejectReason: String(reason).slice(0, 200), finishedAt: Date.now() });
    return true;
}

/** The GM names another unit price: the player has to agree again (the order is not run) */
export async function adjustPrice(orderId, unit) {
    const order = find(orderId);
    if (!order || O.FINAL.has(order.record.status) || !Number.isSafeInteger(unit) || unit < 1) return false;
    await setRecord(order, { status: 'priceChanged', offer: unit, reasons: ['priceChanged'] });
    return true;
}

/** Conflict on a limited stock: A is served, the others are rejected / wait (the GM picks; no order of arrival) */
export async function resolveConflict(winnerId, { rejectOthers = false, others = [] } = {}) {
    const r = await executeOrder(winnerId, { assigned: true });
    if (rejectOthers) for (const id of others.filter((x) => x !== winnerId)) await rejectOrder(id, T('Orders.Conflict.Lost'));
    return r;
}

/** Orders that need attention (the counter at the clock / in the window) */
export const attentionCount = () => allOrders().filter((o) => ['approval', 'conflict', 'requisition', 'priceChanged'].includes(o.record.status) || (o.record.status === 'open' && !o.request.withdrawn && !o.record.checkedAt)).length;

/** Cleanup of finished orders: removes the request and the record after the retention (preview first); open orders and conflicts never */
export async function pruneOrders({ apply = false, now = Date.now() } = {}) {
    if (!game.user.isGM) return [];
    const recs = records();
    const ids = O.prunable(recs, now);
    if (apply && ids.length) {
        for (const actor of game.actors.filter((a) => a.type === 'acolyte')) {
            const list = O.readRequests(actor.getFlag(SYSTEM_ID, O.REQUEST_FLAG));
            if (list.some((r) => ids.includes(r.orderId))) await actor.setFlag(SYSTEM_ID, O.REQUEST_FLAG, list.filter((r) => !ids.includes(r.orderId)));
            const m = mirrorOf(actor);
            if (ids.some((id) => m[id])) await actor.setFlag(SYSTEM_ID, O.MIRROR_FLAG, Object.fromEntries(Object.entries(m).filter(([id]) => !ids.includes(id))));
        }
        await writePrivateKeys(RECORDS, {}, ids);
    }
    return ids;
}
