/**
 * Manufactorum: stock quantities after a successful availability (core book p. 120). Optional, three modes:
 *  - 'simple'  unlimited quantity after a success (the default until the stock rules are tested in a game)
 *  - 'rules'   quantity by profile and tier
 *  - 'custom'  the GM sets the stock
 * The quantity is determined once per item, variant and market visit (the caller stores it) and shared by the group.
 * Pure: the die is rolled by the caller and passed in; nothing here rolls.
 */

export const STOCK_MODES = ['simple', 'rules', 'custom'];

/** How the base quantity of a profile is found: a fixed number, 1d10, or by the GM (p. 120) */
export const BASE_QUANTITY = Object.freeze({
    primitive: { kind: 'fixed', value: 1 },
    feudal: { kind: 'fixed', value: 1 },
    agrarian: { kind: 'd10' },
    shrine: { kind: 'd10' },
    hive: { kind: 'gm' },
    forge: { kind: 'gm' },
});

/** Tier modifier: widespread double, scarce normal, rare half (rounded up), exotic = individual release of the GM */
const apply = (base, tier) => (tier === 'widespread' ? base * 2 : tier === 'scarce' ? base : tier === 'rare' ? Math.ceil(base / 2) : null);

/** What has to be found out before the quantity can be computed: 'none' | 'd10' | 'gm' | 'release' (exotic) */
export function stockNeeds(profile, tier) {
    if (tier === 'exotic') return 'release';
    const spec = BASE_QUANTITY[profile];
    if (!spec) return 'none';
    return spec.kind === 'fixed' ? 'none' : spec.kind;
}

/**
 * @param roll the 1d10 result (needed for d10 profiles), @param gmQuantity the quantity the GM states (hive, forge)
 * @returns {{ ok: boolean, quantity?: number|null, reason?: 'release'|'needs-roll'|'needs-gm'|'unavailable' }}
 */
export function stockQuantity({ profile, tier, roll = null, gmQuantity = null }) {
    const spec = BASE_QUANTITY[profile];
    if (!spec) return { ok: false, reason: 'unavailable' };
    if (tier === 'exotic') return { ok: false, reason: 'release' };
    let base;
    if (spec.kind === 'fixed') base = spec.value;
    else if (spec.kind === 'd10') {
        if (!Number.isInteger(roll) || roll < 1 || roll > 10) return { ok: false, reason: 'needs-roll' };
        base = roll;
    } else {
        if (!Number.isInteger(gmQuantity) || gmQuantity < 1) return { ok: false, reason: 'needs-gm' };
        base = gmQuantity;
    }
    // a primitive world has no rare goods at all (0 % chance); the quantity would be 1 for the half, but the chance already closes it
    if (profile === 'primitive' && tier === 'rare') return { ok: false, reason: 'unavailable' };
    return { ok: true, quantity: apply(base, tier) };
}

/** Takes a purchase from the stock; a stock never goes below 0 and an empty stock stays empty (a new roll does not refill it) */
export function takeFromStock(stock, qty) {
    if (stock === null || stock === undefined) return { ok: true, stock: null }; // unlimited (simple mode)
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'qty' };
    if (qty > stock) return { ok: false, reason: 'stock', stock };
    return { ok: true, stock: stock - qty };
}
/** Giving a purchase back (undo) */
export const returnToStock = (stock, qty) => (stock === null || stock === undefined ? null : stock + qty);
