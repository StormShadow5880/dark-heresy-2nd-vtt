/**
 * Screamer (Imperium Maledictum p. 150) (pure). Set up with Tech (Security) +20: a failure sounds the alarm at once (long range); a success arms it in the
 * own or a neighbouring zone against sound, movement or pressure and stores the DEGREES of the set-up. Whoever enters rolls Stealth +0 secretly; the degrees
 * of the set-up are SUBTRACTED from the degrees of that roll (example: 3 degrees at the set-up cost 3 degrees of the intruder). The target number is never changed.
 * The intruder is detected when the stealth test fails or when its degrees minus the set-up degrees are below 0. A detected trigger sounds the alarm.
 * The system has no zone model: the zone is a text the GM understands, nothing is measured.
 */
export const SCREAMER_FLAG = 'screamer';
export const SETUP_MODIFIER = 20;
export const TRIGGERS = Object.freeze(['sound', 'movement', 'pressure']);
export const ALARM = 'Long range alarm';

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);

export const blank = () => ({ status: 'idle', zone: '', triggers: [], degrees: 0, at: 0 });
export const normalize = (s) => ({ ...blank(), ...(s && typeof s === 'object' ? { ...s, degrees: whole(s.degrees), triggers: (s.triggers ?? []).filter((t) => TRIGGERS.includes(t)) } : {}) });

/** The result of the set-up test */
export function setup({ state, success, dos = 0, zone = '', triggers = [], now = 0 }) {
    const s = normalize(state);
    if (s.status === 'armed') return { ok: false, reason: 'The screamer is already armed.', state: s };
    if (!success) return { ok: true, alarm: true, state: { ...blank(), status: 'idle' } };
    const t = triggers.filter((x) => TRIGGERS.includes(x));
    if (!t.length) return { ok: false, reason: 'Choose at least one trigger.', state: s };
    return { ok: true, alarm: false, state: { status: 'armed', zone: String(zone ?? '').trim(), triggers: t, degrees: whole(dos), at: now } };
}

/** Net degrees of the intruder: the set-up degrees come off (never the target number) */
export const netDegrees = ({ success, dos = 0 }, setupDegrees) => (success ? whole(dos) - whole(setupDegrees) : null);

/** Is the intruder detected? Only an armed screamer and a trigger that fits can notice. */
export function detect({ state, trigger, stealth }) {
    const s = normalize(state);
    if (s.status !== 'armed') return { armed: false, detected: false, net: null };
    if (!s.triggers.includes(trigger)) return { armed: true, detected: false, net: null, ignored: true };
    const net = netDegrees(stealth, s.degrees);
    return { armed: true, detected: net === null || net < 0, net };
}

/** A detected trigger sounds the alarm once: the screamer is spent until it is armed again */
export const triggered = (state, now = 0) => ({ ...normalize(state), status: 'triggered', at: now });
export const disarmed = () => blank();
