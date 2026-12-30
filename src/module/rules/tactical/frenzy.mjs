/**
 * Frenzy (Core Rulebook p. 127, as in the v3 matrix), pure.
 * Preparation: one Full Action (a round); the frenzy is active from the FOLLOWING round. While active: Weapon Skill, Strength, Toughness and Willpower +10,
 * Ballistic Skill, Intelligence and Fellowship −20 (never below 1); every further round of the frenzy adds +10 to the four raised values (cumulative).
 * No fleeing, no psychic powers, Parry only with Battle Rage; Fear, Pinning, Stunning and the effects of Fatigue are ignored (shown as rule lines, not automated).
 * It ends with a Willpower test when the fight is over or there is no valid enemy; a failed test means it goes on. After it ends it cannot be used again for an hour of game time.
 */
export const RAISED = Object.freeze(['weaponSkill', 'strength', 'toughness', 'willpower']);
export const LOWERED = Object.freeze(['ballisticSkill', 'intelligence', 'fellowship']);
export const LOCK_SECONDS = 3600;

/** The modifier of every characteristic. `totals`: the totals WITHOUT frenzy; `rounds`: how many rounds the frenzy has been active (1 = first). */
export function frenzyModifiers({ totals, rounds = 1 }) {
    const n = Math.max(1, Math.floor(Number(rounds) || 1));
    const out = {};
    for (const k of RAISED) out[k] = 10 * n;
    for (const k of LOWERED) {
        const total = Number(totals?.[k]);
        out[k] = Number.isFinite(total) ? Math.max(-20, 1 - total) : -20;
        if (out[k] > 0) out[k] = 0; // a value that is already 1 or less is not raised by a "penalty"
    }
    return out;
}

/** The state machine. state: null | { phase: 'preparing', round } | { phase: 'active', since, last, n } */
export function prepare(state, round) {
    return state ? state : { phase: 'preparing', round };
}
export function atTurnStart(state, round) {
    if (!state) return { state, changed: false, event: null };
    if (state.phase === 'preparing') return round > state.round ? { state: { phase: 'active', since: round, last: round, n: 1 }, changed: true, event: 'started' } : { state, changed: false, event: null };
    if (state.phase === 'active' && round > state.last) return { state: { ...state, last: round, n: state.n + 1 }, changed: true, event: 'grew' };
    return { state, changed: false, event: null };
}
/** Can a new frenzy be prepared? `lockedUntil` is a world time in seconds (or null) */
export function mayPrepare({ state, lockedUntil = null, worldTime = null }) {
    if (state) return { ok: false, reason: state.phase === 'preparing' ? 'The frenzy is already being prepared.' : 'The frenzy is already active.' };
    if (Number.isFinite(lockedUntil) && Number.isFinite(worldTime) && worldTime < lockedUntil) return { ok: false, reason: `A frenzy ended less than an hour ago (game time): ${Math.ceil((lockedUntil - worldTime) / 60)} minutes remain.` };
    return { ok: true, reason: '' };
}
export const lockAfterEnd = (worldTime) => (Number.isFinite(worldTime) ? worldTime + LOCK_SECONDS : null);
