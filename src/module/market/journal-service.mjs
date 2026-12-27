/**
 * Manufactorum 2.0: the transaction journal on the executor GM (GM-only private record, rules/market/txn-journal.mjs has the logic).
 * Every booking of the market writes its steps here before and after each write, so that a crash or a lost connection leaves a record
 * that says what was done. Nothing here repeats a booking by itself: recovery undoes exactly the logged writes or hands the case to the GM.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { readPrivate, writePrivateKeys } from './location-store.mjs';
import * as J from '../rules/market/txn-journal.mjs';
import { unbook } from '../rules/solar.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { releaseStock } from './stock-service.mjs';

const NAME = 'market-journal';
const T = (k, d) => tr(`DH2.Market.${k}`, d);

export const readJournal = () => readPrivate(NAME);
/** One record, one small write (not the whole journal) */
const saveRecord = (rec) => writePrivateKeys(NAME, { [rec.id]: rec });
/** States that are only a step inside one operation: they are kept in memory and go to the database with the next write that matters */
const LAZY = new Set(['validating', 'prepared']);

/** The reserved pieces go back: the global stock for market lines, the row of the merchant for merchant lines */
export async function giveStockBack(lines = []) {
    const market = lines.filter((l) => !l.merchantId);
    const local = lines.filter((l) => l.merchantId);
    if (market.length) await releaseStock(market);
    if (local.length) await (await import('./merchant-service.mjs')).releaseRow(local);
}

/** One transaction in the journal: every call writes the new record (small: one record per transaction) */
export async function openTransaction(fields) {
    let rec = J.begin({ ...fields, at: Date.now() });
    const write = () => saveRecord(rec);
    await write();
    const at = () => Date.now();
    return {
        id: rec.id,
        get record() { return rec; },
        move: async (state, note = '', data = null) => { rec = J.move(rec, state, { at: at(), note, data }); if (!LAZY.has(state)) await write(); },
        applied: async (w, data = null) => { rec = J.applied(rec, w, { at: at(), data }); await write(); },
    };
}

/** Facts for the recovery plan of a record (the executor looks at the current data, never trusts the record alone) */
function factsOf(rec) {
    const actor = game.actors.get(rec.actorId);
    const log = actor ? (accountOf(actor)?.log ?? []) : [];
    const ids = rec.data.createdIds ?? [];
    return { debitBooked: log.some((e) => e.id === (rec.orderId ?? rec.id)), createdPresent: ids.filter((id) => actor?.items.get(id)).length, createdExpected: ids.length };
}

/** Undoes exactly the writes the record logged, in reverse order; returns true when everything was undone */
async function undo(rec, writes) {
    const actor = game.actors.get(rec.actorId);
    for (const w of writes) {
        if (w === 'inventory') {
            const ids = (rec.data.createdIds ?? []).filter((id) => actor?.items.get(id));
            if (ids.length) await actor.deleteEmbeddedDocuments('Item', ids, { dhForce: true });
        } else if (w === 'debit') {
            const back = unbook(accountOf(actor), rec.orderId ?? rec.id, 'spend');
            if (!back.ok) return false;
            await actor.update({ 'system.solar': back.account.balance, [`flags.${SYSTEM_ID}.solarLog`]: back.account.log });
        } else if (w === 'stock') {
            await giveStockBack(rec.data.stockLines);
        }
    }
    return true;
}

/** Start of the executor: every unfinished transaction is looked at once. Nothing is repeated; unclear cases go to the GM (manualReview). */
export async function recoverPendingTransactions() {
    if (!isExecutor()) return { recovered: 0, manual: 0 };
    let recovered = 0;
    let manual = 0;
    for (const rec of J.unfinished(readJournal())) {
        const plan = J.recoveryPlan(rec, factsOf(rec));
        const tx = await openExisting(rec);
        try {
            if (plan.action === 'commit') await tx.move('committed', 'recovered: all writes present');
            else if (plan.action === 'rollback') {
                await tx.move('rollbackPending', plan.why);
                if (await undo(rec, plan.undo)) await tx.move('rolledBack', 'recovered');
                else await tx.move('manualReview', 'undo not possible');
            } else await tx.move('manualReview', plan.why);
        } catch (e) {
            console.warn('Dark Heresy 2e | transaction recovery', rec.id, e);
            await tx.move('manualReview', String(e?.message ?? e));
        }
        if (tx.record.state === 'manualReview') manual += 1;
        else recovered += 1;
    }
    if (manual) ui.notifications.error(T('Txn.ManualWarning', { n: manual }));
    return { recovered, manual };
}

async function openExisting(rec) {
    let cur = rec;
    const write = () => saveRecord(cur);
    return {
        get record() { return cur; },
        move: async (state, note = '') => { cur = J.move(cur, state, { at: Date.now(), note }); await write(); },
    };
}

/** GM: manual decision for a record in manualReview: 'rolledBack' (the GM corrected the data by hand) or 'committed' (it is fine as it is) */
export async function resolveManual(id, decision, note = '') {
    if (!game.user.isGM) return false;
    const rec = readJournal()[id];
    if (!rec || rec.state !== 'manualReview' || !['rolledBack', 'committed'].includes(decision)) return false;
    // a manualReview record is not terminal for move(): lift it by hand
    const next = { ...rec, state: 'rollbackPending' };
    await saveRecord(J.move(next, decision, { at: Date.now(), note: `GM: ${note}` }));
    return true;
}

/** Cleanup: finished records older than the retention (never unfinished or manualReview ones); returns the ids (preview) or removes them */
export async function pruneJournal({ apply = false, now = Date.now() } = {}) {
    const journal = readJournal();
    const ids = J.prunable(journal, now);
    if (apply && ids.length) await writePrivateKeys(NAME, {}, ids);
    return ids;
}
