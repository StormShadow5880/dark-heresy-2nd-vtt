/**
 * The Shocking test of one hit (no Foundry code: `env` is injected).
 * env: opId, weapon, targetName,
 *      stored() → the stored result of this operation or null     (the result is kept in the chat message)
 *      store(result)                                              (write it)
 *      offer() → bool                                             (still a valid offer: damage was taken, not undone)
 *      resist() → {success, dof, roll, target}                    (Toughness test +0)
 *      fatigue(n) / stun(rounds, source)                          (apply through the existing functions)
 *      tell(lines), warn(text)
 * The result is stored BEFORE the effects are applied, with a marker per effect: a repeated or resumed run only applies what is not marked,
 * so nothing is applied twice (and a crash in the middle does not lose the roll).
 */
import { shockingOutcome } from '../rules/shocking.mjs';
import { tr } from '../i18n.mjs';

export async function shockingFlow(env) {
    let result = env.stored();
    if (!result) {
        if (!env.offer()) return env.warn(tr('DH2.Shocking.NoOffer')), { status: 'refused' };
        const test = await env.resist();
        const outcome = shockingOutcome({ success: test.success, dof: test.dof });
        result = { opId: env.opId, weapon: env.weapon, roll: test.roll, target: test.target, success: !!test.success, dof: test.dof ?? 0, ...outcome, applied: { fatigue: outcome.fatigue === 0, stun: outcome.rounds === 0 }, corrected: false };
        await env.store(result);
    }
    return finish(env, result);
}

async function finish(env, result) {
    const source = { kind: 'weapon', label: env.weapon, ref: env.opId };
    if (!result.applied.fatigue) {
        await env.fatigue(result.fatigue);
        result = { ...result, applied: { ...result.applied, fatigue: true } };
        await env.store(result);
    }
    if (!result.applied.stun) {
        await env.stun(result.rounds, source);
        result = { ...result, applied: { ...result.applied, stun: true } };
        await env.store(result);
    }
    await env.tell(describe(result, env.targetName));
    return { status: 'done', result };
}

function describe(r, name) {
    const head = tr('DH2.Shocking.Roll', { name, roll: r.roll, target: r.target });
    if (r.resisted) return [head, tr('DH2.Shocking.Resisted', { name })];
    return [head, tr('DH2.Shocking.Failed', { name, rounds: r.rounds })];
}

/**
 * GM correction: sets the fatigue (0/1) and the stun rounds of the stored result by hand. The effects of the first result are replaced
 * (the old Stunned of this operation is removed, the fatigue difference is given back or added).
 * env: opId, weapon, stored(), store(), fatigueBy(delta), replaceStun(rounds, source), tell(), warn(), isGM()
 */
export async function shockingCorrectFlow(env, { fatigue, rounds }) {
    if (!env.isGM()) return env.warn(tr('DH2.Shocking.GMOnly')), { status: 'refused' };
    const prev = env.stored();
    if (!prev) return env.warn(tr('DH2.Shocking.NothingToCorrect')), { status: 'refused' };
    const f = Number(fatigue);
    const r = Number(rounds);
    if (![0, 1].includes(f) || !Number.isInteger(r) || r < 0 || r > 99) return env.warn(tr('DH2.Shocking.BadCorrection')), { status: 'refused' };
    const had = prev.applied.fatigue ? prev.fatigue : 0;
    if (f !== had) await env.fatigueBy(f - had);
    if (r !== (prev.applied.stun ? prev.rounds : 0)) await env.replaceStun(r, { kind: 'weapon', label: env.weapon, ref: env.opId });
    const next = { ...prev, fatigue: f, rounds: r, resisted: f === 0 && r === 0, applied: { fatigue: true, stun: true }, corrected: true };
    await env.store(next);
    await env.tell([tr('DH2.Shocking.Corrected', { name: env.targetName, fatigue: f, rounds: r })]);
    return { status: 'done', result: next };
}
