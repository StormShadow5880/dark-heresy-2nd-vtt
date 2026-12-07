/**
 * The turn start duty, the treatment of Bleeding and the putting out of Burning as flows without Foundry: everything from the outside comes in
 * through `env` (claims, dice, damage, action account, chat), so the logic can be tested with plain stand-ins.
 * The duty of one kind is done once per character and round (claim), however many effects of that kind exist.
 */
import { claim, isClaimed, tickTurn, turnDuties } from '../rules/conditions.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();

/**
 * env: round, subject (combatant id), conditions [{effectId,id,flag}], takeClaim(kind) -> bool (persistent, once),
 *      bleed(), burn(), loseTurn({stunned}), updateEffect(effectId, flag), removeEffect(effectId)
 */
export async function turnStartFlow(env) {
    const duties = turnDuties(env.conditions);
    const done = [];
    if (duties.bleed && (await env.takeClaim('bleed'))) {
        await env.bleed();
        done.push('bleed');
    }
    if (duties.burn && (await env.takeClaim('burn'))) {
        await env.burn();
        done.push('burn');
    }
    if (duties.stunned.length && (await env.takeClaim('stun'))) {
        let lost = false;
        for (const c of duties.stunned) {
            const t = tickTurn(c.flag);
            lost ||= t.lost;
            if (t.ended) await env.removeEffect(c.effectId);
            else if (t.lost) await env.updateEffect(c.effectId, t.flag);
        }
        await env.loseTurn({ lost });
        done.push('stun');
    }
    return done;
}

/** The claim store on one object ({ key: true }): get() and set(), kept in a flag of the combat */
export function claimStore({ get, set, round }) {
    return {
        peek: (kind, subject) => isClaimed(get(), kind, round, subject),
        async take(kind, subject) {
            const r = claim(get(), kind, round, subject);
            if (r.ok) await set(r.claims);
            return r.ok;
        },
    };
}

/**
 * A try at an end: Medicae (-10, free action) for Bleeding, Agility (-20, full action) for Burning. Once per round and character (claim),
 * protected against a double start. The attempt that is made counts, whatever the roll brings. Success ends ALL effects of that condition.
 * env: key, kind ('treat'|'extinguish'), actorName, conditions, round (null without combat), store {peek,take}, subject, charge(name)->bool,
 *      target(), roll(target)->{success,total}, endAll(id), tell(title, lines), warn(text)
 */
export async function tryEndFlow(env) {
    if (busy.has(env.key)) return { status: 'busy' };
    busy.add(env.key);
    try {
        const id = env.kind === 'treat' ? 'bleeding' : 'burning';
        if (!env.conditions.some((c) => c.id === id)) return env.warn(tr('DH2.Conditions.Try.None')), { status: 'refused' };
        const inCombat = env.round !== null && env.round !== undefined;
        if (inCombat && env.store.peek(env.kind, env.subject)) return env.warn(tr('DH2.Conditions.Try.Already')), { status: 'refused' };
        const target = env.target();
        if (!Number.isFinite(target)) return env.warn(tr('DH2.Conditions.Try.NoTarget', { name: env.actorName })), { status: 'refused' };
        if (env.kind === 'extinguish' && !(await env.charge(tr('DH2.Conditions.Try.ExtinguishAction')))) return { status: 'no-action' };
        if (inCombat && !(await env.store.take(env.kind, env.subject))) return env.warn(tr('DH2.Conditions.Try.Already')), { status: 'refused' };
        const check = await env.roll(target);
        const base = env.kind === 'treat' ? 'Treat' : 'Extinguish';
        const data = { name: env.actorName, roll: check.total, target };
        if (check.success) {
            await env.endAll(id);
            await env.tell(tr(`DH2.Conditions.${base}.SuccessTitle`, data), [tr(`DH2.Conditions.${base}.SuccessLine`, data)]);
            return { status: 'success' };
        }
        await env.tell(tr(`DH2.Conditions.${base}.FailTitle`, data), [tr(`DH2.Conditions.${base}.FailLine`, data)]);
        return { status: 'failure' };
    } finally {
        busy.delete(env.key);
    }
}
