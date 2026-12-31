/**
 * Bodyguard (pure): after a successful attack against an ally a character with the talent may use a Reaction to move up to his Half Move and
 * step between attacker and target; the attack is then resolved against him (and he may Parry a melee attack). The system only SHOWS this:
 * the player moves the token, the GM assigns the damage to the bodyguard.
 */
import { hasTalent } from './talent-query.mjs';

export const hasBodyguard = (talents) => hasTalent(talents, 'Bodyguard');

/**
 * May this character step in for this row of the attack card?
 * @param p { talents, guardUuid, targetUuid, attackerUuid, rowState ('open' = the damage is not assigned yet), alreadyGuarded }
 */
export function bodyguardStatus({ talents = [], guardUuid = '', targetUuid = '', attackerUuid = '', rowState = 'open', alreadyGuarded = false } = {}) {
    if (!hasBodyguard(talents)) return { ok: false, reason: 'no Bodyguard' };
    if (rowState !== 'open') return { ok: false, reason: 'the hit has been resolved already' };
    if (alreadyGuarded) return { ok: false, reason: 'somebody has stepped in already' };
    if (guardUuid && (guardUuid === targetUuid || guardUuid === attackerUuid)) return { ok: false, reason: 'cannot step in for oneself or for the attacker' };
    return { ok: true, reason: '' };
}

/** The distance warning: only a warning, never a block (the player judges the map). distance in metres, NaN when unknown */
export function bodyguardReach({ distance = NaN, half = NaN } = {}) {
    const d = Number(distance);
    const h = Number(half);
    if (!Number.isFinite(d) || !Number.isFinite(h)) return { inReach: true, warning: '' };
    return d <= h ? { inReach: true, warning: '' } : { inReach: false, warning: `The target is ${Math.round(d)} m away, the Half Move is ${Math.round(h)} m.` };
}

/** The line on the row of the card */
export const bodyguardNote = ({ guard, target, melee = false }) =>
    `Bodyguard: ${guard} steps in with a Reaction. The hit goes against ${guard}, not against ${target}${melee ? '; ' + guard + ' may also Parry' : ''}. The player moves the token, the GM assigns the damage to ${guard}.`;
