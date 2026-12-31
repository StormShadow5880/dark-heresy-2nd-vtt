/**
 * Shield Wall (Enemies Beyond p. 61, pure): armed with a shield, the character may re-roll ONE failed Parry per round. The new roll replaces the first.
 * A shield is a weapon of the system (Shield, Silver Shield, Power Shield ...): recognised by the name of the weapon the Parry is made with.
 */
import { hasTalent } from './talent-query.mjs';

export const isShield = (weaponName = '') => /\bshield\b/i.test(String(weaponName ?? ''));

/** Once per round: `used` is { combatId, round } of the last use */
export const shieldWallUsed = ({ used = null, combatId = null, round = 0 } = {}) => !!used && !!combatId && used.combatId === combatId && Number(used.round) === Number(round);

/** Is the re-roll offered for this Parry? */
export const shieldWallOffer = ({ talents = [], choice = '', weaponName = '', success = false, used = false } = {}) =>
    hasTalent(talents, 'Shield Wall') && choice === 'parry' && !success && !used && isShield(weaponName);
