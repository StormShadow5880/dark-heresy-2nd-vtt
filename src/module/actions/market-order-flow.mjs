/**
 * The order of a Manufactorum cart as one booking (no Foundry code: everything comes in through `env`). Same order of work as trade-flow.mjs:
 * check again with fresh data, book the whole sum in Solar once (one log entry), create ALL items in one operation, take the Solar back if that fails.
 * env: orderId, actorName, userName, at, lines [{key,name,qty,status,unit}], readAccount, writeAccount, addItems(lines), warn, tell
 */
import { book, unbook } from '../rules/solar.mjs';
import { planOrder } from '../rules/market/cart.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();

export async function orderFlow(env) {
    if (busy.has(env.orderId)) return { status: 'busy' };
    busy.add(env.orderId);
    try {
        const account = env.readAccount();
        if ((account?.log ?? []).some((e) => e.id === env.orderId)) return { status: 'duplicate' };
        const plan = planOrder({ lines: env.lines, balance: Number(account?.balance) || 0 });
        if (!plan.ok) return env.warn(tr(`DH2.Market.OrderRefused.${plan.reason}`, { item: plan.badLine?.name ?? '', total: plan.total, balance: plan.balance })), { status: 'refused', reason: plan.reason, plan };
        // the pieces leave the stock first (all or none); they go back when anything below fails
        if (env.reserveStock && !(await env.reserveStock(plan.lines))) return env.warn(tr('DH2.Market.OrderRefused.stock', { item: plan.lines.map((l) => l.name).join(', '), total: plan.total, balance: plan.balance })), { status: 'refused', reason: 'stock', plan };
        const giveBack = async () => {
            try {
                await env.releaseStock?.(plan.lines);
            } catch {
                /* the stock is only a count; the GM can correct it */
            }
        };
        let created = null;
        const note = plan.lines.map((l) => `${l.qty} × ${l.name}`).join(', ').slice(0, 200);
        const booked = book(account, { id: env.orderId, kind: 'spend', amount: plan.total, who: env.userName, note, at: env.at, meta: { market: true, lines: plan.lines.length, actor: env.actorName } });
        if (!booked.ok) return (await giveBack(), env.warn(tr(`DH2.Solar.Refused.${booked.reason}`))), { status: booked.reason === 'duplicate' ? 'duplicate' : 'refused', reason: booked.reason };
        await env.writeAccount(booked.account);
        try {
            created = await env.addItems(plan.lines);
        } catch (error) {
            await giveBack();
            const back = unbook(env.readAccount(), env.orderId, 'spend');
            let restored = false;
            try {
                if (back.ok) {
                    await env.writeAccount(back.account);
                    restored = true;
                }
            } catch {
                /* reported below */
            }
            env.warn(tr(restored ? 'DH2.Trade.Failed' : 'DH2.Trade.FailedUnclear', { id: env.orderId }));
            return { status: restored ? 'failed' : 'inconsistent', error: String(error?.message ?? error) };
        }
        await env.tell(tr('DH2.Market.OrderTitle', { who: env.actorName }), [...plan.lines.map((l) => tr('DH2.Market.OrderLine', { qty: l.qty, item: l.name, unit: l.unit, sum: l.sum })), tr('DH2.Market.OrderTotal', { total: plan.total })]);
        return { status: 'done', plan, created };
    } finally {
        busy.delete(env.orderId);
    }
}
