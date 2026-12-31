/**
 * Sanctic Purity (Enemies Beyond p. 61, pure): when the character triggers Psychic Phenomena with a power of the Sanctic Daemonology discipline he may
 * spend a Fate point to negate the result entirely. The decision comes after the result is known, so a Perils result of the Phenomena table waits
 * (it is not rolled at once) until the player either negates or lets it go on.
 */
import { hasTalent } from './talent-query.mjs';

export const DISCIPLINE = 'Sanctic Daemonology';

export const purityApplies = ({ talents = [], discipline = '', kind = 'phenomena' } = {}) =>
    kind === 'phenomena' && hasTalent(talents, 'Sanctic Purity') && String(discipline ?? '').trim().toLowerCase() === DISCIPLINE.toLowerCase();

export const PURITY_NOTE = 'Sanctic Purity: a Fate point was spent, the result is negated entirely (and no Perils of the Warp follow).';
