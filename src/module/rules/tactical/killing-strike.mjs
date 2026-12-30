/**
 * Killing Strike (Core Rulebook p. 129), pure: 1 Fate Point at the START of the own turn; until the end of that round ALL own melee attacks cannot be
 * dodged or parried (force fields and other protections stay). The state is one round number on the combatant; no box per hit, no second Fate Point.
 * @param p { flagRound: number|null (stored), round: current round, inCombat: boolean, actionsBooked: number (entries in the account of this turn) }
 * @returns {{ active, canStart, reason }}
 */
export function killingStrikeState({ flagRound = null, round = 0, inCombat = false, actionsBooked = 0 } = {}) {
    if (!inCombat) return { active: false, canStart: true, reason: '' };
    if (flagRound !== null && flagRound !== undefined && Number(flagRound) === Number(round)) return { active: true, canStart: false, reason: '' };
    if (actionsBooked > 0) return { active: false, canStart: false, reason: 'Killing Strike must be declared at the start of your own turn, before the first action.' };
    return { active: false, canStart: true, reason: '' };
}
