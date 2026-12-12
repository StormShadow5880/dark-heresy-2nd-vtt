/**
 * Manufactorum: prices (pure). Buy: list price, flaw (halved, rounded up), location factor (rounded up to whole Solar per piece), quantity.
 * Sell: half of the list price rounded up (core book), each push halves again and makes a buyer one tier easier; the location sell factor is applied last.
 * Solar are whole numbers. Missing, invalid or negative prices cannot be traded; a price of 0 only with an explicit free issue.
 */
import { shiftTier } from './profiles.mjs';
import { craftOf } from './availability.mjs';

export const MAX_QTY = 9999;

export const validPrice = (p) => Number.isSafeInteger(p) && p > 0;
const ceilDiv = (a, b) => Math.floor((a + b - 1) / b);

/** The list price after the flaw of the craftsmanship: halved (rounded up) per flaw */
export function listAfterCraft(listPrice, craftsmanship) {
    let p = Number(listPrice);
    for (let i = 0; i < craftOf(craftsmanship).halvings; i++) p = ceilDiv(p, 2);
    return p;
}

/** A whole percent factor (100 = unchanged); anything else is refused */
export const validFactor = (f) => Number.isInteger(f) && f > 0 && f <= 10000;

/**
 * @returns {{ ok, reason?: 'price'|'factor'|'qty', unit?, total? }}
 */
export function buyPrice({ listPrice, craftsmanship = 'Common', factorPercent = 100, discountPercent = 0, qty = 1, free = false }) {
    const list = Number(listPrice);
    if (free && list === 0) return { ok: true, unit: 0, total: 0 };
    if (!validPrice(list)) return { ok: false, reason: 'price' };
    if (!validFactor(factorPercent)) return { ok: false, reason: 'factor' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) return { ok: false, reason: 'qty' };
    let unit = listAfterCraft(list, craftsmanship);
    unit = ceilDiv(unit * factorPercent, 100);
    if (discountPercent > 0 && discountPercent < 100) unit = ceilDiv(unit * (100 - discountPercent), 100);
    const total = unit * qty;
    if (!validPrice(unit) || !Number.isSafeInteger(total)) return { ok: false, reason: 'price' };
    return { ok: true, unit, total };
}

/**
 * The offer of a buyer. `pushes` = how often the player accepted to halve the price (each time the buyer search gets one tier easier).
 * @returns {{ ok, unit?, buyerTier?, regular? }}  regular = the offer without pushes
 */
export function sellOffer({ listPrice, craftsmanship = 'Common', factorPercent = 100, pushes = 0, itemTier = 'scarce' }) {
    const list = Number(listPrice);
    if (!validPrice(list)) return { ok: false, reason: 'price' };
    if (!validFactor(factorPercent)) return { ok: false, reason: 'factor' };
    const n = Math.max(0, Math.trunc(Number(pushes) || 0));
    const regularBase = ceilDiv(listAfterCraft(list, craftsmanship), 2);
    let base = regularBase;
    for (let i = 0; i < n; i++) base = ceilDiv(base, 2);
    const unit = ceilDiv(base * factorPercent, 100);
    return { ok: unit >= 1, unit, regular: ceilDiv(regularBase * factorPercent, 100), buyerTier: shiftTier(itemTier, -n), pushes: n };
}
