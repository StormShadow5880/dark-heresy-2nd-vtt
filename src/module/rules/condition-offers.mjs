/**
 * Healing and condition talents (pure).
 *  - Prosanguine: 10 minutes and a Tech-Use test heal 1d5 damage; a roll of 96 or more takes the ability away for one week (game time).
 *    The 10 minutes are narrative (the system does not advance the clock), the week is kept on the actor.
 *  - Never Die: one Fate Point, in a combat; until that combat ends the penalties of fatigue are ignored (the values stay). Afterwards they count as normal.
 *    No protection from sudden death, and unconsciousness and death by fatigue are NOT suppressed.
 */
import { hasTalent } from './talent-query.mjs';

export const WEEK_SECONDS = 7 * 24 * 3600;
export const LOCK_ROLL = 96;

export function prosanguineStatus({ talents = [], lockedUntil = null, now = 0 } = {}) {
    if (!hasTalent(talents, 'Prosanguine')) return { ok: false, reason: 'no Prosanguine' };
    if (lockedUntil !== null && Number(lockedUntil) > Number(now)) return { ok: false, reason: 'lost for a week after a roll of 96 or more', until: Number(lockedUntil) };
    return { ok: true, reason: '' };
}

/** @param p { success, roll, now } */
export function prosanguineOutcome({ success = false, roll = 0, now = 0 } = {}) {
    const lock = Number(roll) >= LOCK_ROLL;
    return { heal: !!success && !lock, lock, lockedUntil: lock ? Number(now) + WEEK_SECONDS : null };
}

export function neverDieStart({ talents = [], fate = 0, inCombat = false, active = false } = {}) {
    if (!hasTalent(talents, 'Never Die')) return { ok: false, reason: 'no Never Die' };
    if (!inCombat) return { ok: false, reason: 'only in a combat' };
    if (active) return { ok: false, reason: 'already active in this combat' };
    if (Number(fate) < 1) return { ok: false, reason: 'no Fate Point left' };
    return { ok: true, reason: '' };
}

/** Active while the combat of the record is still running */
export const neverDieActive = ({ record, combatId = null, started = false } = {}) => !!record && !!combatId && started && record.combatId === combatId;
