/**
 * Giving Solar and giving items as flows without Foundry: everything from the outside comes in through `env`, so the logic is tested with plain
 * stand-ins. Both halves of a transfer are separate documents: the giver is changed first, the receiver second; if the second half fails the
 * first is taken back. A transfer id (made when the dialog opens) makes a repeated request a no-op.
 */
import { book, unbook } from '../rules/solar.mjs';
import { planItemTransfer } from '../rules/item-transfer.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();
const has = (account, id, kind) => (account?.log ?? []).some((e) => e.id === id && e.kind === kind);

/**
 * env: txId, amount, fromName, toName, sameActor, readFrom(), readTo(), writeFrom(account), writeTo(account), at, warn(text), tell(title, lines)
 */
export async function solarTransferFlow(env) {
    if (busy.has(env.txId)) return { status: 'busy' };
    busy.add(env.txId);
    try {
        if (env.sameActor) return env.warn(tr('DH2.Transfer.Self')), { status: 'refused' };
        const from = env.readFrom();
        if (has(from, env.txId, 'out')) return { status: 'duplicate' };
        const out = book(from, { id: env.txId, kind: 'out', amount: env.amount, who: env.toName, at: env.at });
        if (!out.ok) return env.warn(tr(`DH2.Solar.Refused.${out.reason}`)), { status: 'refused', reason: out.reason };
        await env.writeFrom(out.account);
        try {
            const to = env.readTo();
            if (!has(to, env.txId, 'in')) {
                const inn = book(to, { id: env.txId, kind: 'in', amount: env.amount, who: env.fromName, at: env.at });
                if (!inn.ok) throw new Error(inn.reason);
                await env.writeTo(inn.account);
            }
        } catch (e) {
            // the second half failed: the giver gets the Solar back
            const back = unbook(env.readFrom(), env.txId, 'out');
            if (back.ok) await env.writeFrom(back.account);
            env.warn(tr('DH2.Solar.Failed'));
            return { status: 'failed', error: String(e?.message ?? e) };
        }
        await env.tell(tr('DH2.Solar.GaveTitle', { from: env.fromName, to: env.toName }), [tr('DH2.Solar.GaveLine', { from: env.fromName, to: env.toName, amount: env.amount })]);
        return { status: 'done' };
    } finally {
        busy.delete(env.txId);
    }
}

/**
 * env: txId, qty, sameActor, getItem() -> { id, type, name, equipped, price, nestedCount, quantity } | null, receiverItems(),
 *      claim() -> bool (persistent, once per txId), release(), giveToReceiver(plan) -> undo(), takeFromGiver(plan), itemName, fromName, toName, warn, tell
 */
export async function itemTransferFlow(env) {
    if (busy.has(env.txId)) return { status: 'busy' };
    busy.add(env.txId);
    try {
        const item = env.getItem();
        if (!item) return env.warn(tr('DH2.Transfer.Gone')), { status: 'refused', reason: 'gone' };
        const plan = planItemTransfer({ item, qty: env.qty, receiverItems: env.receiverItems(), sameActor: env.sameActor });
        if (!plan.ok) return env.warn(tr(`DH2.Transfer.Refused.${plan.reason}`)), { status: 'refused', reason: plan.reason };
        if (!(await env.claim())) return { status: 'duplicate' };
        let undo;
        try {
            undo = await env.giveToReceiver(plan);
            if (!env.copy) await env.takeFromGiver(plan);
        } catch (e) {
            if (undo) await undo().catch(() => {});
            await env.release();
            env.warn(tr('DH2.Transfer.Failed'));
            return { status: 'failed', error: String(e?.message ?? e) };
        }
        await env.tell(tr(env.copy ? 'DH2.Transfer.CopiedTitle' : 'DH2.Transfer.GaveTitle', { from: env.fromName, to: env.toName }), [tr(env.copy ? 'DH2.Transfer.CopiedLine' : 'DH2.Transfer.GaveLine', { from: env.fromName, to: env.toName, qty: plan.qty, item: env.itemName })]);
        return { status: 'done', plan };
    } finally {
        busy.delete(env.txId);
    }
}
