/**
 * A group test: every chosen character rolls one test against the same test and modifier (no Foundry code: `env` is injected).
 * env:
 *   isGM()
 *   targetOf(actor, test) → {base, label} | null     value of the test for this character (null: character cannot take it)
 *   roll(actor, target)   → {roll, success, dos, dof}  one ordinary check
 *   post(card)            posts the result card
 *   notify(key)
 */
import { clampModifier, parseTest, summarise, targetNumber } from '../rules/party.mjs';

export async function groupRollFlow(env, { actors, test, modifier = 0 }) {
    if (!env.isGM()) {
        env.notify('GMOnly');
        return { ok: false, status: 'gmOnly' };
    }
    const parsed = parseTest(test);
    if (!parsed) {
        env.notify('NoTest');
        return { ok: false, status: 'noTest' };
    }
    if (!actors?.length) {
        env.notify('NoActors');
        return { ok: false, status: 'noActors' };
    }
    const mod = clampModifier(modifier);
    const rows = [];
    const skipped = [];
    let label = '';
    for (const actor of actors) {
        const found = env.targetOf(actor, parsed);
        const target = found ? targetNumber(found.base, mod) : null;
        if (target === null) {
            skipped.push(actor.name);
            continue;
        }
        label = found.label;
        const result = await env.roll(actor, target);
        rows.push({ actorId: actor.id, name: actor.name, target, roll: result.roll, rollTotal: result.roll?.total ?? null, success: !!result.success, dos: result.dos ?? 0, dof: result.dof ?? 0 });
    }
    if (!rows.length) {
        env.notify('NoneRolled');
        return { ok: false, status: 'noneRolled', skipped };
    }
    const summary = summarise(rows);
    await env.post({ label, modifier: mod, rows, skipped, summary });
    return { ok: true, status: 'done', rows, skipped, summary };
}
