/**
 * Buying and selling as one booking service (no Foundry code: everything comes in through `env`).
 *
 * env: kind ('buy'|'sell'), txId, qty, unitPrice, itemName, actorName, userName, at,
 *      readAccount() → {balance, log}   fresh data
 *      writeAccount(account)            one write of balance + log
 *      stock() → {owned, equipped} | null   (sell) the pieces the character really has now
 *      addItems(plan)                   (buy) creates the items (one Foundry operation: all or none)
 *      removeItems(plan)                (sell) removes the pieces
 *      warn(text), tell(title, lines)
 * Order: the check is made again with fresh data right before the booking. Buy: Solar first, then the items; sell: Solar first, then
 * the removal. If the second half fails the Solar booking is taken back and the status is 'failed' (nothing half booked).
 * The same transaction id is only booked once (log of the account, and in-process lock).
 */
import { book, unbook } from '../rules/solar.mjs';
import { planBuy, planSell } from '../rules/trade.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();

export async function tradeFlow(env) {
    if (busy.has(env.txId)) return { status: 'busy' };
    busy.add(env.txId);
    try {
        const buying = env.kind === 'buy';
        const account = env.readAccount();
        if ((account?.log ?? []).some((e) => e.id === env.txId)) return { status: 'duplicate' };
        let plan;
        if (buying) plan = planBuy({ account, unitPrice: env.unitPrice, qty: env.qty });
        else {
            const stock = env.stock();
            if (!stock) return env.warn(tr('DH2.Trade.Gone')), { status: 'refused', reason: 'gone' };
            plan = planSell({ owned: stock.owned, equipped: stock.equipped, unitPrice: env.unitPrice, qty: env.qty });
        }
        if (!plan.ok) return env.warn(tr(`DH2.Trade.Refused.${plan.reason}`, plan)), { status: 'refused', reason: plan.reason };

        const meta = { item: env.itemName, qty: plan.qty, unit: plan.unit, user: env.userName, actor: env.actorName };
        const booked = book(account, { id: env.txId, kind: buying ? 'spend' : 'earn', amount: plan.total, who: env.userName, note: `${plan.qty} × ${env.itemName} @ ${plan.unit}`, at: env.at, meta });
        if (!booked.ok) return env.warn(tr(`DH2.Solar.Refused.${booked.reason}`)), { status: booked.reason === 'duplicate' ? 'duplicate' : 'refused', reason: booked.reason };
        await env.writeAccount(booked.account);
        try {
            if (buying) await env.addItems(plan);
            else await env.removeItems(plan);
        } catch (error) {
            // the second half failed: the Solar booking is taken back, nothing stays half booked
            const back = unbook(env.readAccount(), env.txId, buying ? 'spend' : 'earn');
            let restored = false;
            try {
                if (back.ok) {
                    await env.writeAccount(back.account);
                    restored = true;
                }
            } catch {
                /* reported below */
            }
            env.warn(tr(restored ? 'DH2.Trade.Failed' : 'DH2.Trade.FailedUnclear', { id: env.txId }));
            return { status: restored ? 'failed' : 'inconsistent', error: String(error?.message ?? error) };
        }
        await env.tell(tr(buying ? 'DH2.Trade.BoughtTitle' : 'DH2.Trade.SoldTitle', { who: env.actorName }), [tr(buying ? 'DH2.Trade.BoughtLine' : 'DH2.Trade.SoldLine', { qty: plan.qty, item: env.itemName, unit: plan.unit, total: plan.total })]);
        return { status: 'done', plan };
    } finally {
        busy.delete(env.txId);
    }
}
