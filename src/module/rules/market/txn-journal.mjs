/**
 * Manufactorum 2.0: the transaction journal (pure). Foundry has no transaction over several documents, so every booking is logged step by step
 * BEFORE and after each write; a crash, a lost GM connection or a failed write leaves a record that says exactly what was done.
 *
 * Record: { id, kind, orderId, actorId, marketKey, lines: [{ key, quality, qty, unit }], total, state, applied: [], data: {}, log: [{ at, state, note }],
 *           startedAt, finishedAt }
 * `applied` lists the writes that really happened (in order): 'stock' (reserved), 'debit' (Solar booked under the id), 'inventory' (items created;
 * their ids are in data.createdIds). A rollback undoes exactly these, in reverse order, and only what this transaction wrote.
 */
export const STATES = Object.freeze(['pending', 'validating', 'prepared', 'debitApplied', 'stockApplied', 'inventoryApplied', 'committed', 'rollbackPending', 'rolledBack', 'manualReview']);
export const TERMINAL = new Set(['committed', 'rolledBack']);
export const WRITES = Object.freeze(['stock', 'debit', 'inventory']);
/** Retention of finished records (days); manualReview and unfinished ones are never removed */
export const RETENTION_DAYS = 30;

export function begin({ id, kind = 'purchase', orderId = null, actorId, marketKey = null, lines = [], total = 0, at = 0 }) {
    return { id, kind, orderId, actorId, marketKey, lines, total, state: 'pending', applied: [], data: {}, log: [{ at, state: 'pending', note: '' }], startedAt: at, finishedAt: null };
}

/** A new record with the state changed; a terminal record never changes again (committed stays committed) */
export function move(rec, state, { at = 0, note = '', data = null } = {}) {
    if (!STATES.includes(state) || TERMINAL.has(rec.state)) return rec;
    return { ...rec, state, data: data ? { ...rec.data, ...data } : rec.data, log: [...rec.log, { at, state, note: String(note).slice(0, 200) }].slice(-30), finishedAt: TERMINAL.has(state) ? at : rec.finishedAt };
}

/** A write happened: it is part of the record from now on (once) */
export function applied(rec, write, { at = 0, data = null } = {}) {
    if (!WRITES.includes(write) || rec.applied.includes(write) || TERMINAL.has(rec.state)) return rec;
    const state = { stock: 'stockApplied', debit: 'debitApplied', inventory: 'inventoryApplied' }[write];
    return { ...move(rec, state, { at, data }), applied: [...rec.applied, write] };
}

/** The records that were not finished (start-up of the executor: they are looked at, never repeated by themselves) */
export const unfinished = (journal) => Object.values(journal ?? {}).filter((r) => !TERMINAL.has(r.state));

/**
 * What to do with an unfinished record, from the writes it logged and what can be seen now.
 * @param facts { debitBooked, createdPresent: n of data.createdIds that still exist unchanged, createdExpected }
 * @returns {{ action: 'none' | 'commit' | 'rollback' | 'manual', undo: string[], why: string }}
 *   - nothing was written: just mark it rolled back
 *   - everything was written (items exist): it only lacks the commit mark
 *   - a part was written: undo exactly the logged writes in reverse (items first, then Solar, then stock) when they can be undone safely
 *   - anything unclear (items missing / changed, Solar entry missing though logged): a human decides
 */
export function recoveryPlan(rec, facts = {}) {
    if (TERMINAL.has(rec.state)) return { action: 'none', undo: [], why: 'finished' };
    if (rec.state === 'manualReview') return { action: 'manual', undo: [], why: 'already in manual review' };
    const done = rec.applied;
    if (!done.length) return { action: 'rollback', undo: [], why: 'nothing was written' };
    const expected = facts.createdExpected ?? (rec.data.createdIds?.length ?? 0);
    if (done.includes('inventory') && done.includes('debit') && done.includes('stock')) {
        if (facts.debitBooked && facts.createdPresent === expected) return { action: 'commit', undo: [], why: 'all writes are there' };
        return { action: 'manual', undo: [], why: 'a logged write is not visible any more' };
    }
    const undo = [...done].reverse();
    if (undo.includes('inventory')) {
        // items of a half finished transaction: only when every created item is still there unchanged (else somebody used it meanwhile)
        if (facts.createdPresent !== expected) return { action: 'manual', undo: [], why: 'created items changed' };
    }
    if (undo.includes('debit') && !facts.debitBooked) return { action: 'manual', undo: [], why: 'the Solar entry is missing' };
    return { action: 'rollback', undo, why: 'partial write' };
}

/** Finished records older than the retention are removable; unfinished and manualReview ones never */
export const prunable = (journal, now, days = RETENTION_DAYS) => Object.values(journal ?? {}).filter((r) => TERMINAL.has(r.state) && Number.isFinite(r.finishedAt) && now - r.finishedAt > days * 86400000).map((r) => r.id);

/**
 * GM-only reversal ("Rückabwicklung") of a COMMITTED purchase. Pre-checks (from facts looked up by the executor):
 * the record is a committed purchase, was not reversed before, every item it created still exists (nobody sold, used up or gave it away),
 * and the Solar entry is still there. Anything else: refused with the reasons (the GM corrects it by hand).
 */
export function canReverse(rec, facts = {}) {
    const reasons = [];
    if (!rec || rec.state !== 'committed' || rec.kind !== 'purchase') reasons.push('notCommitted');
    else if (rec.reversed) reasons.push('alreadyReversed');
    if (!rec?.applied?.includes('inventory') || !(rec?.data?.createdIds?.length)) reasons.push('noItems');
    if (facts.createdPresent !== (rec?.data?.createdIds?.length ?? 0)) reasons.push('itemsChanged');
    if (!facts.debitBooked) reasons.push('solarMissing');
    return { ok: reasons.length === 0, reasons };
}
/** The record after a successful reversal (the only way a committed record changes) */
export const markReversed = (rec, { at = 0, note = '' } = {}) => ({ ...rec, state: 'rolledBack', reversed: true, finishedAt: at, log: [...rec.log, { at, state: 'rolledBack', note: `reversed: ${String(note).slice(0, 180)}` }].slice(-30) });
