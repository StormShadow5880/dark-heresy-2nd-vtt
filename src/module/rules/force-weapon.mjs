/**
 * Force quality (pure). In the hands of a psyker a Force weapon deals bonus damage and gains bonus penetration equal to the psyker's BASE psy rating, and
 * its damage type becomes Energy. After damaging an opponent the psyker may take a Focus Power action (opposed Willpower, Half Action): on a win each
 * degree adds 1d10 Energy damage that ignores armour and Toughness Bonus (base psy rating, no Psychic Phenomena).
 */
import { compareTests } from './tactical/compare.mjs';

/** Is it a Force weapon: the quality "Force" on the weapon or the weapon type Force */
export const isForceWeapon = ({ hasQuality = false, type = '' } = {}) => !!hasQuality || String(type ?? '').toLowerCase() === 'force';

/** The bonus of one hit; none without psy rating (a non-psyker gets the plain weapon) */
export function forceBonus({ isForce = false, psyRating = 0 } = {}) {
    const pr = Math.max(0, Math.floor(Number(psyRating) || 0));
    if (!isForce || pr < 1) return null;
    return { damage: pr, penetration: pr, damageType: 'Energy' };
}

/** The opposed Willpower test after a hit: 'win' with the dice of Energy damage, 'lose', or 'gm' (draw or both failed) */
export function forceFocusOutcome({ psyker, target } = {}) {
    const r = compareTests({ ...psyker }, { ...target });
    if (r.needsGm) return { outcome: 'gm', dice: 0 };
    if (r.winner !== 'a') return { outcome: 'lose', dice: 0 };
    return { outcome: 'win', dice: Math.max(1, r.net) };
}

/** Quality keys of the weapon data (legacy `special` map) to the names of the Attack Specials compendium; hyphenated names are not simply capitalised */
const NAMES = { 'power-field': 'Power Field', 'razor-sharp': 'Razor Sharp', 'twin-linked': 'Twin-Linked' };
export const specialName = (key) => NAMES[String(key).toLowerCase()] ?? (key ? key[0].toUpperCase() + key.substring(1) : '');
