/**
 * Conditions with source and way of ending (pure). Rules as handed over by the project (GRW p. 243 for Burning, Stunned, Bleeding,
 * Unconscious; p. 149 Shocking, p. 224 Stun):
 *  - Burning: no fixed duration; ends when the fire is put out (lie down + Agility test -20 as a full action). Every turn: Willpower test,
 *    1d10 Energy damage that ignores armour (not Toughness Bonus) and 1 Fatigue.
 *  - Bleeding: no fixed duration; 1 Fatigue at the start of the own turn; once per round a Medicae test (-10) as a free action ends it.
 *    Several Bleedings do not add up.
 *  - Stunned: no actions and no reactions; the duration comes from the effect that causes it. No general default duration.
 *  - Unconscious: duration of the causing effect, otherwise 10 minutes.
 * Every condition is an Active Effect with a flag { id, source, end }. The id is stable (not the translated name).
 * No general expiry after one round is invented: a condition ends the way its `end` says.
 */

export const CONDITION_IDS = ['burning', 'bleeding', 'stunned', 'unconscious', 'prone'];
/** The id of the Foundry core status that shows the icon on the token */
export const STATUS_OF = { burning: 'burning', bleeding: 'bleeding', stunned: 'stun', unconscious: 'unconscious', prone: 'prone' };
export const END_TYPES = ['fixed', 'test', 'manual'];
export const UNCONSCIOUS_DEFAULT_MINUTES = 10;
export const SOURCE_KINDS = ['weapon', 'power', 'critical', 'stun-attack', 'fatigue', 'manual', 'other'];

const BY_STATUS = { burning: 'burning', bleeding: 'bleeding', stun: 'stunned', stunned: 'stunned', unconscious: 'unconscious', prone: 'prone' };
/** Effects that were typed by hand before the ids existed: only these English names are known (a migration stamps the id) */
const LEGACY_NAMES = { burning: 'burning', 'on fire': 'burning', bleeding: 'bleeding', 'blood loss': 'bleeding', stunned: 'stunned', unconscious: 'unconscious', prone: 'prone' };

/** The stable condition id of an effect: its flag first, then a core status, last the old hand-typed English name */
export function conditionIdOf({ flag, statuses, name } = {}) {
    if (CONDITION_IDS.includes(flag?.id)) return flag.id;
    for (const s of statuses ?? []) if (BY_STATUS[s]) return BY_STATUS[s];
    return LEGACY_NAMES[String(name ?? '').trim().toLowerCase()] ?? null;
}

const whole = (v) => (Number.isInteger(Number(v)) && String(v).trim() !== '' ? Number(v) : null);

/**
 * The data of a new condition. `end` may carry: { type: 'fixed', unit: 'turns'|'minutes', amount } or { type: 'manual' } (nothing = the default
 * of the condition). A Stunned condition needs its duration from the cause: without one it is "manual" and flagged as open (the GM sets it).
 * @param now { worldTime }
 * @returns { ok, flag?, error? }
 */
export function newCondition({ id, source = {}, end = null, now = {} }) {
    if (!CONDITION_IDS.includes(id)) return { ok: false, error: 'unknown' };
    const src = { kind: SOURCE_KINDS.includes(source.kind) ? source.kind : 'other', label: String(source.label ?? '').trim(), ref: source.ref ?? null };
    let finish;
    if (id === 'burning') finish = { type: 'test', test: 'extinguish' };
    else if (id === 'bleeding') finish = { type: 'test', test: 'treat' };
    else if (id === 'prone') finish = { type: 'manual' };
    else if (end?.type === 'manual') finish = { type: 'manual' };
    else if (end?.type === 'fixed') {
        const amount = whole(end.amount);
        if (amount === null || amount < 1) return { ok: false, error: 'duration' };
        if (end.unit === 'minutes') finish = { type: 'fixed', unit: 'minutes', amount, endsAt: Number.isFinite(now.worldTime) ? now.worldTime + amount * 60 : null };
        else finish = { type: 'fixed', unit: 'turns', amount, remaining: amount };
    } else if (id === 'unconscious') {
        finish = { type: 'fixed', unit: 'minutes', amount: UNCONSCIOUS_DEFAULT_MINUTES, defaulted: true, endsAt: Number.isFinite(now.worldTime) ? now.worldTime + UNCONSCIOUS_DEFAULT_MINUTES * 60 : null };
    } else finish = { type: 'manual', open: true };
    return { ok: true, flag: { id, source: src, end: finish } };
}

