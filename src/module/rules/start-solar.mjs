/**
 * Starting Solar per role (pure). HOUSE_RULE of the table (data: src/data/mrg-start-solar.json, policy `onceReplace`): when the creation is
 * finished successfully the starting money of the role REPLACES the (empty) account once. Nothing is added to an existing balance, a role
 * that is not in the table gets nothing (the GM decides), and purchases of the creator reduce the amount (never below 0).
 */
export const START_SOLAR_ID = 'creator-start-solar';

/** The table from the JSON data: Map(lower case role) -> record; null when the file is not a valid table */
export function startSolarTable(json) {
    if (!json || json.collection !== 'startSolar' || !Array.isArray(json.records)) return null;
    const map = new Map();
    for (const r of json.records) {
        if (typeof r?.role !== 'string' || !Number.isSafeInteger(r.startSolar) || r.startSolar < 0 || r.policy !== 'onceReplace') return null;
        const key = r.role.trim().toLowerCase();
        if (map.has(key)) return null;
        map.set(key, r);
    }
    return map;
}

/**
 * @param roleName name of the chosen role
 * @param table startSolarTable(...) or null
 * @param spent Solar the creator already spent on purchases (default 0)
 * @returns { ok, amount?, record?, reason? } reason: 'no-table' | 'no-role' | 'unknown-role'
 */
export function startSolarFor(roleName, table, spent = 0) {
    if (!table) return { ok: false, reason: 'no-table' };
    if (!roleName) return { ok: false, reason: 'no-role' };
    const record = table.get(String(roleName).trim().toLowerCase());
    if (!record) return { ok: false, reason: 'unknown-role' };
    const cost = Number.isSafeInteger(spent) && spent > 0 ? spent : 0;
    return { ok: true, amount: Math.max(0, record.startSolar - cost), record };
}
