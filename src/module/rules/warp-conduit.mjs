/**
 * Warp Conduit (talent, DH2 core p. 132): "Spend a Fate Point to add 1d5 to the Psy Rating, but add +30 to the roll on the Psychic Phenomena table."
 * The player chooses the rating as always (and that choice is checked against the limit of the kind of psyker). If he uses the talent the system
 * rolls the d5 after that, adds it to the rating that is really used (the EFFECTIVE rating) and only then is the result determined: the push is counted
 * from the effective rating, power, range, damage and the Phenomena see it. The limit of the kind of psyker is checked for the chosen rating only,
 * the d5 is what the talent grants. The Fate Point is spent only when the power is really manifested.
 */
export const TALENT = 'Warp Conduit';
export const PHENOMENA_BONUS = 30;

export const hasTalent = (itemNames = []) => itemNames.some((n) => String(n ?? '').trim().toLowerCase() === TALENT.toLowerCase());

/** Can the talent be used now? */
export function canUse({ hasTalent: has, fate }) {
    if (!has) return { ok: false, reason: 'The character does not have the Warp Conduit talent.' };
    if (!(Number(fate) >= 1)) return { ok: false, reason: 'Warp Conduit needs a Fate Point: none left.' };
    return { ok: true };
}

/** The rating that is really used: chosen + d5 (a d5 outside 1..5 is not accepted) */
export function effectiveRating(chosen, d5) {
    const n = Math.floor(Number(chosen) || 0);
    const d = Math.trunc(Number(d5));
    if (!(d >= 1 && d <= 5)) return n;
    return n + d;
}

/** Modifier for the Phenomena roll */
export const phenomenaModifier = (used) => (used ? PHENOMENA_BONUS : 0);

export const describe = ({ chosen, d5 }) => `Warp Conduit: Psy Rating ${chosen} + 1d5 (${d5}) = ${effectiveRating(chosen, d5)}; +${PHENOMENA_BONUS} on the Psychic Phenomena roll.`;

/** The modifier of the test from the Psy Rating: 10 per point the chosen rating is below (+) or above (-) the free rating. The d5 is not part of the chosen rating. */
export const ratingBonus = ({ available, used, d5 = 0 }) => 10 * Math.floor(Number(available) - (Number(used) - (Number(d5) || 0)));
