/**
 * Mind Lock (trait, pure): faced with a situation outside its programming and with no recognised master to give orders, the creature must pass a
 * Routine (+20) Intelligence test or be Stunned for 1 round. The trigger is the GM's judgement; the system only rolls the test and applies the result.
 */
export const MODIFIER = 20;
export const isMindLock = (name) => /^mind lock$/i.test(String(name ?? '').trim());

/** Target number and result of one test; `success` is the result of the roll */
export const mindLockTarget = (intelligence) => Math.max(1, (Number(intelligence) || 0) + MODIFIER);
export const mindLockOutcome = ({ success = false } = {}) => ({ stunned: !success, rounds: success ? 0 : 1 });
