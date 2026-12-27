/**
 * Manufactorum 2.0: local merchants (pure). A merchant is a GM-controlled record (world setting, written by the GM only) with an own assortment,
 * own stock and own limits. It is independent of the global market: no availability rolls, no requisition, no global orders, no quality choice
 * for the player (the GM fixes the quality of every row). It is usable while the global trade is closed. Prices come from the central price
 * calculation (rules/market/pricing.mjs), unless the GM fixed a final unit price or made the row free.
 */
import { buyPrice, MAX_QTY, sellOffer } from './pricing.mjs';
import { isQuality, qualityText } from './craftsmanship.mjs';

export const MERCHANT_VERSION = 1;
export const MAX_ROWS = 200;
export const PRICE_MODES = Object.freeze(['auto', 'fixed', 'free']);

const text = (v, n) => String(v ?? '').slice(0, n);
const int = (v, d, min = 0, max = 1e9) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Math.floor(Number(v)))) : d);

export function newRow(id, uuid = '', name = '', img = '') {
    return { id, uuid, name, img, quality: 'common', quantity: 1, unlimited: false, priceMode: 'auto', fixedPrice: 0, perCharLimit: 0, description: '', sold: 0, soldBy: {} };
}

/** A row in its clean form (anything unknown is dropped, numbers are clamped) */
export function cleanRow(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const mode = PRICE_MODES.includes(raw.priceMode) ? raw.priceMode : 'auto';
    const soldBy = {};
    for (const [k, v] of Object.entries(raw.soldBy ?? {})) if (Number.isSafeInteger(v) && v > 0) soldBy[String(k).slice(0, 40)] = v;
    return {
        id: text(raw.id, 40), uuid: text(raw.uuid, 200), name: text(raw.name, 120), img: text(raw.img, 300),
        quality: isQuality(raw.quality) ? raw.quality : 'common',
        quantity: int(raw.quantity, 1, 0, MAX_QTY), unlimited: raw.unlimited === true,
        priceMode: mode, fixedPrice: int(raw.fixedPrice, 0, 0, 1e9), perCharLimit: int(raw.perCharLimit, 0, 0, MAX_QTY),
        description: text(raw.description, 400), sold: int(raw.sold, 0, 0, 1e9), soldBy,
    };
}

export function cleanMerchant(raw) {
    if (!raw || typeof raw !== 'object' || !raw.id) return null;
    const seen = new Set();
    const rows = (Array.isArray(raw.rows) ? raw.rows : []).map(cleanRow).filter((r) => r && !seen.has(r.id) && seen.add(r.id)).slice(0, MAX_ROWS);
    return {
        version: MERCHANT_VERSION, id: text(raw.id, 40), name: text(raw.name, 80) || '–', portrait: text(raw.portrait, 300), description: text(raw.description, 600),
        active: raw.active !== false, open: raw.open === true,
        access: raw.access === 'selected' ? 'selected' : 'all', actors: (Array.isArray(raw.actors) ? raw.actors : []).map((x) => text(x, 40)).slice(0, 60),
        priceFactor: int(raw.priceFactor, 100, 1, 10000), buyIn: raw.buyIn === true, buyInFactor: int(raw.buyInFactor, 100, 1, 1000),
        distanceCheck: raw.distanceCheck === true, maxDistance: int(raw.maxDistance, 2, 0, 1000),
        budget: raw.budget === null || raw.budget === undefined || raw.budget === '' ? null : int(raw.budget, 0, 0, 1e12),
        sceneId: raw.sceneId ? text(raw.sceneId, 40) : null, tokenId: raw.tokenId ? text(raw.tokenId, 40) : null,
        rows,
    };
}

export const emptyMerchants = () => ({ version: MERCHANT_VERSION, byId: {} });
export const readMerchants = (raw) => {
    const out = {};
    for (const [id, m] of Object.entries(raw?.byId ?? {})) { const c = cleanMerchant({ ...m, id }); if (c) out[id] = c; }
    return { version: MERCHANT_VERSION, byId: out };
};
export const withMerchant = (all, merchant) => ({ ...all, byId: { ...all.byId, [merchant.id]: cleanMerchant(merchant) } });
export const withoutMerchant = (all, id) => ({ ...all, byId: Object.fromEntries(Object.entries(all.byId).filter(([k]) => k !== id)) });

/** A copy is a new, independent merchant: new ids, no sales history, no per-character counters */
export function duplicate(merchant, newMerchantId, newRowId, suffix = ' (copy)') {
    return cleanMerchant({ ...structuredClone(merchant), id: newMerchantId, name: `${merchant.name}${suffix}`, open: false, tokenId: null, sceneId: null, rows: merchant.rows.map((r) => ({ ...structuredClone(r), id: newRowId(), sold: 0, soldBy: {} })) });
}

/** May this character use the merchant at all? (the rest - distance, scene - is checked with the scene data by the service) */
export function mayUse(merchant, actorId) {
    if (!merchant || !merchant.active || !merchant.open) return { ok: false, reason: 'closed' };
    if (merchant.access === 'selected' && !merchant.actors.includes(actorId)) return { ok: false, reason: 'access' };
    return { ok: true };
}

/** Unit price of a row for the buyer: the central price calculation, or the fixed final price, or free */
export function unitPrice(merchant, row, listPrice) {
    if (row.priceMode === 'free') return 0;
    if (row.priceMode === 'fixed') return row.fixedPrice >= 1 ? row.fixedPrice : null;
    const p = buyPrice({ listPrice, craftsmanship: qualityText(row.quality), factorPercent: merchant.priceFactor, qty: 1 });
    return p.ok ? p.unit : null;
}

