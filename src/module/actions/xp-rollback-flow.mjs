/**
 * The process of taking back an EP purchase (no Foundry code: everything it needs comes in through `env`, so it is tested with stand-ins).
 *
 * env:
 *   isGM()                       only the GM takes purchases back (project decision)
 *   lock(), unlock()             false from lock() = another rollback is running on this character
 *   read()                       → {log, view, fields, used} fresh data of the character
 *   confirm(plan)                → true / false (shows what is refunded and removed)
 *   showBlocked(plan)            shows the purchases in the way
 *   askManual(plan)              → {amount, note} | null (old entry without purchase record: the GM enters the refund by hand)
 *   apply(plan, changes, manual) one write of everything (may throw; then nothing is changed)
 *   notify(key)                  short message to the user
 *   now(), uid(), who()
 */
import { manualRefundCheck, rollbackChanges, rollbackPlan } from '../rules/xp-rollback.mjs';

export async function rollbackFlow(env, entryId) {
    if (!env.isGM()) {
        env.notify('GMOnly');
        return { ok: false, status: 'gmOnly' };
    }
    if (!env.lock()) {
        env.notify('Busy');
        return { ok: false, status: 'busy' };
    }
    try {
        const state = env.read();
        const plan = rollbackPlan({ log: state.log, entryId, view: state.view, fields: state.fields });
        let manual = null;
        if (plan.status === 'blocked') {
            await env.showBlocked(plan);
            return { ok: false, status: 'blocked', blockers: plan.blockers };
        }
        if (plan.status === 'manual') {
            const answer = await env.askManual(plan);
            if (!answer) return { ok: false, status: 'cancelled' };
            const check = manualRefundCheck({ log: state.log, entryId, amount: answer.amount });
            if (!check.ok) {
                env.notify(`Manual.${check.reason}`);
                return { ok: false, status: 'invalid', reason: check.reason };
            }
            manual = { amount: check.amount, note: String(answer.note ?? '').trim() };
            plan.entry = check.entry;
        } else if (!plan.ok) {
            env.notify(`Plan.${plan.status}`);
            return { ok: false, status: plan.status };
        } else if (!(await env.confirm(plan))) {
            return { ok: false, status: 'cancelled' };
        }

        // the data may have changed while the dialog was open: plan again from fresh data
        const fresh = env.read();
        const again = rollbackPlan({ log: fresh.log, entryId, view: fresh.view, fields: fresh.fields });
        if (!manual && !again.ok) {
            env.notify(`Plan.${again.status}`);
            return { ok: false, status: again.status };
        }
        if (manual && !manualRefundCheck({ log: fresh.log, entryId, amount: manual.amount }).ok) {
            env.notify('Plan.refunded');
            return { ok: false, status: 'refunded' };
        }
        const changes = rollbackChanges({ plan: manual ? { entry: manualRefundCheck({ log: fresh.log, entryId, amount: manual.amount }).entry, refund: manual.amount } : again, state: fresh, by: env.who(), at: env.now(), id: env.uid(), manual });
        try {
            await env.apply(manual ? { entry: changes.refundEntry } : again, changes, manual);
        } catch (error) {
            console.error('Dark Heresy 2e | rollback failed', error);
            env.notify('Failed');
            return { ok: false, status: 'failed' };
        }
        env.notify(manual ? 'DoneManual' : 'Done');
        return { ok: true, status: 'done', refund: manual?.amount ?? again.refund };
    } finally {
        env.unlock();
    }
}
