/**
 * Equipment with a few uses and an effect that stays on an object (Imperium Maledictum pp. 145, 150) (pure).
 * Chirurgeon's Kit: 5 uses, a test costs a use whatever the result, refill for half the set price (250 Solar). Abort before the roll costs nothing.
 * Sacred Unguents: 5 uses; a success anoints ONE object: the next FAILED test with it may be repeated once; the effect ends after the repeat or after one day.
 * The state sits on the single item instance (flag); the effect sits on the anointed object. Time is the world time of the clock.
 */
export const USES_FLAG = 'uses';
export const ANOINT_FLAG = 'unguent';
export const DAY = 24 * 3600;

export const USE_ITEMS = Object.freeze({
    'chirurgeon’s kit': { uses: 5, refill: 250, skill: 'medicae', label: 'Medicae' },
    "chirurgeon's kit": { uses: 5, refill: 250, skill: 'medicae', label: 'Medicae' },
    'sacred unguents': { uses: 5, refill: 0, skill: 'techUse', label: 'Tech (Engineering)' },
});
export const useSpec = (name) => USE_ITEMS[String(name ?? '').trim().toLowerCase()] ?? null;

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);
/** Uses left; an item that was never used has all of them */
export const usesLeft = (spec, state) => (state && state.left !== undefined ? Math.min(spec.uses, whole(state.left)) : spec.uses);

/** One use is spent by a test that was rolled (success or failure) */
export function spendUse(spec, state) {
    const left = usesLeft(spec, state);
    if (left < 1) return { ok: false, reason: 'No uses left.', state: { left } };
    return { ok: true, state: { left: left - 1 } };
}

export function refill(spec, state) {
    if (!spec.refill) return { ok: false, reason: 'This cannot be refilled.', state: { left: usesLeft(spec, state) } };
    if (usesLeft(spec, state) >= spec.uses) return { ok: false, reason: 'It is full.', state: { left: spec.uses } };
    return { ok: true, price: spec.refill, state: { left: spec.uses } };
}

/** The effect of a successful anointing; null when the test failed */
export const anoint = ({ success, now = 0, by = '' }) => (success ? { until: now + DAY, by, at: now } : null);
export const anointActive = (effect, now) => !!effect && Number(effect.until) > now;
/** The repeat is used up once: the effect is gone afterwards (null) */
export function useRepeat(effect, now) {
    if (!anointActive(effect, now)) return { ok: false, reason: 'The anointing has ended.', effect: null };
    return { ok: true, effect: null };
}
