/**
 * The booking of one Manufactorum service (no Foundry code: everything comes in through `env`). A service is a transaction: the Solar are
 * booked ONCE with the id of the order (a repeated request or a second GM client finds the id in the log and books nothing), no item is created.
 * env: orderId, actorName, userName, at, service, plan { price }, readAccount, writeAccount, warn, tell
 */
import { book } from '../rules/solar.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();

export async function serviceFlow(env) {
    if (busy.has(env.orderId)) return { status: 'busy' };
    busy.add(env.orderId);
    try {
        const account = env.readAccount();
        if ((account?.log ?? []).some((e) => e.id === env.orderId)) return { status: 'duplicate' };
        const booked = book(account, { id: env.orderId, kind: 'spend', amount: env.plan.price, who: env.userName, note: env.service.name.slice(0, 200), at: env.at, meta: { market: true, service: env.service.id, actor: env.actorName } });
        if (!booked.ok) return env.warn(tr(`DH2.Solar.Refused.${booked.reason}`)), { status: booked.reason === 'duplicate' ? 'duplicate' : 'refused', reason: booked.reason };
        await env.writeAccount(booked.account);
        await env.tell(tr('DH2.Market.Service.Title', { who: env.actorName }), [tr('DH2.Market.Service.Line', { service: env.service.name, price: env.plan.price })]);
        return { status: 'done', price: env.plan.price };
    } finally {
        busy.delete(env.orderId);
    }
}
