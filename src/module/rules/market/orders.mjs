/**
 * Manufactorum 2.0: orders (pure). An order is an UNBINDING REQUEST of a player. It books nothing: no Solar, no item, no stock, no reservation.
 *
 * Two places, two trust levels:
 *  - the REQUEST lives in a flag of the character (a player can write it) and is untrusted: the executor reads only what is listed in
 *    cleanRequest() and decides everything else (price, right to buy, stock, Solar) again;
 *  - the AUTHORITATIVE record lives in the GM-only journal and decides the status; a mirror of it is written to the character for display.
 * A player can only withdraw an order that is still open (`withdrawn` in his own request); an order that the GM already processes is not
 * touched by that.
 */
import { MAX_QTY } from './pricing.mjs';
import { isQuality } from './craftsmanship.mjs';

export const SCHEMA = 1;
export const REQUEST_FLAG = 'marketOrders';
export const MIRROR_FLAG = 'marketOrderStatus';
export const DEFAULT_MAX_OPEN = 20;

/** open: not processed; review: the GM processes it right now; approval: a decision of the GM is needed; requisition: an acquisition test is pending;
 *  conflict: stock / funds / rights are a problem; priceChanged: the player has to agree again */
export const STATUS = Object.freeze(['open', 'review', 'approval', 'requisition', 'conflict', 'priceChanged', 'delivered', 'rejected', 'cancelled', 'expired']);
export const OPEN = new Set(['open', 'review', 'approval', 'requisition', 'conflict', 'priceChanged']);
export const FINAL = new Set(['delivered', 'rejected', 'cancelled', 'expired']);
/** What a player may withdraw: not an order that is being processed or is finished */
export const CANCELLABLE = new Set(['open', 'approval', 'requisition', 'conflict', 'priceChanged']);

const text = (v, n = 200) => String(v ?? '').slice(0, n);
const isId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 200;

/** A request of a player in its clean form; anything that is not exactly that is refused (null) */
export function cleanRequest(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const quantity = raw.quantity;
    if (!isId(raw.orderId) || !isId(raw.itemUuid) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_QTY) return null;
    const quality = String(raw.quality ?? 'common').toLowerCase();
    if (!isQuality(quality)) return null;
    const quoted = raw.quotedPrice;
    return {
        schemaVersion: SCHEMA,
        orderId: text(raw.orderId, 40),
        actorId: isId(raw.actorId) ? raw.actorId : null,
        userId: isId(raw.userId) ? raw.userId : null,
        marketId: isId(raw.marketId) ? raw.marketId : null,
        marketGeneration: isId(raw.marketGeneration) ? raw.marketGeneration : null,
        itemUuid: raw.itemUuid,
        name: text(raw.name, 120),
        quality,
        quantity,
        profile: isId(raw.profile) ? raw.profile : null,
        quotedPrice: Number.isSafeInteger(quoted) && quoted >= 0 ? quoted : null,
        createdAt: Number.isFinite(Number(raw.createdAt)) ? Number(raw.createdAt) : 0, // informational only: no priority, no ownership
        withdrawn: raw.withdrawn === true,
        type: 'purchase',
    };
}

export const readRequests = (list) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : []).map(cleanRequest).filter((r) => r && !seen.has(r.orderId) && seen.add(r.orderId));
};

/** Adds a request. The same order id is kept once; at most `maxOpen` open requests per character */
export function addRequest(list, raw, { maxOpen = DEFAULT_MAX_OPEN, isOpen = () => true } = {}) {
    const q = readRequests(list);
    const r = cleanRequest(raw);
    if (!r) return { ok: false, reason: 'invalid', list: q };
    if (q.some((x) => x.orderId === r.orderId)) return { ok: true, repeated: true, list: q };
    if (q.filter((x) => isOpen(x)).length >= Math.max(1, maxOpen)) return { ok: false, reason: 'full', list: q };
    return { ok: true, repeated: false, list: [...q, r] };
}

/** The player withdraws a still open request (marks his own request; the GM record is never overwritten by it) */
export const withdraw = (list, orderId) => readRequests(list).map((r) => (r.orderId === orderId ? { ...r, withdrawn: true } : r));
export const dropRequest = (list, orderId) => readRequests(list).filter((r) => r.orderId !== orderId);

/** The order budget: balance minus the sum of the open regular orders (a helper for the player, never a lock) */
export function budget(balance, requests, statusOf = () => 'open') {
    const open = requests.filter((r) => OPEN.has(statusOf(r)) && !r.withdrawn);
    const reserved = open.reduce((n, r) => n + (Number.isSafeInteger(r.quotedPrice) ? r.quotedPrice * r.quantity : 0), 0);
    return { reserved, free: (Number(balance) || 0) - reserved, count: open.length };
}

/**
 * The verdict for every open order, from facts that the executor determined itself (never from the request).
 * @param orders [{ request, record }] record = authoritative { status, ... }
 * @param facts Map orderId -> { itemOk, qualityOk, tradable, rowStatus, unit, stockKey, stock (number | null = unlimited), balance, market: { locationId, visitId }, requisition }
 * @returns Map orderId -> { verdict: 'valid' | 'conflict' | 'approval' | 'priceChanged' | 'requisition' | 'cancelled', reasons: string[], unit, total }
 */
