/**
 * Manufactorum: prices (pure). Buy: list price, flaw (halved, rounded up), location factor (rounded up to whole Solar per piece), quantity.
 * Sell: half of the list price rounded up (core book), each push halves again and makes a buyer one tier easier; the location sell factor is applied last.
 * Solar are whole numbers. Missing, invalid or negative prices cannot be traded; a price of 0 only with an explicit free issue.
 */
import { clampIndex, indexOfStage, normalizeStage, stageAt } from './stages.mjs';
import { craftOf } from './availability.mjs';

export const MAX_QTY = 9999;

export const validPrice = (p) => Number.isSafeInteger(p) && p > 0;
const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);

/** The list price after the craftsmanship: a flaw halves it (rounded up), a quality doubles it (core book p. 121-122) */
export function listAfterCraft(listPrice, craftsmanship) {
    const c = craftOf(craftsmanship);
    let p = Number(listPrice);
    for (let i = 0; i < c.halvings; i++) p = ceilDiv(p, 2);
    for (let i = 0; i < c.doublings; i++) p *= 2;
    return p;
}

/** A whole percent factor (100 = unchanged); anything else is refused */
export const validFactor = (f) => Number.isInteger(f) && f > 0 && f <= 10000;

/**
 * Buying: list price -> craftsmanship -> location factor (whole Solar up per piece) -> haggling (discount, or a surcharge after a lost test) -> quantity.
 * @returns {{ ok, reason?: 'price'|'factor'|'qty', unit?, total? }}
 */
export function buyPrice({ listPrice, craftsmanship = 'Common', factorPercent = 100, discountPercent = 0, surchargePercent = 0, qty = 1, free = false }) {
    const list = Number(listPrice);
    if (free && list === 0) return { ok: true, unit: 0, total: 0 };
    if (!validPrice(list)) return { ok: false, reason: 'price' };
    if (!validFactor(factorPercent)) return { ok: false, reason: 'factor' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { ok: false, reason: 'qty' };
    let unit = listAfterCraft(list, craftsmanship);
    unit = ceilDiv(unit * factorPercent, 100);
    if (discountPercent > 0 && discountPercent < 100) unit = ceilDiv(unit * (100 - discountPercent), 100);
    if (surchargePercent > 0) unit = ceilDiv(unit * (100 + surchargePercent), 100);
    const total = unit * qty;
    if (!validPrice(unit) || !Number.isSafeInteger(total)) return { ok: false, reason: 'price' };
    return { ok: true, unit, total };
}

/** Each voluntary halving of the price makes a buyer easier to find by this many stages (variant B of the GM, final) */
export const PUSH_STAGES = 2;

/**
 * The stage of a BUYER after `pushes` price reductions: two stages easier each time (variant B), never below ubiquitous. The ladder goes through
 * every stage up to unique (a buyer search is not the purchase of goods).
 *   nextAvailability = Math.max(0, currentAvailability - 2)
 */
export function buyerTierAfterPushes(tier, pushes) {
    const key = normalizeStage(tier);
    if (!key) return null;
    return stageAt(clampIndex(indexOfStage(key) - PUSH_STAGES * Math.max(0, Math.trunc(Number(pushes) || 0))));
}

/**
 * Selling, in this order: list price -> craftsmanship -> half (rounded up) -> [buyer search] -> pushes (each halves again, rounded up) ->
 * location sell factor (once) -> haggling bonus (only when the GM configured one) -> piece price. The quantity is multiplied by the caller.
 * @param itemTier the tier of the buyer search before any push (the effective tier of the item)
 * @returns {{ ok, unit?, regular?, buyerTier?, pushes? }}  regular = the offer without pushes
 */
export function sellOffer({ listPrice, craftsmanship = 'Common', factorPercent = 100, pushes = 0, itemTier = 'scarce', haggleBonusPercent = 0 }) {
    const list = Number(listPrice);
    if (!validPrice(list)) return { ok: false, reason: 'price' };
    if (!validFactor(factorPercent)) return { ok: false, reason: 'factor' };
    const n = Math.max(0, Math.trunc(Number(pushes) || 0));
    const regularBase = ceilDiv(listAfterCraft(list, craftsmanship), 2);
    let base = regularBase;
    for (let i = 0; i < n; i++) base = ceilDiv(base, 2);
    let unit = ceilDiv(base * factorPercent, 100);
    if (haggleBonusPercent > 0) unit = ceilDiv(unit * (100 + haggleBonusPercent), 100);
    return { ok: unit >= 1, unit, regular: ceilDiv(regularBase * factorPercent, 100), buyerTier: buyerTierAfterPushes(itemTier, n), pushes: n };
}

/**
 * A push is only offered after a failed buyer search, and only while it can still change something: the buyer must not already be ubiquitous
 * (no stage left to gain). A further halving that would improve neither the price nor the buyer is never offered.
 */
export function canPush({ buyerSearchFailed, buyerTier }) {
    const key = normalizeStage(buyerTier);
    return !!buyerSearchFailed && !!key && indexOfStage(key) > 0;
}
