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
            return isId(data.itemUuid) ? { ...base, itemUuid: data.itemUuid, actorId: isId(data.actorId) ? data.actorId : null, ...(typeof data.quality === 'string' ? { quality: data.quality.slice(0, 12) } : {}) } : null;
        case 'market-order': {
            if (!isId(data.actorId) || !isId(data.orderId) || !Array.isArray(data.lines) || !data.lines.length || data.lines.length > MAX_LINES) return null;
            if (!data.lines.every((l) => l && isId(l.key) && isQty(l.qty))) return null;
            return { ...base, actorId: data.actorId, orderId: data.orderId, lines: data.lines.map((l) => ({ key: l.key, name: text(l.name), qty: l.qty, ...(isId(l.profile) ? { profile: l.profile } : {}), ...(typeof l.quality === 'string' ? { quality: l.quality.slice(0, 12) } : {}) })) };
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
            return isId(data.actorId) && isId(data.itemUuid) ? { ...base, actorId: data.actorId, itemUuid: data.itemUuid, quality: typeof data.quality === 'string' && data.quality.length <= 12 ? data.quality : 'common', qty: Number.isInteger(data.qty) && data.qty >= 1 && data.qty <= 99 ? data.qty : 1 } : null;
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
