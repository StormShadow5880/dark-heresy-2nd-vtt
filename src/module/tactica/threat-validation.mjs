/**
 * Threat level of an NPC: shown on the sheet, never typed in by hand. A value counts as validated when the Tactica Imperialis wrote it:
 * it stores the value and a stamp (flag threatValidation = { tv, by, at }) on the actor. A value without a matching stamp is shown as
 * "not validated". Every other change of system.threatLevel is stripped by the preUpdateActor hook (see stripManualThreat).
 * Pure helpers, no Foundry; the Foundry parts are validateThreat() and the hook.
 */
export const VALIDATION_FLAG = 'threatValidation';
export const VALIDATION_OPTION = 'dhThreatValidated';

/** Sheet view: { value (number|null), state: 'validated'|'unvalidated'|'none' } */
export function threatView(system, stamp) {
    const value = Number(system?.threatLevel) > 0 ? Number(system.threatLevel) : null;
    if (value === null) return { value: null, state: 'none' };
    return { value, state: stamp && Number(stamp.tv) === value ? 'validated' : 'unvalidated' };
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
