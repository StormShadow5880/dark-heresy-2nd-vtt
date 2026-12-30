/**
 * The action account and the two exclusive subtypes (Core Rulebook p. 218): in the own turn normally at most one action with the subtype Attack and one
 * with Concentration. Pure. Checking and booking are separate: `checkAction` only answers, `chargeAction` returns the booked account.
 * Standard Attack (Attack) and Aim (Concentration) are compatible; Called Shot and the tactical actions (Attack AND Concentration) block both.
 * A tactical action (Interaction Attack, Analysis, Binaric Screech) can never be combined with another Attack or Concentration action, for players without
 * an exception of the GM.
 */
import { ACCOUNT_SIZE, canAfford, cappedCost, remainingOf, shortage } from '../action-account.mjs';

export const EXCLUSIVE = Object.freeze(['Attack', 'Concentration']);

/** The exclusive subtypes of a log entry (an old entry has only the `attack` flag) */
export const subtypesOf = (entry) => {
    const s = new Set((entry?.subtypes ?? []).filter((x) => EXCLUSIVE.includes(x)));
    if (entry?.attack) s.add('Attack');
    return s;
};

/** What the log has used: { Attack: entry|null, Concentration: entry|null } */
export function usedSubtypes(log = []) {
    const out = { Attack: null, Concentration: null };
    for (const entry of log) for (const s of subtypesOf(entry)) if (!out[s]) out[s] = entry;
    return out;
}

/**
 * Old log entries without `subtypes`: only a clear match by action name is migrated (`lookup(name)` -> subtypes or null for an unknown/ambiguous name).
 * Entries that already carry subtypes are left alone; nothing foreign is deleted.
 */
export function migrateLog(log = [], lookup = () => null) {
    return log.map((e) => {
        if (e.subtypes || !e.name) return e;
        const s = lookup(e.name);
        return s ? { ...e, subtypes: s.filter((x) => EXCLUSIVE.includes(x)), ...(s.includes('Attack') ? { attack: true } : {}) } : e;
    });
}

/**
 * Check, no booking.
 * @param account { spent, log }
 * @param action { id?, name, cost, subtypes, tactical? }
 * @returns {{ ok, hard, problems: { code, text, hard }[] }} `hard` = no "do it anyway" for a player (a GM may override with a reason)
 */
export function checkAction(account, { name, cost, subtypes = [], tactical = false }, size = ACCOUNT_SIZE) {
    const problems = [];
    if (cost > 0 && !canAfford(account, cost, size)) problems.push({ code: 'cost', hard: tactical, text: shortage(account, name, cost, size) });
    const used = usedSubtypes(account?.log);
    for (const s of EXCLUSIVE) {
        if (!subtypes.includes(s) || !used[s]) continue;
        const other = used[s];
        const hard = tactical || !!other.tactical;
        problems.push({ code: `used-${s.toLowerCase()}`, hard, text: `${name} is a ${s} action, but this turn already contains one (${other.name ?? 'an action'}). Normally only one ${s} action is allowed per turn.` });
    }
    return { ok: problems.length === 0, hard: problems.some((p) => p.hard), problems };
}

/** The booked account (a new object). Stores id, cost and BOTH subtypes so Undo can be derived from the log */
export function chargeAction(account, { id = null, name, cost, subtypes = [], tactical = false }, size = ACCOUNT_SIZE) {
    const paid = cappedCost(cost, size);
    const entry = { ...(id ? { id } : {}), name, cost: paid, ...(subtypes.length ? { subtypes: subtypes.filter((s) => EXCLUSIVE.includes(s)) } : {}), ...(subtypes.includes('Attack') ? { attack: true } : {}), ...(tactical ? { tactical: true } : {}) };
    if (paid <= 0) return { ...account, log: [...(account.log ?? []), { ...entry, cost: 0 }] };
    return { ...account, spent: (account.spent ?? 0) + paid, log: [...(account.log ?? []), entry] };
}

/** Undo: removes exactly the entry with this id (or the last paid one) and gives its cost back; nothing else is touched */
export function undoAction(account, id = null) {
    const log = [...(account.log ?? [])];
    let at = id ? log.findIndex((e) => e.id === id) : -1;
    if (at < 0 && !id) for (let i = log.length - 1; i >= 0; i--) if (log[i].cost > 0) { at = i; break; }
    if (at < 0) return account;
    const [gone] = log.splice(at, 1);
    return { ...account, spent: Math.max(0, (account.spent ?? 0) - (gone.cost || 0)), log };
}

/** Is a booking with this operation id already in the log (double click, replay)? */
export const alreadyBooked = (account, id) => !!id && (account?.log ?? []).some((e) => e.id === id);
export { remainingOf };
