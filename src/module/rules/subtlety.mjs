/**
 * The warband's Subtlety (pure, Core Rulebook p. 125 and 270-276): one global value 0-100, start 50, kept for the GM only. The level
 * (rules/subtlety-tiers.mjs) is shown, it changes nothing mechanically. Every change is a log entry that can be taken back.
 */
import { hasTalent } from './talent-query.mjs';
import { TIERS } from './subtlety-tiers.mjs';

export const SUBTLETY_MIN = 0;
export const SUBTLETY_MAX = 100;
export const SUBTLETY_START = 50;
export const LOG_LIMIT = 200;
export const OPS_LIMIT = 300;

export const clampSubtlety = (v) => Math.min(SUBTLETY_MAX, Math.max(SUBTLETY_MIN, Math.trunc(Number(v)) || 0));

/** The level of a value: 0 is the special level 0 (the Inquisition revealed), 1-10 the first band */
export const tierOf = (value, tiers = TIERS) => tiers.find((t) => clampSubtlety(value) >= t.from && clampSubtlety(value) <= t.to) ?? tiers[1];

export const emptyState = () => ({ value: SUBTLETY_START, log: [], ops: [] });

/**
 * Sets a new value as a log entry. `opId` makes the change idempotent (a repeated request finds it done).
 * @returns {{ state, entry|null, duplicate }}
 */
export function change(state, { to, reason = '', kind = 'set', opId = null, actor = null, influence = null, now = 0, id = null }) {
    if (opId && state.ops.includes(opId)) return { state, entry: null, duplicate: true };
    const before = clampSubtlety(state.value);
    const after = clampSubtlety(to);
    const entry = { id: id ?? `${now}-${state.log.length}`, at: now, kind, reason, before, after, delta: after - before, actor, influence, undone: false };
    return {
        state: { value: after, log: [entry, ...state.log].slice(0, LOG_LIMIT), ops: opId ? [...state.ops, opId].slice(-OPS_LIMIT) : state.ops },
        entry,
        duplicate: false,
    };
}

/** Takes an entry back, relative to the value as it is now (a later change stays). A second undo does nothing. */
export function undo(state, entryId, { now = 0, id = null } = {}) {
    const entry = state.log.find((e) => e.id === entryId);
    if (!entry || entry.undone || entry.kind === 'undo') return { state, entry: null, original: null };
    const to = clampSubtlety(state.value) - entry.delta;
    const log = state.log.map((e) => (e.id === entryId ? { ...e, undone: true } : e));
    const back = { id: id ?? `${now}-${log.length}`, at: now, kind: 'undo', reason: `Undo: ${entry.reason || entry.kind}`, before: clampSubtlety(state.value), after: clampSubtlety(to), delta: clampSubtlety(to) - clampSubtlety(state.value), actor: entry.actor, influence: null, undone: false };
    return { state: { ...state, value: clampSubtlety(to), log: [back, ...log].slice(0, LOG_LIMIT) }, entry: back, original: entry };
}

/**
 * A loss of Subtlety with what reduces it: the Quarantine origin ("Secretive by Nature": 2 less, at least a reduction of 1) and Delicate Interrogation
 * (1d5 less in an Interrogation; a negative result is a gain of 1). `delicateRoll` is the 1d5.
 */
export function lossResult({ amount, quarantine = false, delicate = false, delicateRoll = 0 } = {}) {
    let loss = Math.max(0, Math.trunc(Number(amount)) || 0);
    const notes = [];
    if (delicate) {
        loss -= Number(delicateRoll) || 0;
        notes.push(`Delicate Interrogation: ${Number(delicateRoll) || 0} less`);
        if (loss < 0) {
            notes.push('negative result: the warband gains 1');
            return { delta: 1, notes };
        }
    }
    if (quarantine && loss > 0) {
        loss = Math.max(1, loss - 2);
        notes.push('Secretive by Nature: 2 less, at least 1');
    }
    return { delta: -loss, notes };
}

/** A change of the star system: 2d10 towards 50, never past it (Core Rulebook p. 276) */
export function starSystemChange(value, roll2d10) {
    const v = clampSubtlety(value);
    const r = Math.max(0, Math.trunc(Number(roll2d10)) || 0);
    if (v === SUBTLETY_START) return { to: v, moved: 0 };
    const to = v > SUBTLETY_START ? Math.max(SUBTLETY_START, v - r) : Math.min(SUBTLETY_START, v + r);
    return { to, moved: to - v };
}

/** Cover-Up: each voluntarily spent point of Influence gives 1d5; at Subtlety 100 nothing is spent */
export function coverUpStatus({ talents = [], points = 0, influence = 0, subtlety = 0 } = {}) {
    if (!hasTalent(talents, 'Cover-Up')) return { ok: false, reason: 'no Cover-Up' };
    if (clampSubtlety(subtlety) >= SUBTLETY_MAX) return { ok: false, reason: 'the warband is as unnoticed as it can be' };
    const p = Math.trunc(Number(points)) || 0;
    if (p < 1) return { ok: false, reason: 'at least 1 point of Influence' };
    if (p > (Number(influence) || 0)) return { ok: false, reason: 'not enough Influence' };
    return { ok: true, reason: '' };
}

/** The dice of Cover-Up */
export const coverUpFormula = (points) => `${Math.max(1, Math.trunc(Number(points)) || 1)}d5`;

/** The secret Subtlety test: a percentile roll at or under the value (plus a modifier) passes */
export function subtletyTest({ value, roll, modifier = 0 }) {
    const target = Math.max(1, Math.min(100, clampSubtlety(value) + (Number(modifier) || 0)));
    return { target, passed: roll === 1 || (roll <= target && roll !== 100) };
}
