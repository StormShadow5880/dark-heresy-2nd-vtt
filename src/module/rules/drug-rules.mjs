/**
 * Drug rules (pure, DH2 Core Rulebook p. 172-176, "Excessive Drug Use and Addiction"). Times are Foundry world time in seconds; rounds are 6 seconds.
 * The state of a character (one flag, arrays only so that an update replaces them whole):
 *   { log: [{ id, t }], locks: [{ id, until }], addictions: [{ id, since, lastDose, lastAttempt, fatigueFor }] }
 */
import { DRUGS, MOD_KEYS } from './drug-data.mjs';

export const HOUR = 3600;
export const DAY = 24 * HOUR;
export const WEEK = 7 * DAY;
export const ROUND_SECONDS = 6;
export const WITHDRAWAL_FATIGUE_AFTER = 12 * HOUR;
export const MOD_CAP = 60;

const norm = (s) => String(s ?? '').toLowerCase().replace(/\(mrg\)/g, '').replace(/[^a-z0-9]/g, '');
const clamp = (n) => Math.max(-MOD_CAP, Math.min(MOD_CAP, n));

/** The drugId of an item: the flag wins, else the name (Core and MRG names map to one id) */
export function drugIdOf({ name, flagId = null } = {}) {
    if (flagId && DRUGS[flagId]) return flagId;
    const n = norm(name);
    for (const [id, drug] of Object.entries(DRUGS)) if (drug.names.some((x) => norm(x) === n)) return id;
    return null;
}

export const isInhaler = (item) => item?.type === 'tool' && /inhaler|injector/i.test(String(item.name ?? ''));

/** dice text: '1d10', '2d10' or a plain number */
export function parseDice(text) {
    const m = /^(\d+)(?:d(\d+))?$/.exec(String(text ?? '').trim());
    if (!m) return null;
    return m[2] ? { count: Number(m[1]), sides: Number(m[2]) } : { count: 0, sides: 0, flat: Number(m[1]) };
}

/** The action of a use. Outside a combat nothing is booked (the caller passes inCombat). */
export function administration({ id, type = 'drug', loadedIn = '', inCombat = true }) {
    if (type !== 'drug') return { ok: true, cost: null, key: 'none' };
    const route = DRUGS[id]?.route;
    if (loadedIn) return { ok: true, cost: inCombat ? 1 : null, key: 'half' };
    if (route === 'inject') return { ok: false, cost: null, key: 'needsInjector' };
    return { ok: true, cost: inCombat ? 2 : null, key: 'full' };
}

/* ------------------------------ the dose log ------------------------------ */

export const emptyState = () => ({ log: [], locks: [], addictions: [] });

/** Old entries go: doses older than seven days, locks that are over. Addictions stay. */
export function prune(state, now) {
    const s = { ...emptyState(), ...(state ?? {}) };
    return {
        log: (s.log ?? []).filter((d) => Number.isFinite(d?.t) && d.t > now - WEEK),
        locks: (s.locks ?? []).filter((l) => Number.isFinite(l?.until) && l.until > now),
        addictions: s.addictions ?? [],
    };
}

export const dosesWithin = (state, id, now, window) => (state?.log ?? []).filter((d) => d.id === id && d.t > now - window && d.t <= now).length;
export const addDose = (state, id, now) => ({ ...state, log: [...(state.log ?? []), { id, t: now }] });
export const lockOf = (state, id, now) => (state?.locks ?? []).find((l) => l.id === id && l.until > now)?.until ?? null;
export const addLock = (state, id, until) => ({ ...state, locks: [...(state.locks ?? []).filter((l) => l.id !== id), { id, until }] });

/* ------------------------------ excessive use ------------------------------ */

/**
 * What the next dose of a drug needs. 1st dose in 24 hours: automatic. From the 2nd: Toughness test with +10 and a cumulative −10 for every further dose
 * (Recaf: −20). After a failure the drug does nothing for 24 hours (a lock).
 */
export function excessCheck({ id, state, now }) {
    const drug = DRUGS[id];
    if (!drug || drug.rp) return { kind: 'auto' };
    const until = lockOf(state, id, now);
    if (until !== null) return { kind: 'locked', until };
    const n = dosesWithin(state, id, now, DAY) + 1;
    if (n === 1) return { kind: 'auto', n };
    const raw = 10 - (drug.recaf ? 20 : 10) * (n - 1);
    return { kind: 'test', n, raw, modifier: clamp(raw) };
}

/** Willpower +20, −5 for every dose of this drug in the last seven days (this one included) */
export function addictionCheck({ id, state, now }) {
    const doses = dosesWithin(state, id, now, WEEK);
    const raw = 20 - 5 * doses;
    return { doses, raw, modifier: clamp(raw) };
}

