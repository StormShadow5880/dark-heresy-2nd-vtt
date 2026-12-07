/**
 * Applies the structured consequences of one critical entry (no Foundry code: `env` is injected).
 * env: opId, entryId, label (what is written as the source), targetName,
 *      stored() → { amounts, applied } or null      (kept in the chat message)
 *      store(state)
 *      offer() → bool                               (the hit still stands: it was not taken back)
 *      fatigue(n), stun(rounds, source), bleed(source) → {ok, error}
 *      tell(lines), warn(text)
 * The state is stored BEFORE anything is applied, with a marker per consequence: a repeated or resumed run applies only what is not marked.
 * An amount that the entry names only as a die must be given (amounts); nothing is made up.
 */
import { missingInput, planOf, readAmounts } from '../rules/critical-effects.mjs';
import { tr } from '../i18n.mjs';

export async function criticalEffectsFlow(env, { amounts = {} } = {}) {
    let state = env.stored();
    if (!state) {
        if (!env.offer()) return env.warn(tr('DH2.CriticalEffects.NoOffer')), { status: 'refused' };
        const read = readAmounts(env.entryId, amounts);
        if (!read.ok) return env.warn(tr('DH2.CriticalEffects.AmountMissing')), { status: 'refused' };
        const plan = planOf(env.entryId, { amounts: read.amounts });
        if (missingInput(plan).length) return env.warn(tr('DH2.CriticalEffects.AmountMissing')), { status: 'refused' };
        state = { opId: env.opId, entryId: env.entryId, amounts: read.amounts, applied: {} };
        await env.store(state);
    }
    const source = { kind: 'critical', label: env.label, ref: env.opId };
    const lines = [];
    for (const step of planOf(env.entryId, state)) {
        if (step.applied) continue;
        if (step.kind === 'fatigue') {
            await env.fatigue(step.amount);
            lines.push(tr('DH2.CriticalEffects.DoneFatigue', { name: env.targetName, n: step.amount }));
        } else if (step.kind === 'stunned') {
            await env.stun(step.amount, source);
            lines.push(tr('DH2.CriticalEffects.DoneStunned', { name: env.targetName, n: step.amount }));
        } else {
            const made = await env.bleed(source);
            lines.push(made?.ok === false && made.error === 'stacks' ? tr('DH2.CriticalEffects.AlreadyBleeding', { name: env.targetName }) : tr('DH2.CriticalEffects.DoneBleeding', { name: env.targetName }));
        }
        state = { ...state, applied: { ...state.applied, [step.key]: true } };
        await env.store(state);
    }
    if (lines.length) await env.tell(lines);
    return { status: 'done', state };
}
