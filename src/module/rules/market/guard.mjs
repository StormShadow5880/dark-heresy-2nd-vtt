/**
 * Manufactorum: multiplayer safety (pure). Everything a client sends is checked in form here before the executor does anything; the content
 * (prices, availability, rights) is decided again by the executor and never taken from the request.
 */
import { MAX_LINES } from './cart.mjs';
import { MAX_QTY } from './pricing.mjs';

const isId = (x) => typeof x === 'string' && x.length > 0 && x.length <= 200;
const isQty = (x) => Number.isInteger(x) && x >= 1 && x <= MAX_QTY;
const text = (x) => String(x ?? '').slice(0, 120);

/** The market the client looked at: if the GM moved on meanwhile, a purchase or sale is refused (nothing is booked at a place the buyer did not see) */
export const stampOf = (state) => ({ locationId: state?.activeId ?? null, visitId: state?.visit?.visitId ?? null });
export const sameMarket = (stamp, current) => !!stamp && stamp.locationId === current.locationId && stamp.visitId === current.visitId;

/**
 * @returns the cleaned request, or null when it is malformed
 */
export function cleanRequest(data) {
    if (!data || typeof data !== 'object' || !isId(data.opId) || !isId(data.userId)) return null;
    const base = { type: data.type, opId: data.opId, userId: data.userId, stamp: data.stamp && typeof data.stamp === 'object' ? { locationId: data.stamp.locationId ?? null, visitId: data.stamp.visitId ?? null } : null };
    switch (data.type) {
        case 'market-check':
            return isId(data.itemUuid) ? { ...base, itemUuid: data.itemUuid, actorId: isId(data.actorId) ? data.actorId : null } : null;
        case 'market-order': {
            if (!isId(data.actorId) || !isId(data.orderId) || !Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
            if (!data.lines.every((l) => l && isId(l.key) && isQty(l.qty))) return null;
            return { ...base, actorId: data.actorId, orderId: data.orderId, lines: data.lines.map((l) => ({ key: l.key, name: text(l.name), qty: l.qty, ...(isId(l.profile) ? { profile: l.profile } : {}) })) };
        }
        case 'market-service':
            // a service request: the service (uuid), who pays, and for a quote service the price the GM named (a whole number of Solar)
            if (!isId(data.actorId) || !isId(data.orderId) || !isId(data.serviceKey)) return null;
            if (data.quote !== undefined && data.quote !== null && !(Number.isSafeInteger(data.quote) && data.quote >= 1)) return null;
            return { ...base, actorId: data.actorId, orderId: data.orderId, serviceKey: data.serviceKey, quote: data.quote ?? null };
        case 'sale-search':
            return isId(data.actorId) && isId(data.itemId) && isQty(data.qty) ? { ...base, actorId: data.actorId, itemId: data.itemId, qty: data.qty } : null;
        case 'sale-push':
            return isId(data.actorId) && isId(data.saleId) && Number.isInteger(data.expectPushes) && data.expectPushes >= 0 ? { ...base, actorId: data.actorId, saleId: data.saleId, expectPushes: data.expectPushes } : null;
        case 'sale-accept':
        case 'sale-cancel':
            return isId(data.actorId) && isId(data.saleId) ? { ...base, actorId: data.actorId, saleId: data.saleId } : null;
        case 'acq-request':
            return isId(data.actorId) && isId(data.itemUuid) ? { ...base, actorId: data.actorId, itemUuid: data.itemUuid } : null;
        case 'acq-approve':
            return isId(data.requestId) && Number.isInteger(data.modifier) && Math.abs(data.modifier) <= 100 ? { ...base, requestId: data.requestId, modifier: data.modifier } : null;
        case 'acq-decline':
            return isId(data.requestId) ? { ...base, requestId: data.requestId } : null;
        case 'market-preroll':
            return base;
        case 'market-undo':
            return isId(data.entryId) ? { ...base, entryId: data.entryId } : null;
        default:
            return null;
    }
}

/** A user may not send more than `max` requests per `windowMs` (a stuck button or a script must not flood the GM); `now` in ms of the real clock */
export function throttle(log, userId, now, { max = 12, windowMs = 10000 } = {}) {
    const recent = (log.get(userId) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
        log.set(userId, recent);
        return false;
    }
    log.set(userId, [...recent, now]);
    return true;
}

/** Two GMs changing the locations at the same time: the second writer sees that the revision moved and must reload */
export const revConflict = (expected, actual) => (Number(expected) || 0) !== (Number(actual) || 0);
export const nextRev = (state) => (Number(state?.rev) || 0) + 1;
