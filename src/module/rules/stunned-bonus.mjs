/**
 * Attacks against a stunned character (pure). Project decision / rule as given: an attack with Weapon Skill or Ballistic Skill
 * against a stunned character gets +20.
 *  - the state is recognised by the stable condition id (never by a name or a description text),
 *  - several Stunned effects on the target are still only +20,
 *  - the bonus belongs to the attack's own target: it is computed from that target only,
 *  - without a selected target the dialog offers a switch; a detected stun and the switch never add up (one modifier).
 */
export const STUNNED_BONUS = 20;
export const STUNNED_CONDITION = 'stunned';

/**
 * @param conditionIds {string[]} stable ids of the conditions on the target (empty without a target)
 * @param manual {boolean} the switch of the dialog
 * @param attackChar {string} 'WS' | 'BS' | other (Strength, Willpower …)
 * @returns {{value: number, source: 'auto'|'manual'|null, detected: boolean}}
 */
export function stunnedBonus({ conditionIds = [], manual = false, attackChar = 'WS' } = {}) {
    const detected = conditionIds.includes(STUNNED_CONDITION);
    if (!['WS', 'BS'].includes(attackChar)) return { value: 0, source: null, detected };
    if (detected) return { value: STUNNED_BONUS, source: 'auto', detected };
    if (manual) return { value: STUNNED_BONUS, source: 'manual', detected };
    return { value: 0, source: null, detected };
}

export const STUNNED_MODIFIER_KEY = 'target stunned';

/** Puts the bonus into (or takes it out of) a modifiers object. One key: a detected stun and the switch never count twice. */
export function applyStunned(modifiers, args) {
    const found = stunnedBonus(args);
    if (found.value) modifiers[STUNNED_MODIFIER_KEY] = found.value;
    else delete modifiers[STUNNED_MODIFIER_KEY];
    return found;
}
