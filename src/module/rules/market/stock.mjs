/**
 * Manufactorum: stock quantities after a successful availability (core book p. 120, as set down by the GM for Dark Maledictum). Three modes:
 *  - 'simple'  unlimited quantity after a success (the default until the stock rules are tested in a game)
 *  - 'rules'   quantity by profile and stage (the tables below)
 *  - 'custom'  the GM sets the quantity per stage
 * The quantity is determined once per market visit, item and variant (the caller stores it, see StockState below) and shared by the group.
 * Pure: the die is rolled by the caller and passed in; nothing here rolls.
 */
import { chanceOfStage, normalizeStage } from './stages.mjs';

export const STOCK_MODES = ['simple', 'rules', 'custom'];

/** How the base quantity of a profile is found: a fixed number, 1d10, or by the GM (a number on the location) */
export const BASE_QUANTITY = Object.freeze({
    primitive: { kind: 'fixed', value: 1 },
    feudal: { kind: 'fixed', value: 1 },
    agrarian: { kind: 'd10' },
    shrine: { kind: 'd10' },
    hive: { kind: 'gm' },
    forge: { kind: 'gm' },
});

/**
 * The modifier of a stage on the base quantity: unlimited | multiply by n | half of the base (rounded up) | exactly n | release (GM only).
 * Unlimited quantities still need a successful availability check.
 */
export const STAGE_STOCK = Object.freeze({
    ubiquitous: { kind: 'unlimited' },
    abundant: { kind: 'unlimited' },
    plentiful: { kind: 'multiply', value: 4 },
    common: { kind: 'multiply', value: 3 },
    average: { kind: 'multiply', value: 2 },
    scarce: { kind: 'multiply', value: 1 },
    rare: { kind: 'half' },
    veryRare: { kind: 'half' },
    extremelyRare: { kind: 'exact', value: 1 },
    nearUnique: { kind: 'exact', value: 1 },
    unique: { kind: 'release' },
});

const applyStage = (base, rule) => {
    switch (rule.kind) {
        case 'multiply':
            return base * rule.value;
        case 'half':
            return Math.ceil(base / 2);
        default:
            return null;
    }
};

/** What has to be found out before the quantity can be computed: 'none' | 'd10' | 'gm' | 'release' (unique) */
export function stockNeeds(profile, tier) {
    const rule = STAGE_STOCK[normalizeStage(tier)];
    if (!rule) return 'none';
    if (rule.kind === 'release') return 'release';
    if (rule.kind === 'unlimited' || rule.kind === 'exact') return 'none';
    const spec = BASE_QUANTITY[profile];
    if (!spec) return 'none';
    return spec.kind === 'fixed' ? 'none' : spec.kind;
}

/**
 * The quantity of an item stage in a profile.
 * @param roll the 1d10 result (needed for d10 profiles), @param gmQuantity the base quantity the GM states (hive, forge)
 * @param custom (mode 'custom') { [stage]: number | null }  null / missing = unlimited
 * @returns {{ ok: boolean, unlimited?: boolean, quantity?: number|null, reason?: 'release'|'needs-roll'|'needs-gm'|'unavailable' }}
 */
export function stockQuantity({ profile, tier, roll = null, gmQuantity = null, mode = 'rules', custom = null }) {
    const stage = normalizeStage(tier);
    const spec = BASE_QUANTITY[profile];
    if (!spec || !stage) return { ok: false, reason: 'unavailable' };
    if (mode === 'simple') return { ok: true, unlimited: true, quantity: null };
    if (mode === 'custom') {
        const q = custom?.[stage];
        return Number.isInteger(q) && q >= 1 ? { ok: true, unlimited: false, quantity: q } : { ok: true, unlimited: true, quantity: null };
    }
    const rule = STAGE_STOCK[stage];
    if (rule.kind === 'release') return { ok: false, reason: 'release' };
    // a stage that has no chance at all in this profile is closed (e.g. rare goods in a primitive world)
    if (chanceOfStage(profile, stage) === 0) return { ok: false, reason: 'unavailable' };
    if (rule.kind === 'unlimited') return { ok: true, unlimited: true, quantity: null };
    if (rule.kind === 'exact') return { ok: true, unlimited: false, quantity: rule.value };
    let base;
    if (spec.kind === 'fixed') base = spec.value;
    else if (spec.kind === 'd10') {
        if (!Number.isInteger(roll) || roll < 1 || roll > 10) return { ok: false, reason: 'needs-roll' };
        base = roll;
    } else {
        if (!Number.isInteger(gmQuantity) || gmQuantity < 1) return { ok: false, reason: 'needs-gm' };
        base = gmQuantity;
    }
    return { ok: true, unlimited: false, quantity: applyStage(base, rule) };
}

