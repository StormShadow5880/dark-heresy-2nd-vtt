/**
 * Buying and selling for Solar (pure). Project rules of this software, not Dark Heresy rules.
 * Total = quantity × the CONFIRMED unit price (the price the user saw and confirmed; nothing is added or taken off: no sales discount).
 * All numbers are positive whole numbers; the Solar balance never goes below 0.
 */
import { amountOf, balanceOf } from './solar.mjs';

/** @returns {{ok: boolean, reason?: 'qty'|'price'|'funds'|'total', qty?, unit?, total?, balance?}} */
export function planBuy({ account, unitPrice, qty }) {
    const n = amountOf(qty);
    if (n === null) return { ok: false, reason: 'qty' };
    const unit = amountOf(unitPrice);
    if (unit === null) return { ok: false, reason: 'price' };
    const total = n * unit;
    if (!Number.isSafeInteger(total)) return { ok: false, reason: 'total' };
    const balance = balanceOf(account);
    if (total > balance) return { ok: false, reason: 'funds', qty: n, unit, total, balance };
    return { ok: true, qty: n, unit, total, balance };
}

/** @param owned the number of pieces the character really has of this item (not equipped) */
export function planSell({ owned, unitPrice, qty, equipped = false }) {
    if (equipped) return { ok: false, reason: 'equipped' };
    const n = amountOf(qty);
    if (n === null) return { ok: false, reason: 'qty' };
    if (n > Number(owned)) return { ok: false, reason: 'stock' };
    const unit = amountOf(unitPrice);
    if (unit === null) return { ok: false, reason: 'price' };
    const total = n * unit;
    if (!Number.isSafeInteger(total)) return { ok: false, reason: 'total' };
    return { ok: true, qty: n, unit, total, whole: n === Number(owned) };
}
