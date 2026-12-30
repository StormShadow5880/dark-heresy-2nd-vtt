/**
 * Penitent Psyker (Enemies Within p. 58, pure): a psyker, or an ally within 10 metres, is the target of a psychic power. The Penitent Psyker may
 * suffer any number of levels of Fatigue; each level gives the protected character +10 on the opposed test to resist or avoid the power.
 * If the protected character rolls doubles on that test the Penitent Psyker causes Psychic Phenomena, as if he had taken a Focus Power action,
 * whether the test succeeds or not. The Fatigue always falls on the Penitent Psyker. The limit of the Fatigue is the one of the system
 * (Toughness Bonus + Willpower Bonus, unconscious above it, dead above twice that); nothing is capped here, a warning asks for a second confirmation.
 */
import { fatigueState } from './fatigue.mjs';

export const REACH = 10;
export const BONUS_PER_LEVEL = 10;

/** Doubles of the d100 (11, 22 ... 99) */
export const rolledDoubles = (total) => Number(total) >= 11 && Number(total) <= 99 && Number(total) % 11 === 0;

export const penitentBonus = (levels) => BONUS_PER_LEVEL * Math.max(0, Math.trunc(Number(levels)) || 0);

/** What the levels do to the supporter: before and after, and whether a warning with a second confirmation is needed */
export function penitentPlan({ levels = 0, value = 0, max = 0, toughnessBonus = 0 } = {}) {
    const n = Math.max(0, Math.trunc(Number(levels)) || 0);
    const before = fatigueState({ value, max, toughnessBonus });
    const after = fatigueState({ value: (Number(value) || 0) + n, max, toughnessBonus });
    const danger = after.level === 'unconscious' || after.level === 'dead';
    return { levels: n, bonus: penitentBonus(n), before: before.value, after: after.value, level: after.level, danger, text: danger ? (after.level === 'dead' ? 'This would kill the Penitent Psyker (Fatigue above twice the limit).' : 'This would make the Penitent Psyker collapse (Fatigue above the limit).') : '' };
}
