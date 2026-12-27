/** Manufactorum 2.0: the GM reverses a committed purchase ("Rückabwicklung"): items out, Solar back, stock back, journal marked. Pre-checked; GM only. */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { unbook } from '../rules/solar.mjs';
import { canReverse, markReversed } from '../rules/market/txn-journal.mjs';
import { readJournal } from './journal-service.mjs';
import { writePrivate } from './location-store.mjs';
import { giveStockBack } from './journal-service.mjs';

export async function reverseTransaction(id) {
    if (!game.user.isGM) return { ok: false, reasons: ['gmOnly'] };
    const rec = readJournal()[id];
    const actor = rec ? game.actors.get(rec.actorId) : null;
    const ids = rec?.data?.createdIds ?? [];
    const check = canReverse(rec, { createdPresent: actor ? ids.filter((i) => actor.items.get(i)).length : 0, debitBooked: !!actor && (accountOf(actor)?.log ?? []).some((e) => e.id === (rec.orderId ?? rec.id)) });
    if (!check.ok) {
        ui.notifications.warn(tr('DH2.Market.Txn.ReverseRefused', { reasons: check.reasons.map((r) => tr(`DH2.Market.Txn.Reason.${r}`)).join(', ') }));
        return check;
    }
    const back = unbook(accountOf(actor), rec.orderId ?? rec.id, 'spend');
    if (!back.ok) return { ok: false, reasons: ['solarMissing'] };
    // the journal first says "rollback pending" would not help: the three writes are idempotent per step, the record is marked last
    await actor.deleteEmbeddedDocuments('Item', ids, { dhForce: true });
    await actor.update({ 'system.solar': back.account.balance, [`flags.${SYSTEM_ID}.solarLog`]: back.account.log });
    await giveStockBack(rec.data.stockLines);
    await writePrivate('market-journal', { ...readJournal(), [id]: markReversed(rec, { at: Date.now(), note: game.user.name }) });
    ui.notifications.info(tr('DH2.Market.Txn.Reversed'));
    return { ok: true, reasons: [] };
}
