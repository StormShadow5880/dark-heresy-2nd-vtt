/**
 * Free follow-up attacks (pure): Counter Attack and Devastating Assault, and the +20 of Double Tap.
 *
 *  - Counter Attack: after a successful PARRY (never a Dodge) a free Standard Attack with the same weapon on the same enemy at -20, once per turn.
 *  - Devastating Assault: after an All Out Attack that HIT, one free second All Out Attack on the same target with the same modifiers. Never a third, none after a miss.
 *  - Double Tap: the second attack of a two-weapon ranged attack is +20 when the first one hit the SAME target with a Standard Attack (not a burst shot).
 * A follow-up is stored on the actor (like the second attack of a Two-Weapon Attack, rules/pending-attack.mjs), costs no action, and expires with the turn it belongs to.
 */
import { hasTalent } from './talent-query.mjs';

export const COUNTER_PENALTY = -20;
export const DOUBLE_TAP_BONUS = 20;

export const KINDS = Object.freeze({
    counter: { label: 'Counter Attack', talent: 'Counter Attack', action: 'Standard Attack', penalty: COUNTER_PENALTY },
    devastating: { label: 'Devastating Assault', talent: 'Devastating Assault', action: 'All Out Attack', penalty: 0 },
});

let counter = 0;
const newId = () => `f${Date.now().toString(36)}${(counter++).toString(36)}`;

/** One stored follow-up. `manual` = the choices of the first attack that carry over (difficulty, modifier, aim). */
export function makeFollowUp({ kind, weaponId, targetUuid, targetName = '', key, manual = null }) {
    const k = KINDS[kind];
    if (!k || !weaponId || !targetUuid) return null;
    return { id: newId(), followUp: true, kind, label: k.label, weaponId, action: k.action, penalty: k.penalty, penaltyFrom: k.label, targetUuid, targetName, key, manual: kind === 'devastating' ? manual : null };
}

/** The follow-ups that are still valid in this turn (a stored one of another turn is gone) */
export const readFollowUps = (stored, currentKey) => (Array.isArray(stored) ? stored : []).filter((f) => f?.id && f.followUp && (f.key === 'free' || f.key === currentKey));

/** A used or stale one is removed; returns the new list and whether the id was valid */
export function claimFromList(stored, id, currentKey) {
    const valid = readFollowUps(stored, currentKey);
    const hit = valid.find((f) => f.id === id);
    return { claimed: hit ?? null, rest: valid.filter((f) => f.id !== id) };
}

/** Counter Attack after the defence: a successful Parry only, once per turn (`usedKeys`: the turn keys in which it was already made or offered) */
export function counterOffer({ talents = [], choice, success = false, usedKeys = [], key } = {}) {
    if (!hasTalent(talents, 'Counter Attack')) return { ok: false, reason: '' };
    if (choice !== 'parry' || !success) return { ok: false, reason: 'only after a successful Parry' };
    if (usedKeys.includes(key)) return { ok: false, reason: 'once per turn' };
    return { ok: true, reason: '' };
}

/** Devastating Assault after an attack: an All Out Attack (melee) that hit, and not itself a follow-up */
export function devastatingOffer({ talents = [], action, melee = false, success = false, isFollowUp = false } = {}) {
    if (!hasTalent(talents, 'Devastating Assault')) return { ok: false, reason: '' };
    if (isFollowUp) return { ok: false, reason: 'no third attack' };
    if (action !== 'All Out Attack' || !melee) return { ok: false, reason: 'only after an All Out Attack' };
    if (!success) return { ok: false, reason: 'none after a miss' };
    return { ok: true, reason: '' };
}

/** What carries over from the first All Out Attack to the free one: the manual choices of the dialog */
export const carryOver = (modifiers = {}) => ({ difficulty: Number(modifiers.difficulty) || 0, modifier: Number(modifiers.modifier) || 0, aim: Number(modifiers.aim) || 0 });

/** The record the first attack of a two-weapon attack leaves for Double Tap */
export const doubleTapRecord = ({ talents = [], ranged = false, action, success = false, targetUuid = null } = {}) =>
    hasTalent(talents, 'Double Tap') && ranged && success && action === 'Standard Attack' && targetUuid ? { targetUuid } : null;

/** +20 on the second attack: the first one hit this same target */
export const doubleTapModifier = ({ record, ranged = false, targetUuid = null } = {}) => (record && ranged && targetUuid && record.targetUuid === targetUuid ? DOUBLE_TAP_BONUS : 0);
