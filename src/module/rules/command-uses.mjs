/**
 * The special uses of Command (Core Rulebook p. 101, pure):
 *  Inspire: Full Action, Challenging (+0) Command test; inspired followers get +10 on their NEXT skill or characteristic test (attack tests count).
 *  Terrify: Reaction; when allies fail their Willpower test against a Fear-causing foe, a Command test opposed by the Willpower of the creature;
 *  both add +10 for each level of Fear they possess. On a success the allies ignore the effects of Fear from this creature for the rest of the encounter.
 *  Without Inspiring Aura (Enemies Beyond p. 61) it works for followers only; with it for allies of any kind.
 * The shock table of a failed Fear test waits until the Terrify reaction was made or declined (the project's reading of the sequence).
 */
import { hasTalent } from './talent-query.mjs';
import { compareTests } from './tactical/compare.mjs';

export const INSPIRE_BONUS = 10;
export const INSPIRE_MODIFIER = 0;
export const FEAR_STEP = 10;

/** The record of an inspired follower */
export const inspiredRecord = ({ by = '', now = 0 } = {}) => ({ by, at: Number(now) || 0 });

/** The modifier of an inspired test (0 when nothing is waiting) */
export const inspiredBonus = (record) => (record ? INSPIRE_BONUS : 0);

/** The +10 per own level of Fear of each side */
export const terrifyModifiers = ({ leaderFear = 0, creatureFear = 0 } = {}) => ({
    leader: FEAR_STEP * Math.max(0, Number(leaderFear) || 0),
    creature: FEAR_STEP * Math.max(0, Number(creatureFear) || 0),
});

/** Can this leader terrify allies that are not confirmed followers? Only with Inspiring Aura. */
export const terrifyReach = (talents) => (hasTalent(talents, 'Inspiring Aura') ? 'allies' : 'followers');

/** Result of the opposed test: 'success', 'failure' or 'gm' (a tie or two failures: the GM decides) */
export function terrifyOutcome({ leader, creature }) {
    const r = compareTests({ ...leader }, { ...creature });
    if (r.needsGm) return { outcome: 'gm', options: r.options };
    return { outcome: r.winner === 'a' ? 'success' : 'failure', options: [] };
}

/** Does a stored shield still protect against this source? It ends with the combat it was made in (no combat: only while no combat runs) */
export function shieldHolds(shields, sourceUuid, combatId = null) {
    const s = shields?.[sourceUuid];
    return !!s && (s.combatId ?? null) === (combatId ?? null);
}
export const withShield = (shields, sourceUuid, combatId = null) => ({ ...(shields ?? {}), [sourceUuid]: { combatId: combatId ?? null } });
