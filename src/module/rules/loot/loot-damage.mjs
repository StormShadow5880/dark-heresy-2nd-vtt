/**
 * Loot damage of ONE defeated enemy (HOUSE RULE, pure): which board lines are endangered, the D100 per original line, the state, and the
 * persistent result per line so that nothing is ever rolled twice.
 *
 * Result per line key (stored in the GM-only roll store, see loot/death-store.mjs):
 *   { key, roll, cause, previousCondition, calculatedCondition, finalCondition, manualOverride }
 * The roll never changes. A changed cause re-reads the SAME roll on the new table; only lines that were never at risk before get a new roll.
 * A roll can only make an item worse (rules/loot/condition.mjs worsen).
 */
import { classifyRoll, isCause, HARMLESS } from './damage-table.mjs';
import { conditionOf, isState, worsen } from './condition.mjs';
import { exposure, isDamageable } from './zones.mjs';

/** Stable origin key of a line: unchanged by splitting a stack or by re-adding the line */
export const lineKey = (deathId, itemId, sub = null) => `${deathId}:${itemId}${sub ? `:${sub}` : ''}`;

/** The zone info a line is judged by: its own, or the one of the weapon it is loaded in */
function whereOf(line, byId) {
    if (line.kind === 'ammo' && line.linkedTo) return byId.get(line.linkedTo)?.where ?? line.where ?? null;
    return line.where ?? null;
}

/**
 * Plans (and, with `commit`, records) the damage of the lines of one death.
 * @param lines board lines of this enemy (each with `originKey`, `where`, `data`; ammunition lines with `linkedTo`)
 * @param death { cause: string|null, zone: string|null, area: boolean }
 * @param results existing results { [originKey]: result } (never rerolled)
 * @param opts { die: () => 1..100, overrides: { [originKey]: state } }
 * @returns {{ entries: object[], results: object, rolled: number, needsReview: number }}
 *   entry: { key, lineId, name, exposure: 'yes'|'no'|'review'|'harmless'|'protected'|'none', roll, newRoll, cause, previous, calculated, final, manual }
 */
export function planLootDamage(lines, death, results = {}, { die = () => 1 + Math.floor(Math.random() * 100), overrides = {} } = {}) {
    const byId = new Map(lines.map((l) => [l.id, l]));
    const out = {};
    const entries = [];
    let rolled = 0;
    let needsReview = 0;
    const cause = isCause(death?.cause) ? death.cause : null;
    for (const line of lines) {
        const key = line.originKey;
        // `baseCondition`: the state before this death damaged the line (a corrected cause starts from there, never from the damaged state)
        const base = { key, lineId: line.id, name: line.name, previous: isState(line.baseCondition) ? line.baseCondition : conditionOf(line.data).state };
        const stored = key ? results[key] : null;
        const override = isState(overrides[key]) ? overrides[key] : null;
        if (!key || !line.data) { entries.push({ ...base, exposure: 'none', final: base.previous }); continue; }
        if (!isDamageable(line.data)) { entries.push({ ...base, exposure: 'protected', final: base.previous }); continue; }
        if (override) {
            const res = { key, roll: stored?.roll ?? null, cause, previousCondition: base.previous, calculatedCondition: stored?.calculatedCondition ?? null, finalCondition: override, manualOverride: true };
            out[key] = res;
            entries.push({ ...base, exposure: 'manual', roll: res.roll, cause, calculated: res.calculatedCondition, final: override, manual: true });
            continue;
        }
        if (!cause) { entries.push({ ...base, exposure: 'review', roll: stored?.roll ?? null, final: base.previous }); needsReview += 1; continue; }
        if (HARMLESS.includes(cause)) { entries.push({ ...base, exposure: 'harmless', cause, final: base.previous }); continue; }
        let exp = exposure(whereOf(line, byId), death);
        if (exp === 'review' && stored?.roll) exp = 'yes'; // the GM already decided this line earlier
        if (exp === 'no') { entries.push({ ...base, exposure: 'no', cause, final: base.previous }); continue; }
        if (exp === 'review') { entries.push({ ...base, exposure: 'review', cause, final: base.previous }); needsReview += 1; continue; }
        let roll = stored?.roll ?? null;
        const newRoll = !roll;
        if (newRoll) { roll = Math.min(100, Math.max(1, Math.trunc(die()))); rolled += 1; }
        const calculated = classifyRoll(cause, roll);
        const final = worsen(base.previous, calculated);
        out[key] = { key, roll, cause, previousCondition: base.previous, calculatedCondition: calculated, finalCondition: final, manualOverride: false };
        entries.push({ ...base, exposure: 'yes', roll, newRoll, cause, calculated, final });
    }
    return { entries, results: out, rolled, needsReview };
}

/** The results to keep after a plan: the old ones plus the new ones (an existing roll is never replaced by another number) */
export function mergeResults(old = {}, planned = {}) {
    const merged = { ...old };
    for (const [k, v] of Object.entries(planned)) merged[k] = merged[k]?.roll && !v.manualOverride ? { ...v, roll: merged[k].roll } : v;
    return merged;
}

/** Applies a plan to the lines (item data flags). Returns how many lines changed. */
export function applyPlan(lines, entries, writeCondition) {
    let n = 0;
    const byId = new Map(lines.map((l) => [l.id, l]));
    for (const e of entries) {
        const line = byId.get(e.lineId);
        if (!line?.data) continue;
        const now = conditionOf(line.data).state;
        if (e.exposure === 'yes' || e.exposure === 'manual') line.baseCondition = e.previous;
        if (e.final === now) continue;
        writeCondition(line.data, e.final, e.cause ?? null);
        // the roll itself stays in the GM-only store; the shared board only learns the visible facts
        line.damage = { cause: e.cause ?? null, previous: e.previous, manual: !!e.manual };
        n += 1;
    }
    return n;
}
