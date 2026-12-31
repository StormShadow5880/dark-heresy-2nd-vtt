/**
 * Defence talents and traits (pure).
 *  - Sturdy (trait): +20 to the defence against Grapple, Knock Down and Takedown. No general defence bonus.
 *  - Hard Target: after a Run or a Charge, ranged attacks against the character are -20 until the start of its next turn; melee attacks are unchanged.
 *  - Step Aside: one additional Dodge or Parry per round (one more Reaction). The same attack never costs two: that is the key of the Reaction.
 */
import { hasTalent } from './talent-query.mjs';

export const STURDY_BONUS = 20;
export const HARD_TARGET_PENALTY = -20;
export const HARD_TARGET_ACTIONS = ['Run', 'Charge'];

/** The defence bonus of the target against this attack, as a positive number, and the line for the card */
export function sturdyDefence({ traits = new Set(), action = '', takedown = false } = {}) {
    if (!traits.has('sturdy')) return { value: 0, note: '' };
    if (takedown || ['Grapple', 'Knock Down'].includes(action)) return { value: STURDY_BONUS, note: 'Sturdy: +20 to the defence against Grapple, Knock Down and Takedown.' };
    return { value: 0, note: '' };
}

export const isHardTargetAction = (name) => HARD_TARGET_ACTIONS.includes(name);

/** The record kept on the combatant: the round of the Run or Charge and the turn index of the character */
export const hardTargetRecord = ({ round, turnIndex }) => ({ round, turnIndex });

/**
 * Is Hard Target active now? From the Run or Charge until the start of the next own turn: in the same round, or in the next one while the own turn has not come yet.
 * @param p { record, round, turn (the index of the turn that is up now) }
 */
export function hardTargetActive({ record, round, turn }) {
    if (!record) return false;
    if (round === record.round) return true;
    return round === record.round + 1 && turn < record.turnIndex;
}

/** The attack modifier against a Hard Target: ranged attacks only */
export function hardTargetModifier({ talents = [], melee = false, ranged = false, active = false } = {}) {
    if (!ranged || melee || !active || !hasTalent(talents, 'Hard Target')) return 0;
    return HARD_TARGET_PENALTY;
}

export const stepAsideReactions = (talents) => (hasTalent(talents, 'Step Aside') ? 1 : 0);
