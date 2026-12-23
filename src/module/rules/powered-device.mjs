/**
 * Powered equipment with an operating time (Imperium Maledictum, pp. 144, 148, 150): glow-globe / stablight, rebreather, signal jammer, stummer (pure).
 * The time is the world time of the imperial clock (seconds), never a real-time timer: the remaining time is DERIVED from the state
 * `{ on, since, used, idleSince, tanks }` and the current world time, so a pause, a time jump, a reload or a second client always show the same
 * value and nothing has to be booked every second. Only a switch (on / off / charge / tank) writes a new state.
 * The state belongs to the single item instance (flag on the item), so two lamps or two NPC tokens never share it.
 * Not modelled: the effect itself (the system has no lighting, gas or sound model); a duration that the source does not name (the charging time at the mains) is a button.
 */
export const DEVICE_FLAG = 'device';
const H = 3600;

/** key = item name (lower case). capacity in seconds; idleCharge: seconds of non-use after which it is full again; tanks: reserve tanks + Solar of a tank */
export const DEVICES = Object.freeze({
    'glow-globe/stab light': { kind: 'light', label: 'Light', capacity: 5 * H, idleCharge: 2 * H },
    'glow-globe': { kind: 'light', label: 'Light', capacity: 5 * H, idleCharge: 2 * H },
    stablight: { kind: 'light', label: 'Light', capacity: 5 * H, idleCharge: 2 * H },
    rebreather: { kind: 'breath', label: 'Air', capacity: 1 * H, tank: { price: 20 } },
    // void suit (IM p. 145): 10 h of air; in a normal atmosphere it recharges in 3 h (= a rest), or a canister is changed in one action (30 Solar)
    'void suit': { kind: 'vacuum', label: 'Air', capacity: 10 * H, idleCharge: 3 * H, tank: { price: 30 } },
    // pict recorder (IM p. 150): about ten hours of video; the stored pictures are not modelled
    'pict recorder': { kind: 'record', label: 'Recording', capacity: 10 * H },
    // grav chute (IM p. 147): ten minutes active; ten hours at the imperial mains (a charge button). The fall damage itself is not modelled.
    'grav chute': { kind: 'chute', label: 'Chute', capacity: 10 * 60 },
    'signal jammer': { kind: 'jammer', label: 'Battery', capacity: 2 * H },
    stummer: { kind: 'silence', label: 'Battery', capacity: 20 * 60 },
});

export const deviceSpec = (name) => DEVICES[String(name ?? '').trim().toLowerCase()] ?? null;

const whole = (n) => Math.max(0, Math.trunc(Number(n)) || 0);
export const blank = () => ({ on: false, since: 0, used: 0, idleSince: null, tanks: 0 });
export const normalize = (state) => ({ ...blank(), ...(state && typeof state === 'object' ? { on: !!state.on, since: Number(state.since) || 0, used: whole(state.used), idleSince: state.idleSince ?? null, tanks: whole(state.tanks) } : {}) });

/** Seconds used up at `now` (a clock that was set back never gives time back) */
export const usedAt = (spec, state, now) => Math.min(spec.capacity, state.used + (state.on ? Math.max(0, now - state.since) : 0));
export const remainingAt = (spec, state, now) => spec.capacity - usedAt(spec, state, now);

/** The state with the pending changes of the elapsed time written in: a running device that ran dry is off and empty; an idle device that rested long enough is full */
export function settle(spec, raw, now) {
    const s = normalize(raw);
    if (s.on && remainingAt(spec, s, now) <= 0) return { ...s, on: false, used: spec.capacity, idleSince: s.since + (spec.capacity - s.used) };
    if (!s.on && spec.idleCharge && s.used > 0 && s.idleSince != null && now - s.idleSince >= spec.idleCharge) return { ...s, used: 0, idleSince: null };
    return s;
}

export const statusAt = (spec, raw, now) => {
    const s = settle(spec, raw, now);
    return s.on ? 'on' : remainingAt(spec, s, now) <= 0 ? 'empty' : 'off';
};

/** Hours and minutes text of a duration in seconds: "4 h 12 min", "35 min", "< 1 min", "0" */
export function durationText(seconds) {
    const s = whole(seconds);
    if (s <= 0) return '0';
    if (s < 60) return '< 1 min';
    const h = Math.floor(s / H);
    const m = Math.floor((s % H) / 60);
    return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

/** Switch on: refused when empty. */
export function switchOn(spec, raw, now) {
    const s = settle(spec, raw, now);
    if (s.on) return { ok: false, reason: 'already', state: s };
    if (remainingAt(spec, s, now) <= 0) return { ok: false, reason: 'empty', state: s };
    return { ok: true, state: { ...s, on: true, since: now, idleSince: null } };
}

/** Switch off: the used time is kept. */
export function switchOff(spec, raw, now) {
    const s = settle(spec, raw, now);
    if (!s.on) return { ok: false, reason: 'already', state: s };
    return { ok: true, state: { ...s, on: false, used: usedAt(spec, s, now), idleSince: now } };
}

/** Charge at the mains / a fresh battery: full at once (the source gives no duration for the mains, so the player confirms it) */
export const charge = (spec, raw, now) => ({ ok: true, state: { ...settle(spec, raw, now), used: 0, idleSince: null } });

/** Change the tank: needs a reserve tank, uses it, the air is full again; a device that was on keeps running. */
export function swapTank(spec, raw, now) {
    if (!spec.tank) return { ok: false, reason: 'notank', state: normalize(raw) };
    const s = settle(spec, raw, now);
    if (s.tanks < 1) return { ok: false, reason: 'reserve', state: s };
    return { ok: true, state: { ...s, tanks: s.tanks - 1, used: 0, since: s.on ? now : s.since, idleSince: s.on ? null : s.idleSince } };
}

export const addTank = (spec, raw, now) => (spec.tank ? { ok: true, state: { ...settle(spec, raw, now), tanks: whole(normalize(raw).tanks) + 1 } } : { ok: false, reason: 'notank', state: normalize(raw) });

/** What the sheet shows */
export function viewAt(spec, raw, now) {
    const s = settle(spec, raw, now);
    const status = statusAt(spec, s, now);
    return { kind: spec.kind, label: spec.label, status, on: status === 'on', empty: status === 'empty', remainingSeconds: remainingAt(spec, s, now), remainingText: durationText(remainingAt(spec, s, now)), hasTank: !!spec.tank, tanks: s.tanks, tankPrice: spec.tank?.price ?? 0, canCharge: !spec.tank };
}
