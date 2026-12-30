/**
 * Talent actions of the action list (pure).
 *  - Disarm (Full Action, melee): opposed Weapon Skill test; a win makes the foe drop the weapon; with 3 or more degrees of success of the attacker he may take it.
 *  - Technical Knock: clearing a jam within touch costs a Half Action instead of a Full Action. The existing rule stays: one attempt per round.
 *  - Thunder Charge: before a Charge, each enemy in the way makes an opposed Strength test; the loser is Prone. The Charge on the original target stays.
 *  - Sprint: the Full Move is raised by the Agility Bonus. (A second double run in the next round costing a Fatigue is not counted by the system.)
 */
import { hasTalent } from './talent-query.mjs';
import { compareTests } from './tactical/compare.mjs';

/** Disarm result of the opposed test: `won` = the attacker won, `ownDegrees` = his rule degrees of success */
export function disarmOutcome({ won = false, ownDegrees = 0 } = {}) {
    if (!won) return { drops: false, takeOver: false, text: 'The foe keeps the weapon.' };
    const takeOver = (Number(ownDegrees) || 0) >= 3;
    return { drops: true, takeOver, text: takeOver ? 'The foe drops the weapon. With 3 or more degrees you may take it into your own hands (no copy is made: the GM moves the item).' : 'The foe drops the weapon to the ground.' };
}

export const jamClearCost = (talents) => (hasTalent(talents, 'Technical Knock') ? 1 : 2);

/** The distances with Sprint: Full Move + Agility Bonus */
export function sprintMovement(m, { talents = [], agilityBonus = 0 } = {}) {
    if (!m || !hasTalent(talents, 'Sprint')) return m;
    return { ...m, full: m.full + Math.max(0, Number(agilityBonus) || 0) };
}

/**
 * One enemy in the way: the opposed Strength test. @param a the charger, b the blocker: { success, ruleDos, bonus, roll }
 * @returns {{ loser: 'charger'|'blocker'|null, needsGm: boolean }}
 */
export function thunderChargeResult(a, b) {
    const r = compareTests(a, b);
    if (r.needsGm || !r.winner) return { loser: null, needsGm: true };
    return { loser: r.winner === 'a' ? 'blocker' : 'charger', needsGm: false };
}