export function analyse(orders, facts) {
    const out = new Map();
    const candidates = [];
    for (const { request: r, record } of orders) {
        if (FINAL.has(record?.status)) continue;
        const f = facts.get(r.orderId);
        const base = { reasons: [], unit: f?.unit ?? null, total: f?.unit != null ? f.unit * r.quantity : null };
        if (r.withdrawn) { out.set(r.orderId, { ...base, verdict: 'cancelled' }); continue; }
        if (!f || !f.itemOk) { out.set(r.orderId, { ...base, verdict: 'conflict', reasons: ['itemMissing'] }); continue; }
        if (!f.qualityOk) { out.set(r.orderId, { ...base, verdict: 'conflict', reasons: ['quality'] }); continue; }
        if (!f.tradable) { out.set(r.orderId, { ...base, verdict: 'conflict', reasons: ['notTradable'] }); continue; }
        if (['approval', 'authorization', 'exotic'].includes(f.rowStatus)) { out.set(r.orderId, { ...base, verdict: 'approval', reasons: [f.rowStatus] }); continue; }
        if (['outOfStock', 'retryPossible', 'unchecked'].includes(f.rowStatus)) { out.set(r.orderId, { ...base, verdict: f.requisition ? 'requisition' : 'conflict', reasons: f.requisition ? ['requisition'] : ['unavailable'] }); continue; }
        if (!['found', 'always'].includes(f.rowStatus) || !Number.isSafeInteger(f.unit) || f.unit < 1) { out.set(r.orderId, { ...base, verdict: 'conflict', reasons: ['notTradable'] }); continue; }
        const reasons = [];
        if (r.marketId !== null && (r.marketId !== f.market?.locationId || (r.marketGeneration !== null && r.marketGeneration !== f.market?.visitId))) reasons.push('marketChanged');
        if (r.quotedPrice !== null && r.quotedPrice !== f.unit) { out.set(r.orderId, { ...base, verdict: 'priceChanged', reasons: ['priceChanged', ...reasons] }); continue; }
        if (f.stock !== null && f.stock !== undefined && r.quantity > f.stock) reasons.push('stock');
        if (f.balance < base.total) reasons.push('funds');
        if (reasons.length) { out.set(r.orderId, { ...base, verdict: 'conflict', reasons }); continue; }
        candidates.push({ r, f, base });
    }
    // several orders on the same limited stock: nobody is preferred (no order of arrival, no client time stamp), all of them are conflicts
    const demand = new Map();
    for (const { r, f } of candidates) if (f.stockKey && f.stock !== null && f.stock !== undefined) demand.set(f.stockKey, (demand.get(f.stockKey) ?? 0) + r.quantity);
    // several orders of one character on one balance
    const spent = new Map();
    for (const { r, f, base } of candidates) spent.set(f.actorKey ?? r.actorId, (spent.get(f.actorKey ?? r.actorId) ?? 0) + base.total);
    for (const { r, f, base } of candidates) {
        const reasons = [];
        if (f.stockKey && demand.has(f.stockKey) && demand.get(f.stockKey) > f.stock) reasons.push('stockCompetition');
        if ((spent.get(f.actorKey ?? r.actorId) ?? 0) > f.balance) reasons.push('sharedFunds');
        out.set(r.orderId, reasons.length ? { ...base, verdict: 'conflict', reasons } : { ...base, verdict: 'valid', reasons: [] });
    }
    return out;
}

/** What "run all valid" would do: the ids, the count and the total (shown to the GM before anything is booked) */
export function batchPlan(analysis) {
    const ids = [...analysis].filter(([, a]) => a.verdict === 'valid').map(([id]) => id);
    return { ids, count: ids.length, total: ids.reduce((n, id) => n + (analysis.get(id).total ?? 0), 0) };
}

/** The status an analysis result gives the authoritative record */
export const statusOfVerdict = (verdict) => ({ valid: 'open', conflict: 'conflict', approval: 'approval', priceChanged: 'priceChanged', requisition: 'requisition', cancelled: 'cancelled' }[verdict] ?? 'open');

/* ---------------------------------- retention (chapter 17.2) ---------------------------------- */
export const RETENTION_DAYS = Object.freeze({ delivered: 30, rejected: 30, cancelled: 7, expired: 7 });
const DAY = 86400000;

/** Which records can be removed: finished ones past their time. Open ones, conflicts and unclear transactions are never touched. */
export function prunable(records, now, { keep = {} } = {}) {
    const days = { ...RETENTION_DAYS, ...keep };
    return Object.entries(records ?? {}).filter(([, rec]) => FINAL.has(rec?.status) && Number.isFinite(rec.finishedAt) && now - rec.finishedAt > (days[rec.status] ?? 30) * DAY).map(([id]) => id);
}

/**
 * Migration of the old waiting orders (flag `marketQueue`: lines of a whole cart, placed while no GM was there) into the new orders:
 * one unbinding order per line, quality as asked or Common. The old flag is NOT touched (non-destructive); an order id is migrated once.
 * @returns {{ requests: object[], migrated: number, skipped: number }}
 */
export function migrateQueue(queue, existing, { marketId = null, marketGeneration = null } = {}) {
    const have = new Set(readRequests(existing).map((r) => r.orderId));
    const out = [];
    let skipped = 0;
    for (const entry of Array.isArray(queue) ? queue : []) {
        (Array.isArray(entry?.lines) ? entry.lines : []).forEach((line, i) => {
            const id = `${String(entry.orderId ?? '').slice(0, 30)}-m${i}`;
            const r = have.has(id) ? null : cleanRequest({ orderId: id, actorId: null, userId: entry.userId, marketId, marketGeneration, itemUuid: line?.key, name: line?.name, quality: line?.quality ?? 'common', quantity: line?.qty, quotedPrice: null, createdAt: entry.at });
            if (!r) { skipped += 1; return; }
            have.add(id);
            out.push(r);
        });
    }
    return { requests: out, migrated: out.length, skipped };
}
