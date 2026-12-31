/**
 * Divine Protection (Enemies Within p. 57, pure): attacks with the Spray quality only affect enemies. The system does not know who is a friend:
 * the card of the Spray carries a note, and a target whose token has the same disposition as the attacker's gets a stronger one. Nothing is removed.
 */
import { hasTalent } from './talent-query.mjs';

export const DIVINE_NOTE = 'Divine Protection: this Spray only affects enemies. Check the list and take allies out by hand.';
export const DIVINE_ALLY_NOTE = 'Divine Protection: this token is on the attacker\'s side, probably not hit.';

/** The notes of one row; `sameSide` is the guess from the token dispositions */
export function divineNotes({ talents = [], spray = false, sameSide = false } = {}) {
    if (!spray || !hasTalent(talents, 'Divine Protection')) return [];
    return sameSide ? [DIVINE_NOTE, DIVINE_ALLY_NOTE] : [DIVINE_NOTE];
}
