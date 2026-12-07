/**
 * "Clear the jam" as a flow without Foundry: everything it needs from the outside comes in as `env`, so it can be tested with plain stand-ins.
 *  env: key, weaponName, actorName, usesAmmo, target (Ballistic Skill), getState(), setState(state), clearState(), loseAmmo(), now(),
 *       confirm({title, content}) -> bool, charge(name) -> bool (the action account), roll(target) -> {success, total}, tell(title, lines), warn(text)
 * The tried attempt costs the full action once (here), whatever the roll brings. Opening or cancelling the question costs nothing.
 * Result: { status: 'busy' | 'refused' | 'cancelled' | 'no-action' | 'success' | 'failure' }
 */
import { afterAttempt, canAttemptClear } from '../rules/weapon-trouble.mjs';
import { tr } from '../i18n.mjs';

const busy = new Set();

export async function clearJamFlow(env) {
    if (busy.has(env.key)) return { status: 'busy' };
    busy.add(env.key);
    try {
        const first = canAttemptClear(env.getState(), env.now());
        if (!first.ok) return env.warn(first.reason), { status: 'refused' };
        if (!Number.isFinite(env.target)) return env.warn(tr('DH2.WeaponTrouble.Clear.NoSkill', { name: env.actorName })), { status: 'refused' };
        const yes = await env.confirm({
            title: tr('DH2.WeaponTrouble.Clear.DialogTitle', { weapon: env.weaponName }),
            content: tr('DH2.WeaponTrouble.Clear.DialogBody', { target: env.target }),
        });
        if (!yes) return { status: 'cancelled' };
        // the question took time: look again, nobody else has cleared or tried meanwhile
        const state = env.getState();
        const again = canAttemptClear(state, env.now());
        if (!again.ok) return env.warn(again.reason), { status: 'refused' };
        if (!(await env.charge(tr('DH2.WeaponTrouble.Clear.ActionName', { weapon: env.weaponName })))) return { status: 'no-action' };
        const check = await env.roll(env.target);
        const line = { name: env.actorName, roll: check.total, target: env.target };
        if (check.success) {
            await env.clearState();
            if (env.usesAmmo) await env.loseAmmo();
            await env.tell(tr('DH2.WeaponTrouble.Clear.SuccessTitle', { weapon: env.weaponName }), [tr('DH2.WeaponTrouble.Clear.SuccessLine', line), tr('DH2.WeaponTrouble.Clear.SuccessNote')]);
            return { status: 'success' };
        }
        await env.setState(afterAttempt(state, { success: false, ...env.now() }));
        await env.tell(tr('DH2.WeaponTrouble.Clear.FailTitle', { weapon: env.weaponName }), [tr('DH2.WeaponTrouble.Clear.FailLine', line), tr('DH2.WeaponTrouble.Clear.FailNote')]);
        return { status: 'failure' };
    } finally {
        busy.delete(env.key);
    }
}