/** Takes a purchase from the stock; a stock never goes below 0 and an empty stock stays empty (a new roll does not refill it) */
export function takeFromStock(stock, qty) {
    if (stock === null || stock === undefined) return { ok: true, stock: null }; // unlimited
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'qty' };
    if (qty > stock) return { ok: false, reason: 'stock', stock };
    return { ok: true, stock: stock - qty };
}
/** Giving a purchase back (undo). Never above the quantity that was determined. */
export const returnToStock = (stock, qty, total = null) => (stock === null || stock === undefined ? null : total === null ? stock + qty : Math.min(total, stock + qty));

/* ---------------------------------------------------------- the stored state ---------------------------------------------------------- */

/**
 * State: { areas: { [areaId]: { [entryKey]: { visitId, total, remaining } } } } with total = remaining = null for an unlimited stock.
 * An entry is valid for one market visit only; the next visit determines the quantity anew.
 */
export const emptyStock = () => ({ areas: {} });

export const stockEntry = (state, areaId, key, visitId) => {
    const e = state?.areas?.[areaId]?.[key] ?? null;
    return e && e.visitId === visitId ? e : null;
};

export function setStockEntry(state, areaId, key, entry) {
    const area = { ...(state.areas?.[areaId] ?? {}), [key]: entry };
    return { ...state, areas: { ...state.areas, [areaId]: area } };
}

/** A new stored entry from a quantity result */
export const entryFromQuantity = (result, visitId) => ({ visitId, total: result.unlimited ? null : result.quantity, remaining: result.unlimited ? null : result.quantity });

/** Takes `qty` from the stored entry. @returns {{ ok, state?, reason?, remaining? }} */
export function takeStock(state, { areaId, key, visitId, qty }) {
    const e = stockEntry(state, areaId, key, visitId);
    if (!e) return { ok: false, reason: 'no-stock' };
    const t = takeFromStock(e.remaining, qty);
    if (!t.ok) return { ok: false, reason: t.reason, remaining: e.remaining };
    return { ok: true, state: setStockEntry(state, areaId, key, { ...e, remaining: t.stock }) };
}

/** Gives pieces back (undo of a purchase); only when the entry of the same visit still exists */
export function giveBackStock(state, { areaId, key, visitId, qty }) {
    const e = stockEntry(state, areaId, key, visitId);
    if (!e) return state;
    return setStockEntry(state, areaId, key, { ...e, remaining: returnToStock(e.remaining, qty, e.total) });
}

/** The state after a mixed list of lines, all or none: lines [{ areaId, key, visitId, qty }] */
export function takeStockLines(state, lines) {
    let next = state;
    for (const line of lines) {
        const r = takeStock(next, line);
        if (!r.ok) return { ok: false, reason: r.reason, line };
        next = r.state;
    }
    return { ok: true, state: next };
}

/**
 * Makes sure the stock of one item variant is determined for this market visit (once; an existing entry is never rolled again).
 * @param roll () => 1..10, only called when a d10 profile needs it
 * @returns {{ state, entry|null, block: null|'needs-gm'|'release'|'unavailable'|'needs-roll' }}  unlimited: entry.remaining === null
 */
export function ensureStock({ state, mode = 'simple', custom = null, profile, tier, areaId, key, visitId, roll, gmBase = null }) {
    const existing = stockEntry(state, areaId, key, visitId);
    if (existing) return { state, entry: existing, block: null };
    const need = stockNeeds(profile, tier);
    const rolled = mode === 'rules' && need === 'd10' ? Number(roll?.()) : null;
    const q = stockQuantity({ profile, tier, roll: rolled, gmQuantity: Number.isInteger(gmBase) ? gmBase : null, mode, custom });
    if (!q.ok) return { state, entry: null, block: q.reason };
    const entry = entryFromQuantity(q, visitId);
    return { state: setStockEntry(state, areaId, key, entry), entry, block: null };
}
