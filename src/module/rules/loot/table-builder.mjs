/**
 * Builder of the random-loot tables (pure; used by scripts/loot/gen.mjs, tested).
 * A table is described by: how often NOTHING drops, the money results, and a themed POOL of real compendium items.
 * The pool share is split by the availability of every item (a Rare item is much less likely than a Common one) times a theme factor of the
 * author, so the odds follow one visible rule instead of single hand-picked numbers. Every table covers 1-100 exactly once.
 * Order of the results: nothing, money, then items from the most common to the rarest. Elites and Masters add a bonus to the d100 roll
 * (rules/loot/tables.mjs RANK_BONUS): fewer "nothing", rarer items.
 */

/** Weight by availability stage (the stages of the system, key = the english text of `system.availability`, lower case) */
export const TIER_WEIGHT = Object.freeze({
    ubiquitous: 40, abundant: 30, plentiful: 22, common: 16, average: 11, scarce: 7, rare: 4, 'very rare': 2.5, 'extremely rare': 1.5, 'near unique': 0.8, unique: 0.4,
});
export const TIER_ORDER = Object.freeze(Object.keys(TIER_WEIGHT));
const tierOf = (availability) => (TIER_WEIGHT[String(availability ?? '').toLowerCase()] ? String(availability).toLowerCase() : 'average');

/**
 * Whole percents by weight (largest remainder), every entry at least 1 and the sum exactly `total`.
 * @returns {number[]}
 */
export function allocate(weights, total) {
    const n = weights.length;
    if (!n) return [];
    if (total < n) throw new Error(`cannot give ${n} entries at least 1 of ${total}`);
    const sum = weights.reduce((a, b) => a + b, 0);
    const spare = total - n; // after the guaranteed 1 each
    const raw = weights.map((w) => (w / sum) * spare);
    const out = raw.map((r) => 1 + Math.floor(r));
    let left = total - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => ({ i, frac: r - Math.floor(r) })).sort((a, b) => b.frac - a.frac || a.i - b.i);
    for (let k = 0; left > 0; k = (k + 1) % n, left--) out[order[k].i] += 1;
    return out;
}

/**
 * @param spec { type, nothing: percent, money: [[percent, formula]], pool: [[pack, name, factor?, qtyFormula?]] }
 * @param lookup (pack, name) -> { availability } | null   (null: unknown item = error)
 * @returns {{ type, rows: [{ from, to, kind, ... }] }}
 */
export function buildTable(spec, lookup) {
    const moneyTotal = (spec.money ?? []).reduce((a, [p]) => a + p, 0);
    const itemTotal = 100 - spec.nothing - moneyTotal;
    if (itemTotal < (spec.pool?.length ?? 0)) throw new Error(`${spec.type}: no room for ${spec.pool.length} items (${itemTotal} % left)`);
    const seen = new Set();
    const items = (spec.pool ?? []).map(([pack, name, factor = 1, qty = '1']) => {
        const key = `${pack}/${name}`;
        if (seen.has(key)) throw new Error(`${spec.type}: "${name}" twice`);
        seen.add(key);
        const found = lookup(pack, name);
        if (!found) throw new Error(`${spec.type}: item "${name}" not in pack ${pack}`);
        const tier = tierOf(found.availability);
        return { pack, name, qty, tier, weight: TIER_WEIGHT[tier] * factor };
    }).sort((a, b) => TIER_ORDER.indexOf(a.tier) - TIER_ORDER.indexOf(b.tier) || b.weight - a.weight || a.name.localeCompare(b.name));
    const shares = allocate(items.map((i) => i.weight), itemTotal);
    const rows = [];
    let next = 1;
    const push = (percent, row) => { rows.push({ from: next, to: next + percent - 1, ...row }); next += percent; };
    if (spec.nothing > 0) push(spec.nothing, { kind: 'none' });
    for (const [percent, formula] of spec.money ?? []) push(percent, { kind: 'money', formula });
    items.forEach((it, i) => push(shares[i], { kind: 'item', pack: it.pack, name: it.name, qty: it.qty, tier: it.tier }));
    if (next !== 101) throw new Error(`${spec.type}: table ends at ${next - 1}`);
    return { type: spec.type, rows };
}

/** Average money of a table per roll (for the documentation); formula "NdM*K" or "N" */
export function averageMoney(rows) {
    let sum = 0;
    for (const r of rows) {
        if (r.kind !== 'money') continue;
        const m = /^(?:(\d+)d(\d+)|(\d+))(?:\*(\d+))?$/.exec(r.formula);
        if (!m) continue;
        const base = m[3] !== undefined ? Number(m[3]) : Number(m[1]) * (Number(m[2]) + 1) / 2;
        sum += ((r.to - r.from + 1) / 100) * base * (m[4] ? Number(m[4]) : 1);
    }
    return Math.round(sum * 10) / 10;
}
