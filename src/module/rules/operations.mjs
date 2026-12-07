/**
 * Operations that must happen exactly once (pure): bookings, transfers and automatic condition effects.
 *
 * Two parts:
 *   1. WHO executes: among the GM clients that are alive (a client = one browser window, not one user: two windows of the same GM
 *      are two clients), the one with the smallest (user id, start time, client id) executes. Every client computes the same answer
 *      from the same presence messages.
 *   2. WHETHER it was executed: a ledger of operation ids with a state. An id that is `done` is never executed again. An id that was
 *      `started` and never finished (the executing client vanished in the middle) is NOT repeated blindly: after STALE_MS it is
 *      reported as `unclear` and the GM decides (it may have been booked already).
 */
export const PRESENCE_TTL_MS = 15000;
export const STALE_MS = 30000;
export const LEDGER_LIMIT = 300;

/** @param clients {{clientId, userId, startedAt, seenAt, isGM}[]} @returns the clientId that executes, or null */
export function electExecutor(clients, now, ttl = PRESENCE_TTL_MS) {
    const alive = clients.filter((c) => c.isGM && now - c.seenAt <= ttl);
    if (!alive.length) return null;
    alive.sort((a, b) => String(a.userId).localeCompare(String(b.userId)) || a.startedAt - b.startedAt || String(a.clientId).localeCompare(String(b.clientId)));
    return alive[0].clientId;
}

/**
 * Starts an operation.
 * @returns {{status: 'start'|'done'|'running'|'unclear'|'invalid', ledger}}
 *   start: execute now (the entry is written as started); done: already done, do nothing; running: another run is in progress;
 *   unclear: started before and never finished, needs the GM; invalid: no id
 */
export function beginOperation(ledger, { id, kind = '', label = '', by = '', at }) {
    if (!id || typeof id !== 'string') return { status: 'invalid', ledger };
    const entry = ledger[id];
    if (!entry || entry.state === 'failed') return { status: 'start', ledger: trim({ ...ledger, [id]: { id, kind, label, state: 'started', by, at } }) };
    if (entry.state === 'done') return { status: 'done', ledger };
    if (entry.state === 'cleared') return { status: 'done', ledger };
    return { status: at - entry.at > STALE_MS ? 'unclear' : 'running', ledger };
}

/** The result of a run: done (booked) or failed (cleanly undone: may be tried again) */
export function finishOperation(ledger, id, { ok, at, note = '' }) {
    const entry = ledger[id];
    if (!entry) return ledger;
    return { ...ledger, [id]: { ...entry, state: ok ? 'done' : 'failed', finishedAt: at, note } };
}

/** Operations that were started and not finished for longer than STALE_MS */
export function unclearOperations(ledger, now) {
    return Object.values(ledger).filter((e) => e.state === 'started' && now - e.at > STALE_MS);
}

/** The GM's decision on an unclear operation: it was booked ('done') or it was not ('failed': may be run again) */
export function resolveUnclear(ledger, id, decision, { at, by }) {
    const entry = ledger[id];
    if (!entry || entry.state !== 'started') return ledger;
    return { ...ledger, [id]: { ...entry, state: decision === 'done' ? 'done' : 'failed', finishedAt: at, note: `Decided by ${by}` } };
}

function trim(ledger) {
    const ids = Object.keys(ledger);
    if (ids.length <= LEDGER_LIMIT) return ledger;
    // the oldest finished entries go first; started entries are kept
    const removable = ids.filter((i) => ledger[i].state !== 'started').sort((a, b) => ledger[a].at - ledger[b].at).slice(0, ids.length - LEDGER_LIMIT);
    const out = { ...ledger };
    for (const id of removable) delete out[id];
    return out;
}
