/**
 * Climbing Harness and Grapnel Launcher (Imperium Maledictum pp. 146, 148) (pure).
 * Harness: one action to rig, a 50 m line for one medium creature or object, brakes a fall that is too fast (the system stores the anchor and the load).
 * Launcher: one action, Ranged (Pistols) +20, 50 m; it anchors ONLY after a successful shot; afterwards it lifts up to two medium creatures or objects at 5 m per round.
 * It includes a harness, so the harness functions belong to the same item (no second inventory entry). The lifted height is DERIVED from the world time
 * (whole rounds since the start) and never goes beyond the target height. A round is CONFIG.time.roundTime seconds (6 by default).
 */
export const ROPE_FLAG = 'rope';
export const LINE = 50;
export const LIFT_PER_ROUND = 5;
export const MAX_LOADS = 2;

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);
export const blank = () => ({ rig: null, anchor: null, lift: null });
export const normalize = (s) => ({ ...blank(), ...(s && typeof s === 'object' ? s : {}) });

export const isHarness = (name) => ['climbing harness', 'grapnel launcher'].includes(String(name ?? '').trim().toLowerCase());
export const isLauncher = (name) => String(name ?? '').trim().toLowerCase() === 'grapnel launcher';

export function rig(state, { anchor, load, now = 0 }) {
    const s = normalize(state);
    if (s.rig) return { ok: false, reason: 'The harness is already rigged.', state: s };
    if (!String(anchor ?? '').trim() || !String(load ?? '').trim()) return { ok: false, reason: 'Name the anchor and the secured load.', state: s };
    return { ok: true, state: { ...s, rig: { anchor: String(anchor).trim(), load: String(load).trim(), at: now } } };
}
export const unrig = (state) => ({ ...normalize(state), rig: null });

/** A fall into the rigged line: the first 50 m are braked; a rigged load is needed */
export function catchFall(state, metres) {
    const s = normalize(state);
    if (!s.rig) return { ok: false, reason: 'The harness is not rigged.' };
    const h = whole(metres);
    return { ok: true, braked: h <= LINE, unbrakedMetres: Math.max(0, h - LINE) };
}

/** The shot: an anchor exists only after a success, within range, and only once */
export function shoot(state, { success, height, now = 0 }) {
    const s = normalize(state);
    if (s.anchor) return { ok: false, reason: 'The grapnel is already anchored.', state: s };
    const h = whole(height);
    if (h < 1 || h > LINE) return { ok: false, reason: `The target height must be 1 to ${LINE} m.`, state: s };
    if (!success) return { ok: true, anchored: false, state: s };
    return { ok: true, anchored: true, state: { ...s, anchor: { height: h, at: now } } };
}

export function startLift(state, { loads = [], now = 0 }) {
    const s = normalize(state);
    const names = loads.map((l) => String(l).trim()).filter(Boolean);
    if (!s.anchor) return { ok: false, reason: 'The grapnel is not anchored.', state: s };
    if (s.lift) return { ok: false, reason: 'Already lifting.', state: s };
    if (!names.length || names.length > MAX_LOADS) return { ok: false, reason: `One or two loads (at most ${MAX_LOADS}).`, state: s };
    return { ok: true, state: { ...s, lift: { loads: names, start: now } } };
}

/** Height reached: 5 m for every whole round, never above the target */
export function liftedAt(state, now, roundSeconds = 6) {
    const s = normalize(state);
    if (!s.lift || !s.anchor) return 0;
    const rounds = Math.floor(Math.max(0, now - s.lift.start) / Math.max(1, roundSeconds));
    return Math.min(s.anchor.height, rounds * LIFT_PER_ROUND);
}

/** Done lifting or let go: the lift ends but the anchor stays (the line is still there) */
export const endLift = (state) => ({ ...normalize(state), lift: null });
/** Cut or pull the line: everything ends */
export const releaseAnchor = (state) => ({ ...normalize(state), anchor: null, lift: null });
