/**
 * Luminen Shock and Luminen Blast (pure): talents that turn the luminen implants into a weapon.
 *  - Shock: counts as a melee weapon, 1d10 + Willpower Bonus Energy damage, Penetration 0, Shocking.
 *  - Blast: counts as a single-shot Pistol, range 10 m, 1d10 + twice the Willpower Bonus Energy damage, Penetration 0, Shocking.
 *  Both: afterwards a Toughness test; a failure is 1 level of Fatigue. The weapon is trained (no untrained penalty), never stored, no ammunition.
 */
import { hasTalent } from './talent-query.mjs';

export const LUMINEN_FLAG = 'luminen';
export const LUMINEN_ID = { shock: 'LuminenShock0000', blast: 'LuminenBlast0000' };

/** The profiles the actor owns: [{ kind: 'shock'|'blast', name, class, damage, bonus, ... }] */
export function luminenProfiles({ talents = [], willpowerBonus = 0 } = {}) {
    const wpb = Math.max(0, Number(willpowerBonus) || 0);
    const out = [];
    if (hasTalent(talents, 'Luminen Shock')) out.push({ kind: 'shock', name: 'Luminen Shock', class: 'Melee', damage: '1d10', bonus: wpb, damageType: 'Energy', penetration: 0, range: 0, rateOfFire: { single: 1, burst: 0, full: 0 }, specials: [{ name: 'Shocking', hasLevel: false }] });
    if (hasTalent(talents, 'Luminen Blast')) out.push({ kind: 'blast', name: 'Luminen Blast', class: 'Pistol', damage: '1d10', bonus: 2 * wpb, damageType: 'Energy', penetration: 0, range: 10, rateOfFire: { single: 1, burst: 0, full: 0 }, specials: [{ name: 'Shocking', hasLevel: false }] });
    return out;
}

/** After the attack: the Toughness test; a failure costs 1 Fatigue */
export const luminenStrain = ({ success }) => ({ fatigue: success ? 0 : 1, text: success ? 'The implants hold: no strain.' : 'The implants burn: 1 level of Fatigue.' });
