/**
 * Emperor's Tarot (Imperium Maledictum p. 147) (pure). One hour, once per session per READER. Discipline -10 (Willpower test), no Fate Point to change the roll.
 * +2 degrees or better: the target regenerates 1 Fate Point; -2 degrees or worse: loses 1; a fumble burns 1 Fate Point PERMANENTLY instead (no second penalty).
 * Fate has a current value and a permanent maximum; with a fully burnt maximum (0) the cards do nothing. A current value of 0 with a maximum is another case:
 * it can still regenerate. The permanent change is confirmed and logged by the GM.
 * ASSUMPTION (marked): a fumble is an unmodified roll of 100 (the one automatic failure of the system); the source gives no number.
 */
export const TEST_MODIFIER = -10;
export const FUMBLE_ROLL = 100;

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);

/** A session key: the GM can start a new one; without it the date is the session */
export const sessionKey = (explicit, date = new Date()) => String(explicit || date.toISOString().slice(0, 10));

/** May this reader use the cards now? `used`: the key stored on the reader */
export function canRead({ used = null, session, targetMax = 1 } = {}) {
    if (whole(targetMax) < 1) return { ok: false, reason: 'The Emperor\'s favour of the target is burnt out: the cards do nothing.' };
    if (used && used === session) return { ok: false, reason: 'This reader has already used the cards in this session.' };
    return { ok: true, reason: '' };
}

/** The result of the test -> what happens to the fate of the target. Fumble first. */
export function evaluate({ success, dos = 0, dof = 0, roll = 0 } = {}) {
    if (Number(roll) >= FUMBLE_ROLL && !success) return { kind: 'burn', amount: 1 };
    if (success && dos >= 2) return { kind: 'gain', amount: 1 };
    if (!success && dof >= 2) return { kind: 'loss', amount: 1 };
    return { kind: 'none', amount: 0 };
}

/** New fate values; `burn` lowers the maximum and keeps the current value inside it. Returns the old and the new values for the log. */
export function applyOutcome(fate, outcome) {
    const value = whole(fate?.value);
    const max = whole(fate?.max);
    if (outcome.kind === 'gain') return { value: Math.min(max, value + outcome.amount), max, changed: Math.min(max, value + outcome.amount) !== value };
    if (outcome.kind === 'loss') return { value: Math.max(0, value - outcome.amount), max, changed: value > 0 };
    if (outcome.kind === 'burn') { const m = Math.max(0, max - outcome.amount); return { value: Math.min(value, m), max: m, changed: m !== max }; }
    return { value, max, changed: false };
}

export const needsGmConfirm = (outcome) => outcome.kind === 'burn';
