/**
 * Stun Attack, the last step (pure): the attack roll was made (with its penalty) and not turned away by a Parry or Dodge, now the stun roll
 * (1d10 + Strength Bonus) is compared with the head armour of the target; equal or higher stuns for the difference in rounds.
 */
export function stunOutcome({ total, defence }) {
    const t = Number(total);
    const d = Number(defence);
    if (![t, d].every(Number.isFinite)) return { stunned: false, rounds: 0, text: 'The blow cannot be judged: the GM decides.' };
    if (t >= d) {
        const rounds = t - d;
        return { stunned: true, rounds, text: `The foe reels, stunned for ${rounds} round(s) and weary.`, calc: `Stun roll ${t} vs ${d}: stunned for the difference, one level of Fatigue.` };
    }
    return { stunned: false, rounds: 0, text: 'The blow glances off: the foe shakes it off.', calc: `Stun roll ${t} vs ${d}.` };
}

/** the single stand-in hit of a Stun Attack card (the blow has no damage, only the question: parried, dodged or struck) */
export const STUN_HIT = { location: 'Head', totalDamage: 0, totalPenetration: 0, totalFatigue: 0, conditionalFatigue: 0, directDamage: 0, damageType: 'Impact' };
