/**
 * Corruption and Insanity gains (pure): ONE place where a gain is worked out, so that the talents that change it act on it:
 *   1. the result of the resistance test (if there was one): none / halved (rounded up) / a fixed value
 *   2. Aegis of Contempt: Corruption -1 (minimum 0), for the character and for allies within 10 m (does not stack)
 *   3. Harden Soul (the player chose it): half of the Corruption (rounded up) becomes the same amount of Insanity
 *   4. Indomitable Conviction: Insanity -1 (minimum 0), for the character and for allies within 10 m (does not stack)
 * Every gain is a log entry of the character that can be taken back.
 */
import { hasTalent } from './talent-query.mjs';

export const REACH = 10;
export const LOG_LIMIT = 200;
export const OPS_LIMIT = 300;

const whole = (v) => Math.max(0, Math.trunc(Number(v)) || 0);

export function resolveGain({ corruption = 0, insanity = 0, success = null, onSuccess = 'none', successValue = 0, aegis = false, conviction = false, hardenSoul = false } = {}) {
    let c = whole(corruption);
    let i = whole(insanity);
    const notes = [];
    if (success === true) {
        if (onSuccess === 'none') {
            c = 0;
            i = 0;
            notes.push('resisted: nothing');
        } else if (onSuccess === 'half') {
            c = Math.ceil(c / 2);
            i = Math.ceil(i / 2);
            notes.push('resisted: halved (rounded up)');
        } else {
            const v = whole(successValue);
            c = c > 0 ? v : 0;
            i = i > 0 ? v : 0;
            notes.push(`resisted: ${v}`);
        }
    }
    if (aegis && c > 0) {
        c -= 1;
        notes.push('Aegis of Contempt: -1 Corruption');
    }
    if (hardenSoul && c > 0) {
        const moved = Math.ceil(c / 2);
        c -= moved;
        i += moved;
        notes.push(`Harden Soul: ${moved} Corruption became Insanity`);
    }
    if (conviction && i > 0) {
        i -= 1;
        notes.push('Indomitable Conviction: -1 Insanity');
    }
    return { corruption: c, insanity: i, notes };
}

/** The bonus of the resistance test (Willpower): Flagellant +10 against Corruption */
export function resistBonus({ flagellant = false, corruption = 0 } = {}) {
    return flagellant && whole(corruption) > 0 ? 10 : 0;
}

/** Which talents of the group act on this character (own talents and talents of allies within the reach) */
export function reducersFor({ own = [], near = [] } = {}) {
    return { aegis: hasTalent(own, 'Aegis of Contempt') || near.some((t) => hasTalent(t, 'Aegis of Contempt')), conviction: hasTalent(own, 'Indomitable Conviction') || near.some((t) => hasTalent(t, 'Indomitable Conviction')) };
}

export const emptyLog = () => ({ entries: [], ops: [] });

/** Books a gain (or a correction, signed) as a log entry; `opId` makes it safe against a repeat */
export function book(log, { corruption = 0, insanity = 0, current = { corruption: 0, insanity: 0 }, cause = '', notes = [], by = '', opId = null, now = 0, id = null }) {
    if (opId && log.ops.includes(opId)) return { log, entry: null, duplicate: true };
    const after = { corruption: Math.max(0, whole(current.corruption) + Math.trunc(corruption)), insanity: Math.max(0, whole(current.insanity) + Math.trunc(insanity)) };
    const entry = { id: id ?? `${now}-${log.entries.length}`, at: now, cause, corruption: after.corruption - whole(current.corruption), insanity: after.insanity - whole(current.insanity), before: { corruption: whole(current.corruption), insanity: whole(current.insanity) }, after, notes, by, undone: false };
    return { log: { entries: [entry, ...log.entries].slice(0, LOG_LIMIT), ops: opId ? [...log.ops, opId].slice(-OPS_LIMIT) : log.ops }, entry, duplicate: false, after };
}

/** Takes an entry back relative to the values as they are now; once only */
export function takeBack(log, entryId, current) {
    const e = log.entries.find((x) => x.id === entryId);
    if (!e || e.undone || e.reverted) return { log, entry: null };
    const after = { corruption: Math.max(0, whole(current.corruption) - e.corruption), insanity: Math.max(0, whole(current.insanity) - e.insanity) };
    return { log: { ...log, entries: log.entries.map((x) => (x.id === entryId ? { ...x, undone: true } : x)) }, entry: e, after };
}

/** One line of the log for the sheet */
export function logLine(e) {
    const part = (n, w) => (n ? `${n > 0 ? '+' : ''}${n} ${w}` : '');
    return [part(e.corruption, 'Corruption'), part(e.insanity, 'Insanity')].filter(Boolean).join(', ') || 'no change';
}
