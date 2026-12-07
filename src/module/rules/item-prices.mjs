/**
 * Prices of items that already exist in a world (pure). The prices of the compendium items are the source: an item without a price (0) whose
 * type and name match a priced compendium item gets that price. A price that was set (not 0) is never overwritten.
 */
const keyOf = (type, name) => `${type}:${String(name ?? '').trim().toLowerCase()}`;

/** entries: { name, type, price } of the compendium items; a name that appears twice with different prices is not used (ambiguous) */
export function buildPriceIndex(entries) {
    const index = new Map();
    const ambiguous = new Set();
    for (const e of entries ?? []) {
        const price = Number(e.price);
        if (!e.name || !e.type || !Number.isFinite(price) || price <= 0) continue;
        const key = keyOf(e.type, e.name);
        if (index.has(key) && index.get(key) !== price) ambiguous.add(key);
        index.set(key, price);
    }
    for (const key of ambiguous) index.delete(key);
    return index;
}

/** items: { id, name, type, price }; returns [{ id, price }] of the items that get a price */
export function priceUpdates(items, index) {
    const out = [];
    for (const item of items ?? []) {
        const current = Number(item.price);
        if (Number.isFinite(current) && current > 0) continue;
        const price = index.get(keyOf(item.type, item.name));
        if (price) out.push({ id: item.id, price });
    }
    return out;
}