/* ------------------------------ addiction and withdrawal ------------------------------ */

export const addictionOf = (state, id) => (state?.addictions ?? []).find((a) => a.id === id) ?? null;
export const addAddiction = (state, id, now, lastDose = now) => ({ ...state, addictions: [...(state.addictions ?? []).filter((a) => a.id !== id), { id, since: now, lastDose, lastAttempt: null, fatigueFor: null }] });
export const patchAddiction = (state, id, patch) => ({ ...state, addictions: (state.addictions ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)) });
export const dropAddiction = (state, id) => ({ ...state, addictions: (state.addictions ?? []).filter((a) => a.id !== id) });

/** One try a day: Willpower −30 and Toughness −30, both must succeed. One Fatigue when no effective dose came within twelve hours (once per last dose). */
export function withdrawal(add, now) {
    if (!add) return { canAttempt: false, nextAt: null, fatigueDue: false };
    const canAttempt = !Number.isFinite(add.lastAttempt) || now >= add.lastAttempt + DAY;
    return {
        canAttempt,
        nextAt: canAttempt ? null : add.lastAttempt + DAY,
        fatigueDue: Number.isFinite(add.lastDose) && now >= add.lastDose + WITHDRAWAL_FATIGUE_AFTER && add.fatigueFor !== add.lastDose,
    };
}
export const WITHDRAWAL_MODIFIER = -30;

/* ------------------------------ durations ------------------------------ */

/** The end of an effect: in rounds of a running combat (with a clock fallback) or on the world clock */
export function makeEnd({ amount, unit, now, round = null, combatId = null }) {
    const n = Math.max(0, Math.round(Number(amount) || 0));
    if (unit === 'rounds') {
        const at = now + n * ROUND_SECONDS;
        return combatId && Number.isFinite(round) ? { kind: 'rounds', combatId, until: round + n, at } : { kind: 'time', at };
    }
    return { kind: 'time', at: now + n * (unit === 'hours' ? HOUR : 60) };
}
const byRounds = (end, c) => end?.kind === 'rounds' && c?.combatRunning && c.combatId === end.combatId && Number.isFinite(c.round);
export const isOver = (end, c) => !!end && (byRounds(end, c) ? c.round >= end.until : c.now >= end.at);
export function remaining(end, c) {
    if (!end) return null;
    if (byRounds(end, c)) return { unit: 'rounds', value: Math.max(0, end.until - c.round) };
    return { unit: 'seconds', value: Math.max(0, end.at - c.now) };
}
/** The combat is over: the rounds that were left become clock time */
export const rebase = (end, { now, round }) => (end?.kind === 'rounds' ? { kind: 'time', at: now + Math.max(0, end.until - (Number.isFinite(round) ? round : end.until)) * ROUND_SECONDS } : end);

export function formatSeconds(s) {
    const n = Math.max(0, Math.round(s));
    const h = Math.floor(n / 3600);
    const m = Math.floor((n % 3600) / 60);
    return h ? `${h} h ${m} min` : `${m} min`;
}

/* ------------------------------ effects on the character ------------------------------ */

/** The changes of all running drug effects (flags only; a processed effect is over). */
export function aggregateMods(flags) {
    const out = { bonus: {}, testPenalty: {}, ignoreFatigue: false, stunImmune: false, ignoreDamageEffects: false, psyRating: 0, frenzy: false, inversion: false, notes: [] };
    for (const f of flags ?? []) {
        if (!f || f.processed) continue;
        const m = f.mods ?? {};
        for (const key of ['bonus', 'testPenalty']) for (const [c, v] of Object.entries(m[key] ?? {})) out[key][c] = (out[key][c] ?? 0) + (Number(v) || 0);
        for (const key of ['ignoreFatigue', 'stunImmune', 'ignoreDamageEffects', 'frenzy']) if (m[key]) out[key] = true;
        if (m.inversion && !f.inversionUsed) out.inversion = true;
        out.psyRating += Number(m.psyRating) || 0;
    }
    return out;
}
export { MOD_KEYS };

/** Toughness test of the excess and addiction: the target */
export const targetOf = (characteristicTotal, modifier) => Math.max(0, Math.floor(Number(characteristicTotal) || 0) + modifier);

export const stunRounds = (die, toughnessBonus) => Math.max(0, (Number(die) || 0) - (Number(toughnessBonus) || 0));

/** Desoleum Fungus: the tens and the ones digit swap (73 -> 37, 91 -> 19, 05 -> 50, 100 stays) */
export function invertD100(n) {
    const v = Math.round(Number(n));
    if (!(v >= 1 && v <= 100)) return null;
    if (v === 100) return 100;
    const s = String(v).padStart(2, '0');
    const out = Number(s[1] + s[0]);
    return out === 0 ? 100 : out;
}
