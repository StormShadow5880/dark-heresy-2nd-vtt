/**
 * Weapon Butt: the improvised melee attack with a wielded ranged weapon of the class Basic (pure, no Foundry).
 * Dark Heresy 2E Core Rulebook p. 159-160 (improvised weapon profile, rifle butt) and p. 150 (Unbalanced, Weapon Training), as given for this feature;
 * not checked against the book in this environment.
 *
 *  - the weapon stays the same equipped weapon; the butt is a derived melee profile (never stored, no second inventory item)
 *  - Weapon Skill, damage 1d10 - 2 + Strength Bonus (the melee damage rules add the bonus, never written into the formula), Impact, Penetration 0
 *  - qualities Primitive (7) and Unbalanced (Unbalanced: -10 when parrying with this profile, no Lightning Attack; Swift Attack is not banned by it)
 *  - no ammunition is used; nothing of the ranged profile (damage, Scatter, ammunition, ranged modifiers) is carried over
 *  - the profile is a Low-Tech weapon: Weapon Training (Low-Tech) is needed, without it the general -20 of an untrained weapon applies;
 *    Weapon Training for the ranged weapon does not replace it
 *  - only for Basic weapons for now (Pistol, Heavy, built-in blades and other special cases get no profile)
 */
import { hasTalent } from './talent-query.mjs';

export const BUTT_FLAG = 'weaponButt';
export const BUTT_LABEL = 'Weapon Butt';
export const BUTT_PREFIX = 'butt:';
export const UNTRAINED_MALUS = -20;

/** Can this weapon be used for a Weapon Butt? Only equipped-capable ranged weapons of the class Basic */
export const canWeaponButt = (weapon) => weapon?.type === 'weapon' && String(weapon.system?.class ?? '').toLowerCase() === 'basic';

/** The profile (the numbers of the table) */
export const BUTT_PROFILE = Object.freeze({
    class: 'Melee',
    type: 'Low-Tech',
    damage: '1d10-2',
    damageType: 'Impact',
    penetration: 0,
    attackBonus: 0,
    specials: Object.freeze([
        { name: 'Primitive', hasLevel: true, level: 7 },
        { name: 'Unbalanced', hasLevel: false },
    ]),
});

/** Weapon Training (Low-Tech) present? A missing training is the general -20 of an untrained weapon */
export function buttTraining(talents) {
    const trained = hasTalent(talents, 'Weapon Training', 'Low-Tech');
    return { trained, malus: trained ? 0 : UNTRAINED_MALUS };
}

/** "butt:<weaponId>" -> the id of the ranged weapon, otherwise null */
export const buttSourceId = (itemId) => (String(itemId ?? '').startsWith(BUTT_PREFIX) ? String(itemId).slice(BUTT_PREFIX.length) : null);

/** The id of the virtual item (16 characters like every document id, different from the weapon's own id) */
export const buttItemId = (weaponId) => `Butt${String(weaponId).padEnd(12, '0').slice(0, 12)}`;
