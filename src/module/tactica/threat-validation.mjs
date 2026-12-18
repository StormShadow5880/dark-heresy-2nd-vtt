/**
 * Threat level of an NPC: shown on the sheet, never typed in by hand. A value counts as validated when the Tactica Imperialis wrote it:
 * it stores the value and a stamp (flag threatValidation = { tv, by, at }) on the actor. A value without a matching stamp is shown as
 * "not validated". Every other change of system.threatLevel is stripped by the preUpdateActor hook (see stripManualThreat).
 * Pure helpers, no Foundry; the Foundry parts are validateThreat() and the hook.
 */
export const VALIDATION_FLAG = 'threatValidation';
export const VALIDATION_OPTION = 'dhThreatValidated';

export const VALIDATION_ORIGINS = Object.freeze(['rulebook', 'estimate', 'manual']);

/** The validated value of an NPC: { tv, origin } when the stamp matches system.threatLevel, otherwise null */
export function validatedOf(system, stamp) {
    const value = Number(system?.threatLevel) > 0 ? Number(system.threatLevel) : null;
    if (value === null || !stamp || Number(stamp.tv) !== value) return null;
    return { tv: value, origin: VALIDATION_ORIGINS.includes(stamp.origin) ? stamp.origin : 'manual' };
}

/**
 * What backs a value that is about to be validated: the checked reference list (rulebook), the estimate of the tool, or nothing
 * (manual: the GM has to confirm). current = resolved TV of the actor, est = estimate result.
 */
export function originOfValidation({ current, est, points, final }) {
    if (current?.origin === 'rulebook' && Number(current.tv) === Number(final)) return 'rulebook';
    if (est?.ok && Number(est.tv) === Number(final)) return 'estimate';
    if (points?.ok && Number(points.tv) === Number(final)) return 'estimate';
    return 'manual';
}

/** Sheet view: { value (number|null), state: 'validated'|'unvalidated'|'none', origin } */
export function threatView(system, stamp) {
    const value = Number(system?.threatLevel) > 0 ? Number(system.threatLevel) : null;
    if (value === null) return { value: null, state: 'none', origin: null };
    const v = validatedOf(system, stamp);
    return { value, state: v ? 'validated' : 'unvalidated', origin: v?.origin ?? null };
}

/** A value the tool may write: a whole number of at least 1 */
export const validThreatValue = (v) => Number.isInteger(Number(v)) && Number(v) >= 1;

/** preUpdateActor: removes a manual change of system.threatLevel from `changes`; true when something was removed */
export function stripManualThreat(changes, options, getProperty, deleteProperty) {
    if (options?.[VALIDATION_OPTION]) return false;
    if (getProperty(changes, 'system.threatLevel') === undefined) return false;
    deleteProperty(changes, 'system.threatLevel');
    return true;
}
