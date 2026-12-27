/**
 * Mechanical effects of the craftsmanship (DH2 core rulebook p. 142 as given in the Manufactorum 2.0 order), derived from the stored
 * quality of an item. Pure. NOTHING here writes into the item: base values stay unchanged, the effective value is calculated each time, so
 * it can never add up and a change of the quality is fully reversible. The condition (intact / damaged / destroyed) is independent of it.
 *
 *  Melee weapon : Poor -10 WS, Good +5 WS, Best +10 WS and +1 damage
 *  Ranged weapon: Poor Unreliable, Good Reliable (or Unreliable removed), Best like Good and never a jam or an overheat
 *  Armour       : Poor max Agility -10, Good +10, Best +10 and +1 AP on every protected zone (AP above 0)
 *  Cybernetics  : no general bonus, the effect of the implant itself (item effects `quality`, rules/item-effects.mjs)
 * Assumption (not verified against the book): Poor on a Reliable weapon removes Reliable and adds no Unreliable.
 */
import { qualityOf } from './market/craftsmanship.mjs';

export const MELEE_WS = Object.freeze({ poor: -10, common: 0, good: 5, best: 10 });
export const ARMOUR_MAX_AGILITY = Object.freeze({ poor: -10, common: 0, good: 10, best: 10 });

const isMeleeClass = (cls) => String(cls ?? '').toLowerCase() === 'melee';
/** The kinds of weapon that get the quality effect: melee, or ranged (everything with a range that is not Melee) */
export const weaponKind = (weapon) => (isMeleeClass(weapon?.system?.class) ? 'melee' : 'ranged');

/** WS modifier of a melee weapon (0 for anything else) */
export function weaponSkillModifier(weapon) {
    if (weapon?.type !== 'weapon' || weaponKind(weapon) !== 'melee') return 0;
    return MELEE_WS[qualityOf(weapon.system?.craftsmanship)];
}

/** Extra damage of the weapon (Best melee +1) */
export function damageBonus(weapon) {
    return weapon?.type === 'weapon' && weaponKind(weapon) === 'melee' && qualityOf(weapon.system?.craftsmanship) === 'best' ? 1 : 0;
}

/**
 * The special rules of a ranged weapon after the quality (names, lower case, no duplicates), and whether it can jam at all.
 * @param names the Attack Special names of the weapon (strings or { name })
 * @returns {{ names: string[], noTrouble: boolean }}
 */
export function effectiveSpecials(names, weapon) {
    const list = [...new Set((names ?? []).map((n) => String(n?.name ?? n)))];
    const low = list.map((n) => n.toLowerCase());
    if (weapon?.type !== 'weapon' || weaponKind(weapon) !== 'ranged') return { names: list, noTrouble: false };
    const q = qualityOf(weapon.system?.craftsmanship);
    const without = (n) => list.filter((x) => x.toLowerCase() !== n);
    let out = list;
    if (q === 'poor') out = low.includes('reliable') ? without('reliable') : low.includes('unreliable') ? list : [...list, 'Unreliable'];
    if (q === 'good' || q === 'best') out = low.includes('unreliable') ? without('unreliable') : low.includes('reliable') ? list : [...list, 'Reliable'];
    return { names: out, noTrouble: q === 'best' };
}

/** Maximum Agility of an armour after the quality; null when the armour has no maximum (0 / empty in the data) */
export function maxAgility(armour) {
    const base = Number(armour?.system?.maxAgility);
    if (armour?.type !== 'armour' || !(base > 0)) return null;
    return Math.max(0, base + ARMOUR_MAX_AGILITY[qualityOf(armour.system?.craftsmanship)]);
}

/** +1 AP of a Best armour on a zone that is protected at all */
export const armourPointsBonus = (armour, basePoints) => (armour?.type === 'armour' && qualityOf(armour.system?.craftsmanship) === 'best' && Number(basePoints) > 0 ? 1 : 0);
