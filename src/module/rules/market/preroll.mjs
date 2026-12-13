/**
 * Manufactorum: rolling the availability of the whole market at once (pure), when a visit starts or when the GM asks. Every character then
 * sees the SAME result; nobody has to test item by item. Same rules as a single check (availability-store.mjs planCheck): a found item stays found,
 * a failure of the current visit stays, a new visit or a week later rolls again.
 */
import { entryKey, planCheck, record, rolledEntry } from './availability-store.mjs';

/**
 * @param entries catalogue entries
 * @param evaluateEntry (entry) => { evaluation, skip } | null   skip = the executor decides at the purchase (release, authorisation, approval)
 * @param stored current availability state
 * @param roll () => 1..100
 * @returns {{ state, rolled, found, failed, skipped }}
 */
export function prerollMarket({ entries, evaluateEntry, stored, areaId, visitId, now, routesOpen, roll, by }) {
    let state = stored;
    const out = { rolled: 0, found: 0, failed: 0, skipped: 0 };
    for (const entry of entries) {
        const ctx = entry.baseTier && entry.price > 0 ? evaluateEntry(entry) : null;
        if (!ctx || !ctx.evaluation || ctx.skip) {
            out.skipped++;
            continue;
        }
        const key = entryKey(entry.key, entry.variant);
        const existing = state.areas?.[areaId]?.[key] ?? null;
        const plan = planCheck({ evaluation: ctx.evaluation, entry: existing, now, visitId, routesOpen });
        if (plan.action === 'roll') {
            const e = rolledEntry({ roll: roll(), chance: plan.chance, tier: ctx.evaluation.tier, visitId, now, by });
            state = record(state, areaId, key, e);
            out.rolled++;
            e.success ? out.found++ : out.failed++;
        } else if (plan.action === 'always') {
            state = record(state, areaId, key, { success: true, roll: null, chance: 100, tier: ctx.evaluation.tier, visitId, attemptedAt: now, by });
            out.found++;
        } else if (plan.action === 'blocked' || plan.action === 'exotic') {
            state = record(state, areaId, key, { success: false, roll: null, chance: 0, tier: ctx.evaluation.tier, visitId, attemptedAt: now, by });
            out.failed++;
        } else out.skipped++;
    }
    return { state, ...out };
}
