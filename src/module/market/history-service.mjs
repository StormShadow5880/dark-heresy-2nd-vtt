/**
 * Manufactorum: the trade history (world setting `market-history`, nothing secret in it) and the undo by a GM.
 * The undo runs on the executor only. It is a booking of its own (id `undo:<entry id>`): a purchase is undone by a refund and the removal of
 * the bought items, a sale by taking the proceeds back and restoring the item from a snapshot kept in the hidden GM journal.
 * Money first, then the items; if the second half fails the first is taken back (like actions/trade-flow.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { readFresh, writeFresh } from './fresh.mjs';
import { intake } from './intake.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { book, unbook } from '../rules/solar.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { appendEntry, emptyHistory, findEntry, markUndone, planUndoBuy, planUndoSell } from '../rules/market/history.mjs';
import { currentLocation, readPrivate, writePrivate } from './location-store.mjs';
import { releaseStock } from './stock-service.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
export const HISTORY = 'market-history';
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const chat = (lines) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(T('Undo'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>` });
const writeAccount = (actor, account) => actor.update({ 'system.solar': account.balance, [`flags.${SYSTEM_ID}.solarLog`]: account.log });

export function registerHistorySettings() {
    game.settings.register(SYSTEM_ID, HISTORY, { scope: 'world', config: false, type: Object, default: emptyHistory() });
}
export const storedHistory = () => readFresh(HISTORY, emptyHistory());

export function locationLabel() {
    const l = currentLocation();
    return l ? [l.worldName, l.name !== l.worldName ? l.name : ''].filter(Boolean).join(', ') : '';
}

/** Executor: writes an entry; `snapshot` (sale) goes to the hidden GM journal */
export async function recordHistory(entry, snapshot = null) {
    try {
        if (snapshot) await writePrivate('market-undo', { ...readPrivate('market-undo'), [entry.id]: snapshot });
        await writeFresh(HISTORY, appendEntry(storedHistory(), entry));
    } catch (e) {
        console.warn('Dark Heresy 2e | market history', e);
    }
}

async function undoBuy(entry, actor) {
    const items = new Map(actor.items.map((i) => [i.id, quantityOf(i)]));
    const plan = planUndoBuy({ entry, items });
    if (!plan.ok) return { ok: false, reason: plan.reason };
    const id = `undo:${entry.id}`;
    const booked = book(accountOf(actor), { id, kind: 'earn', amount: plan.refund, who: game.user.name, note: `undo ${entry.id}`, at: game.time.worldTime });
    if (!booked.ok) return { ok: false, reason: booked.reason };
    await writeAccount(actor, booked.account);
    try {
        const del = plan.ops.filter((o) => o.destroy).map((o) => o.itemId);
        const upd = plan.ops.filter((o) => !o.destroy).map((o) => ({ _id: o.itemId, 'system.quantity': items.get(o.itemId) - o.remove }));
        if (upd.length) await actor.updateEmbeddedDocuments('Item', upd);
        if (del.length) await actor.deleteEmbeddedDocuments('Item', del);
    } catch (error) {
        const back = unbook(accountOf(actor), id, 'earn');
        if (back.ok) await writeAccount(actor, back.account).catch(() => {});
        return { ok: false, reason: 'failed', error: String(error?.message ?? error) };
    }
    // the pieces go back into the stock of the visit they were taken from (nothing happens when that visit is over)
    await releaseStock(entry.stock ?? []).catch(() => {});
    return { ok: true };
}

async function undoSell(entry, actor) {
    const existing = actor.items.get(entry.removed.itemId);
    const plan = planUndoSell({ entry, balance: accountOf(actor).balance, existing: existing ? quantityOf(existing) : null });
    if (!plan.ok) return { ok: false, reason: plan.reason };
    const snapshot = readPrivate('market-undo')[entry.id];
    if (plan.restore === 'create' && !snapshot) return { ok: false, reason: 'no-snapshot' };
    const id = `undo:${entry.id}`;
    const booked = book(accountOf(actor), { id, kind: 'spend', amount: plan.take, who: game.user.name, note: `undo ${entry.id}`, at: game.time.worldTime });
    if (!booked.ok) return { ok: false, reason: booked.reason };
    await writeAccount(actor, booked.account);
    try {
        if (plan.restore === 'quantity') await existing.update({ 'system.quantity': quantityOf(existing) + plan.qty });
        else {
            const data = foundry.utils.deepClone(snapshot);
            delete data._id;
            await actor.createEmbeddedDocuments('Item', [data], { keepId: false });
        }
    } catch (error) {
        const back = unbook(accountOf(actor), id, 'spend');
        if (back.ok) await writeAccount(actor, back.account).catch(() => {});
        return { ok: false, reason: 'failed', error: String(error?.message ?? error) };
    }
    return { ok: true };
}

async function runUndo({ entryId, userId }) {
    if (!game.users.get(userId)?.isGM) return;
    const history = storedHistory();
    const entry = findEntry(history, entryId);
    const actor = entry ? game.actors.get(entry.actorId) : null;
    if (!entry || !actor) return ui.notifications.warn(T('UndoRefused.items-gone'));
    const r = entry.kind === 'buy' ? await undoBuy(entry, actor) : await undoSell(entry, actor);
    if (!r.ok) return chat([T(`UndoRefused.${r.reason}`, { name: entry.actorName })]);
    await writeFresh(HISTORY, markUndone(storedHistory(), entry.id, game.time.worldTime));
    await chat([T('UndoDone', { who: entry.actorName, total: entry.total })]);
}

const shared = (raw) => intake(raw, runUndo, { needsStamp: false });

/** GM only; an entry is undone once (the entry is marked, and the booking id `undo:<entry>` keeps the account from booking twice) */
export function requestUndo(entryId) {
    if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
    const data = { type: 'market-undo', entryId, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export function registerHistory() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'market-undo' || !isExecutor()) return;
        shared(data);
    });
}
