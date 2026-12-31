/**
 * Push the Limit (Enemies Beyond p. 63, pure): once per round +20 on an Operate test; failing it by 4 or more degrees of failure means 1d5 on
 * Table 732 (Motive Systems Critical Hit effects), or on Table 718 (Impact Critical effects, Leg) when riding a living mount. The tables are not in the
 * system: the card names them and shows the d5, the GM applies the result.
 */
import { hasTalent } from './talent-query.mjs';

export const BONUS = 20;
export const FAIL_DEGREES = 4;

/** Once per round: `used` is { combatId, round } of the last use */
export const pushUsedThisRound = ({ used = null, combatId = null, round = 0 } = {}) => !!used && !!combatId && used.combatId === combatId && Number(used.round) === Number(round);

export function pushOffer({ talents = [], skillKey = '', used = false } = {}) {
    if (!hasTalent(talents, 'Push the Limit') || !/^operate/i.test(String(skillKey)) || used) return [];
    return [{ id: 'talent:pushlimit', item: 'Push the Limit', modifier: BONUS, condition: 'Once per round. Failing by 4 or more degrees means a roll on the Critical table of the vehicle or steed.', preset: false, label: 'Push the Limit' }];
}

/** The note after the roll */
export function pushOutcome({ ticked = false, success = false, ruleDof = 0, d5 = 0 } = {}) {
    if (!ticked) return null;
    if (success || Number(ruleDof) < FAIL_DEGREES) return 'Push the Limit: +20, no consequence.';
    return `Push the Limit: failed by ${ruleDof} degrees. Roll 1d5 (${d5}) on Table 732 (Motive Systems Critical Hit effects), or on Table 718 (Impact Critical effects, Leg) for a living mount. The GM applies the result.`;
}