/** What is left of a row for this character: limited by the stock and by the per-character limit */
export function available(row, actorId) {
    const stock = row.unlimited ? Infinity : Math.max(0, row.quantity);
    const personal = row.perCharLimit > 0 ? Math.max(0, row.perCharLimit - (row.soldBy[actorId] ?? 0)) : Infinity;
    const n = Math.min(stock, personal);
    return Number.isFinite(n) ? n : null; // null = no limit
}

/**
 * The purchase of the buyer, decided from the GM record only (what the client sent is the row id, the quantity and nothing else).
 * @returns {{ ok, reason?, unit?, total?, row? }}
 */
export function planPurchase(merchant, { rowId, qty, actorId, balance, listPrice }) {
    const use = mayUse(merchant, actorId);
    if (!use.ok) return { ok: false, reason: use.reason };
    const row = merchant.rows.find((r) => r.id === rowId);
    if (!row) return { ok: false, reason: 'row' };
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > MAX_QTY) return { ok: false, reason: 'qty' };
    if (!row.unlimited && qty > row.quantity) return { ok: false, reason: 'stock' };
    if (row.perCharLimit > 0 && qty > row.perCharLimit - (row.soldBy[actorId] ?? 0)) return { ok: false, reason: 'limit' };
    const unit = unitPrice(merchant, row, listPrice);
    if (unit === null) return { ok: false, reason: 'price' };
    const total = unit * qty;
    if (!Number.isSafeInteger(total)) return { ok: false, reason: 'price' };
    if (total > (Number(balance) || 0)) return { ok: false, reason: 'funds', total };
    return { ok: true, unit, total, row };
}

/** The sale is booked on the row (stock down, per-character counter up) */
export function applySale(merchant, { rowId, qty, actorId, total = 0 }) {
    return cleanMerchant({
        ...merchant,
        budget: merchant.budget === null ? null : merchant.budget + total, // the merchant's own purse grows with what it earned
        rows: merchant.rows.map((r) => (r.id === rowId ? { ...r, quantity: r.unlimited ? r.quantity : Math.max(0, r.quantity - qty), sold: r.sold + qty, soldBy: { ...r.soldBy, [actorId]: (r.soldBy[actorId] ?? 0) + qty } } : r)),
    });
}
/** Undo of applySale for a failed booking */
export const revertSale = (merchant, { rowId, qty, actorId, total = 0 }) => cleanMerchant({
    ...merchant,
    budget: merchant.budget === null ? null : Math.max(0, merchant.budget - total),
    rows: merchant.rows.map((r) => (r.id === rowId ? { ...r, quantity: r.unlimited ? r.quantity : r.quantity + qty, sold: Math.max(0, r.sold - qty), soldBy: { ...r.soldBy, [actorId]: Math.max(0, (r.soldBy[actorId] ?? 0) - qty) } } : r)),
});

/** Buy-in (when allowed): the merchant pays the sale offer from its own budget; a merchant without a budget does not buy */
export function mayBuyIn(merchant, offer) {
    if (!merchant.buyIn) return { ok: false, reason: 'noBuyIn' };
    if (merchant.budget === null) return { ok: false, reason: 'noBudget' };
    if (offer > merchant.budget) return { ok: false, reason: 'budget' };
    return { ok: true };
}

/**
 * What the merchant pays for an item of a character: the regular sale offer (list price -> quality -> half -> merchant's buy-in factor -> condition),
 * no search roll, no push. Real stored quality and condition. @returns {{ ok, reason?, unit?, total? }}
 */
export function buyInOffer(merchant, { listPrice, craftsmanship = 'Common', condition = 'intact', qty, owned, equipped = false, actorId }) {
    const use = mayUse(merchant, actorId);
    if (!use.ok) return { ok: false, reason: use.reason };
    if (equipped) return { ok: false, reason: 'equipped' };
    if (!Number.isSafeInteger(qty) || qty < 1 || qty > owned) return { ok: false, reason: 'qty' };
    const o = sellOffer({ listPrice, craftsmanship, factorPercent: merchant.buyInFactor, condition });
    if (!o.ok) return { ok: false, reason: 'price' };
    const total = o.unit * qty;
    if (!Number.isSafeInteger(total)) return { ok: false, reason: 'price' };
    const can = mayBuyIn(merchant, total);
    return can.ok ? { ok: true, unit: o.unit, total } : { ok: false, reason: can.reason, total };
}
/** The merchant's purse after paying / after a payment was taken back */
export const payOut = (merchant, total) => cleanMerchant({ ...merchant, budget: merchant.budget === null ? null : Math.max(0, merchant.budget - total) });
export const payBack = (merchant, total) => cleanMerchant({ ...merchant, budget: merchant.budget === null ? null : merchant.budget + total });

/**
 * A random assortment (GM only, shown as a preview first): `count` different candidates, each with a quantity of 1..maxQty.
 * @param candidates [{ uuid, name, img }] chosen by the GM's filter
 * @param rng () => [0,1) (injected so that tests are exact)
 */
export function randomAssortment(candidates, { count = 5, maxQty = 3, rng = Math.random, newRowId }) {
    const pool = [...candidates];
    const rows = [];
    const target = Math.min(count, pool.length);
    while (rows.length < target) {
        const i = Math.floor(rng() * pool.length);
        const [c] = pool.splice(i, 1);
        rows.push({ ...newRow(newRowId(), c.uuid, c.name, c.img), quantity: 1 + Math.floor(rng() * Math.max(1, maxQty)) });
    }
    return rows;
}

/** Distance (squares/grid units) from a character token to the merchant token; null when it cannot be measured */
export const withinDistance = (merchant, distance) => !merchant.distanceCheck || (Number.isFinite(distance) && distance <= merchant.maxDistance);
