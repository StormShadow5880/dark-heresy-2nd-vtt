/**
 * The order of a Manufactorum cart as one booking (no Foundry code: everything comes in through `env`). Same order of work as trade-flow.mjs:
 * check again with fresh data, book the whole sum in Solar once (one log entry), create ALL items in one operation, take the Solar back if that fails.
 * env: orderId, actorName, userName, at, lines [{key,name,qty,status,unit}], readAccount, writeAccount, addItems(lines), warn, tell
 */
import { book, unbook } from '../rules/solar.mjs';
import { planOrder } from '../rules/market/cart.mjs';
import { tr } from '../i18n.mjs';

export async function orderFlow(env) {
    try {
        const account = env.readAccount();
        await env.journal?.move('validating');
        if ((account?.log ?? []).some((e) => e.id === env.orderId)) return (await env.journal?.move('rolledBack', 'duplicate: already booked')), { status: 'duplicate' };
        const plan = planOrder({ lines: env.lines, balance: Number(account?.balance) || 0 });
        if (!plan.ok) return (await env.journal?.move('rolledBack', `refused: ${plan.reason}`)), env.warn(tr(`DH2.Market.OrderRefused.${plan.reason}`, { item: plan.badLine?.name ?? '', total: plan.total, balance: plan.balance })), { status: 'refused', reason: plan.reason, plan };
        await env.journal?.move('prepared');
        // the pieces leave the stock first (all or none); they go back when anything below fails
        if (env.reserveStock && !(await env.reserveStock(plan.lines))) return (await env.journal?.move('rolledBack', 'refused: stock')), env.warn(tr('DH2.Market.OrderRefused.stock', { item: plan.lines.map((l) => l.name).join(', '), total: plan.total, balance: plan.balance })), { status: 'refused', reason: 'stock', plan };
        const giveBack = async () => {
            try {
                await env.releaseStock?.(plan.lines);
            } catch {
                /* the stock is only a count; the GM can correct it */
            }
        };
        if (env.reserveStock) await env.journal?.applied('stock', { stockLines: env.stockLinesOf?.(plan.lines) ?? [] });
        let created = null;
        const note = plan.lines.map((l) => `${l.qty} × ${l.name}`).join(', ').slice(0, 200);
        // a gift (a free row of a local merchant) books no Solar
        const booked = plan.total === 0 ? { ok: true, account } : book(account, { id: env.orderId, kind: 'spend', amount: plan.total, who: env.userName, note, at: env.at, meta: { market: true, lines: plan.lines.length, actor: env.actorName } });
        if (!booked.ok) return (await giveBack(), await env.journal?.move('rolledBack', `refused: ${booked.reason}`), env.warn(tr(`DH2.Solar.Refused.${booked.reason}`))), { status: booked.reason === 'duplicate' ? 'duplicate' : 'refused', reason: booked.reason };
        if (plan.total > 0) {
            await env.writeAccount(booked.account);
            await env.journal?.applied('debit');
        }
        try {
            created = await env.addItems(plan.lines);
            await env.journal?.applied('inventory', { createdIds: (created ?? []).map((i) => i.id).filter(Boolean) });
        } catch (error) {
            await env.journal?.move('rollbackPending', String(error?.message ?? error));
            await giveBack();
            const back = unbook(env.readAccount(), env.orderId, 'spend');
            let restored = plan.total === 0; // nothing was booked: nothing to give back
            try {
                if (plan.total > 0 && back.ok) {
                    await env.writeAccount(back.account);
                    restored = true;
                }
            } catch {
                /* reported below */
            }
            await env.journal?.move(restored ? 'rolledBack' : 'manualReview', restored ? 'items failed, Solar and stock given back' : 'Solar could not be given back');
            env.warn(tr(restored ? 'DH2.Trade.Failed' : 'DH2.Trade.FailedUnclear', { id: env.orderId }));
            return { status: restored ? 'failed' : 'inconsistent', error: String(error?.message ?? error) };
        }
        await env.tell(tr('DH2.Market.OrderTitle', { who: env.actorName }), [...plan.lines.map((l) => tr('DH2.Market.OrderLine', { qty: l.qty, item: l.name, unit: l.unit, sum: l.sum })), tr('DH2.Market.OrderTotal', { total: plan.total })]);
        await env.journal?.move('committed');
        return { status: 'done', plan, created };
    } finally {
    }
}
