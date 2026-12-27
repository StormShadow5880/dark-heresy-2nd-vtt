/**
 * Manufactorum: the shopping cart (pure). The client keeps only keys and quantities; the prices and the right to buy are decided again by the
 * executor when the order is placed (nothing the client sends about money or availability is trusted).
 */
import { canBuyStatus } from './availability.mjs';
import { MAX_QTY } from './pricing.mjs';

export const MAX_LINES = 50;

export const emptyCart = () => ({ lines: [] });

const validQty = (q) => Number.isInteger(q) && q >= 1 && q <= MAX_QTY;

/** Adds pieces of an item variant (the same key + variant merges into one line) */
export function addLine(cart, { key, variant = 'standard', name = '', qty = 1 }) {
    if (!key || !validQty(qty)) return cart;
    const i = cart.lines.findIndex((l) => l.key === key && l.variant === variant);
    if (i >= 0) {
        const next = Math.min(MAX_QTY, cart.lines[i].qty + qty);
        return { lines: cart.lines.map((l, j) => (j === i ? { ...l, qty: next } : l)) };
    }
    if (cart.lines.length >= MAX_LINES) return cart;
    return { lines: [...cart.lines, { key, variant, name, qty }] };
}
export const setQty = (cart, key, variant, qty) => (validQty(qty) ? { lines: cart.lines.map((l) => (l.key === key && l.variant === variant ? { ...l, qty } : l)) } : removeLine(cart, key, variant));
export const removeLine = (cart, key, variant) => ({ lines: cart.lines.filter((l) => !(l.key === key && l.variant === variant)) });
export const cartCount = (cart) => cart.lines.reduce((n, l) => n + l.qty, 0);

/**
 * The order, checked by the executor. Every line must be buyable NOW and have a valid price; the whole order is refused otherwise (all or none).
 * @param lines [{ key, name, qty, status, unit, stockKey?, stock?, stockBlock? }]  status = row status of the executor (rowView), unit = price per piece at this place or null;
 *   stock = pieces left in the stock of the visit (null = unlimited), stockBlock = why the stock cannot be determined ('needs-gm' | 'release' | 'unavailable')
 * @returns {{ ok, reason?, badLine?, lines?, total?, balance? }} reason: empty | too-many | qty | status | stock-config | stock | price | total | funds
 */
export function planOrder({ lines, balance }) {
    if (!Array.isArray(lines) || !lines.length) return { ok: false, reason: 'empty' };
    if (lines.length > MAX_LINES) return { ok: false, reason: 'too-many' };
    let total = 0;
    const out = [];
    for (const l of lines) {
        if (!validQty(l.qty)) return { ok: false, reason: 'qty', badLine: l };
        if (!canBuyStatus(l.status)) return { ok: false, reason: 'status', badLine: l };
        if (l.stockBlock) return { ok: false, reason: 'stock-config', badLine: l };
        if (!Number.isSafeInteger(l.unit) || l.unit < (l.gift ? 0 : 1)) return { ok: false, reason: 'price', badLine: l };
        const sum = l.unit * l.qty;
        total += sum;
        if (!Number.isSafeInteger(total)) return { ok: false, reason: 'total', badLine: l };
        out.push({ ...l, sum });
    }
    // the stock: all lines of the same item variant together must fit into what is left
    const asked = new Map();
    for (const l of out) if (l.stockKey && l.stock !== null && l.stock !== undefined) asked.set(l.stockKey, (asked.get(l.stockKey) ?? 0) + l.qty);
    for (const l of out) if (l.stockKey && asked.has(l.stockKey) && asked.get(l.stockKey) > l.stock) return { ok: false, reason: 'stock', badLine: l };
    if (total > balance) return { ok: false, reason: 'funds', total, balance, lines: out };
    return { ok: true, lines: out, total, balance };
}