/** Start of the own turn of a condition with a fixed number of turns: the turn is lost, the count goes down; at 0 the condition is over */
export function tickTurn(flag) {
    const end = flag?.end;
    if (end?.type !== 'fixed' || end.unit !== 'turns') return { applies: false, lost: false, ended: false, flag };
    const left = Number(end.remaining);
    if (!(left > 0)) return { applies: true, lost: false, ended: true, flag };
    return { applies: true, lost: true, ended: left - 1 === 0, flag: { ...flag, end: { ...end, remaining: left - 1 } } };
}

/** A condition that runs on the world clock is over */
export const expiredByTime = (flag, worldTime) => flag?.end?.type === 'fixed' && flag.end.unit === 'minutes' && Number.isFinite(flag.end.endsAt) && Number(worldTime) >= flag.end.endsAt;

/** Does a condition of this id lose the turn / forbid actions (Stunned, Unconscious) */
export const forbidsActions = (id) => id === 'stunned' || id === 'unconscious';

/**
 * What happens at the start of the own turn of one character (pure). Several effects of the same kind are one duty:
 * Bleeding and Burning once, whatever the number of effects; every Stunned count goes down once.
 * @param conditions [{ effectId, id, flag }]
 */
export function turnDuties(conditions) {
    const list = conditions ?? [];
    return {
        bleed: list.some((c) => c.id === 'bleeding'),
        burn: list.some((c) => c.id === 'burning'),
        stunned: list.filter((c) => c.id === 'stunned' && c.flag?.end?.type === 'fixed' && c.flag.end.unit === 'turns'),
    };
}

/* ------------------------------ claims (once per round) ------------------------------ */

const claimKey = (kind, round, subject) => `${kind}|${round}|${subject}`;

/** Was this duty already done in this round (claims: { key: true }) */
export const isClaimed = (claims, kind, round, subject) => !!claims?.[claimKey(kind, round, subject)];

/** The claim is set; old rounds are dropped. Returns { ok: false } when it was taken already. */
export function claim(claims, kind, round, subject) {
    const key = claimKey(kind, round, subject);
    if (claims?.[key]) return { ok: false, claims };
    const kept = Object.fromEntries(Object.entries(claims ?? {}).filter(([k]) => Number(k.split('|')[1]) >= round - 1));
    return { ok: true, claims: { ...kept, [key]: true } };
}

/* ------------------------------ view ------------------------------ */

/** The view of a condition for the sheet: texts as translation keys with data */
export function conditionView({ effectId, id, flag }, { round = null, worldTime = null } = {}) {
    const end = flag?.end ?? { type: 'manual' };
    let endKey = 'DH2.Conditions.End.Manual';
    let endData = {};
    if (end.type === 'test') endKey = end.test === 'treat' ? 'DH2.Conditions.End.Treat' : 'DH2.Conditions.End.Extinguish';
    else if (end.type === 'fixed' && end.unit === 'turns') {
        endKey = 'DH2.Conditions.End.Turns';
        endData = { left: end.remaining ?? 0, amount: end.amount };
    } else if (end.type === 'fixed') {
        const left = Number.isFinite(end.endsAt) && Number.isFinite(worldTime) ? Math.max(0, Math.ceil((end.endsAt - worldTime) / 60)) : null;
        endKey = left === null ? 'DH2.Conditions.End.Minutes' : 'DH2.Conditions.End.MinutesLeft';
        endData = { amount: end.amount, left };
    } else if (end.open) endKey = 'DH2.Conditions.End.Open';
    return {
        effectId, id, source: flag?.source ?? { kind: 'other', label: '' }, end, endKey, endData,
        canTreat: id === 'bleeding', canExtinguish: id === 'burning', round,
    };
}
