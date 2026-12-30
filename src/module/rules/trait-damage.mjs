/**
 * Damage traits of the attacker (pure).
 *  - Brutal Charge (X): +X damage on every hit of a Charge (a melee attack made with the Charge action), never on another attack.
 *  - Warp Weapons: the attack ignores the PHYSICAL armour points. Warp-protected armour and force fields still work, and the Toughness Bonus still counts.
 *    The system does not know which armour is warp-protected, so the damage dialog asks (a box; armour counts again when ticked).
 */
import { traitLevel, hasTrait } from './tactical/daemonic.mjs';

/** @param p { action, melee, traits: [{ name, level }] } @returns the extra damage per hit (0 when none) */
export function brutalChargeBonus({ action, melee = true, traits = [] } = {}) {
    if (!melee || action !== 'Charge') return 0;
    return traitLevel(traits, 'Brutal Charge');
}

export const hasWarpWeapons = (traits) => hasTrait(traits, 'Warp Weapons');

/** The armour points that reduce a hit by a Warp Weapons attacker: none, unless the player says the armour is warp-protected */
export const armourAgainstWarpWeapons = ({ armour = 0, warpWeapon = false, warpProtected = false } = {}) => (warpWeapon && !warpProtected ? 0 : armour);
