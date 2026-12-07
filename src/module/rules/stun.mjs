import { tr } from '../i18n.mjs';

/**
 * What a stun roll is compared with (GRW p. 224: Toughness Bonus + armour points on the head), built from its parts and not taken blindly
 * from one total. In this system the parts of `armour.head` are: Toughness Bonus (once), the worn armour on the head, the level of the
 * Machine or the Natural Armour trait (the compendium text of Natural Armor says all locations; the Machine text names no location. Both stack with worn armour
 * and not with each other; the larger one counts. OPEN: whether this applies to the head is not decided here, see docs/stunned-and-shocking.md) and armour points of worn cybernetics ("other"). Whether the printed rulebook
 * words it the same way for the head is not checked here (no rulebook text in the repository).
 */
export function stunDefence(head) {
    if (!head) return { defence: undefined, parts: '' };
    const n = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const tb = n(head.toughnessBonus);
    const worn = n(head.value);
    const trait = n(head.traitBonus);
    const other = n(head.total) - tb - worn - trait;
    const bits = [
        [tb, 'PartToughness'], [worn, 'PartArmour'], [trait, 'PartTrait'], [other, 'PartOther'],
    ].filter(([v, k]) => v !== 0 || k === 'PartToughness').map(([v, k]) => tr(`DH2.Stun.${k}`, { n: v }));
    return { defence: tb + worn + trait + other, parts: ` (${bits.join(' + ')})` };
}

/**
 * Stun Attack, the last step (pure): the attack roll was made (with its penalty) and not turned away by a Parry or Dodge, now the stun roll
 * (1d10 + Strength Bonus) is compared with the head armour of the target; higher stuns for the difference in rounds; a tie gives 1 Fatigue
 * and a calculated duration of 0 rounds (no stun state, nothing invented; the GM may correct it).
 */
export function stunOutcome({ total, defence, parts = '' }) {
    const t = Number(total);
    const d = Number(defence);
    if (![t, d].every(Number.isFinite)) return { stunned: false, rounds: 0, text: tr('DH2.Stun.Unjudged') };
    const data = { total: t, defence: d, parts };
    if (t === d) return { stunned: false, tie: true, fatigue: 1, rounds: 0, text: tr('DH2.Stun.Tie'), calc: tr('DH2.Stun.TieCalc', data) };
    if (t > d) {
        const rounds = t - d;
        return { stunned: true, rounds, fatigue: 1, text: tr('DH2.Stun.Stunned', { rounds }), calc: tr('DH2.Stun.StunnedCalc', data) };
    }
    return { stunned: false, rounds: 0, text: tr('DH2.Stun.Glance'), calc: tr('DH2.Stun.GlanceCalc', data) };
}

/** the single stand-in hit of a Stun Attack card (the blow has no damage, only the question: parried, dodged or struck) */
export const STUN_HIT = { location: 'Head', totalDamage: 0, totalPenetration: 0, totalFatigue: 0, conditionalFatigue: 0, directDamage: 0, damageType: 'Impact' };
