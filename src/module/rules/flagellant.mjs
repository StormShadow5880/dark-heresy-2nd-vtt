/**
 * Flagellant (Enemies Within p. 57, pure): a Full Action; the character suffers 1d5-2 Fatigue (at least 1, never wounds) and gets +10 on Willpower
 * tests to RESIST Fear, Pinning, psychic powers and Corruption (no general Willpower bonus) for one hour or until the end of the current encounter.
 * It does not stack. While it is active the character may fall into a Frenzy as a Free Action.
 */
import { hasTalent } from './talent-query.mjs';

export const FLAGELLANT_SECONDS = 3600;
export const RESISTS = ['Fear', 'Pinning', 'Psychic Powers', 'Corruption'];

/** The Fatigue of the activation from the 1d5 */
export const flagellantFatigue = (d5) => Math.max(1, (Number(d5) || 0) - 2);

/** The record that is stored: until (world seconds), combatId (null outside of a combat) */
export const flagellantRecord = ({ now = 0, combatId = null } = {}) => ({ until: Number(now) + FLAGELLANT_SECONDS, combatId: combatId ?? null });

/** Is it running? Over after the hour, or when the combat it was started in is no longer the running one */
export function flagellantActive({ record = null, now = 0, combatId = null, started = false } = {}) {
    if (!record || !Number.isFinite(Number(record.until)) || Number(now) >= Number(record.until)) return false;
    if (record.combatId) return !!started && combatId === record.combatId;
    return true;
}

export function flagellantStart({ talents = [], willpower = 0, active = false } = {}) {
    if (!hasTalent(talents, 'Flagellant')) return { ok: false, reason: 'no Flagellant' };
    if (active) return { ok: false, reason: 'already active (it does not stack)' };
    if (Number(willpower) < 30) return { ok: false, reason: 'needs Willpower 30' };
    return { ok: true, reason: '' };
}

/** The tick in the dialog of a Willpower test (not a skill) while it is active */
export function flagellantOffer({ active = false, skillKey = null, charKey = null } = {}) {
    if (!active || skillKey || charKey !== 'willpower') return [];
    return [{ id: 'talent:flagellant', item: 'Flagellant', modifier: 10, condition: `Only a test to resist ${RESISTS.join(', ')}.`, preset: false, label: 'Flagellant' }];
}

/** The cost of the Frenzy preparation (Full Action = 2 Half Actions, free while Flagellant is active) */
export const frenzyCost = ({ flagellant = false } = {}) => (flagellant ? 0 : 2);
