/**
 * Manufactorum: haggling and appraising (core book p. 120). Optional and switchable; the trade works without it.
 * A won haggling test lowers the purchase price by 5 % per degree of success, at most 20 %. What a LOST test does is the GM's choice
 * (never random on its own): nothing, a surcharge of up to 10 %, or the dealer refuses. For selling the meaning of a surcharge/bonus is a house
 * setting (`sellBonus`), off by default.
 *
 * Skills: the order names "Persuade (Haggle)" and "Logic (Appraise)". This system has Commerce (Int/Fel) and Logic (Int/Ag) without such specialities.
 * The skill keys are constants here so they can be changed in one place: haggling = commerce, appraising = logic. See docs/manufactorum.md.
 */
export const HAGGLE_SKILL = 'commerce';
export const APPRAISE_SKILL = 'logic';

export const MAX_HAGGLE_DISCOUNT = 20;
export const MAX_SURCHARGE = 10;

/** The discount in percent for the degrees of success of a WON test (5 % per degree, at most 20 %) */
export function haggleDiscount(degrees) {
    const d = Math.trunc(Number(degrees) || 0);
    return d < 1 ? 0 : Math.min(MAX_HAGGLE_DISCOUNT, d * 5);
}

export const LOST_MODES = ['none', 'surcharge', 'refuse'];

/** The effect of a LOST test by the GM's setting: { surchargePercent, refused } */
export function lostOutcome({ mode = 'none', surcharge = 0 }) {
    if (mode === 'refuse') return { surchargePercent: 0, refused: true };
    if (mode === 'surcharge') return { surchargePercent: Math.max(0, Math.min(MAX_SURCHARGE, Math.trunc(Number(surcharge) || 0))), refused: false };
    return { surchargePercent: 0, refused: false };
}

/** Typical skill values of a dealer without an NPC (house rule, configurable in the location) */
export const DEALER_LEVELS = Object.freeze({ novice: 25, ordinary: 35, experienced: 45, professional: 55, master: 65 });
