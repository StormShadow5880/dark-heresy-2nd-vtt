/**
 * Inspire (rules/command-uses.mjs): a Full Action of the action list. A Challenging (+0) Command test; on a success the chosen followers
 * carry a flag that gives +10 on their next skill or characteristic test (attacks included). The test uses it up.
 * The flag is written by the GM client (a player may not own the followers).
 */
import { socialReach } from '../rules/halo-of-command.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { INSPIRE_MODIFIER, inspiredRecord } from '../rules/command-uses.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { guardAction } from './action-account.mjs';
import { chat, notify } from '../tactical/texts.mjs';

export const FLAG = 'inspired';
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export const inspiredOn = (actor) => !!actor?.getFlag?.(SYSTEM_ID, FLAG);
/** The test uses the bonus up (the owner of the actor rolls, so the owner may write the flag) */
export const consumeInspired = (actor) => (inspiredOn(actor) ? actor.unsetFlag(SYSTEM_ID, FLAG) : null);

async function grant({ actorUuids, by }) {
    for (const uuid of actorUuids) {
        const actor = await fromUuid(uuid);
        if (actor) await actor.setFlag(SYSTEM_ID, FLAG, inspiredRecord({ by, now: Number(game.time?.worldTime ?? 0) }));
    }
}

export async function startInspire(actor) {
    const others = [...new Map((canvas?.tokens?.placeables ?? []).filter((t) => t.actor && t.actor !== actor).map((t) => [t.actor.uuid, t.actor])).values()];
    if (!others.length) return notify.warn('Inspire: there is nobody on this scene to inspire.'), false;
    const picked = await foundry.applications.api.DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'], window: { title: 'Inspire' }, rejectClose: false, modal: false,
        content: `<p>Challenging (+0) Command test (Full Action). Reach: ${socialReach(talentsOf(actor.items), actor.characteristics?.fellowship?.bonus)} m (Fellowship Bonus × 10, × 100 with Halo of Command); the system does not check distances. Pick the followers; with a success each gets +10 on the next skill or characteristic test.</p>${others.map((a, i) => `<label><input type="checkbox" name="f${i}" value="${esc(a.uuid)}"> ${esc(a.name)}</label>`).join('')}`,
        ok: { label: 'Roll Command', callback: (event, button) => [...button.form.querySelectorAll('input:checked')].map((e) => e.value) },
    });
    if (!picked?.length) return false;
    if (!(await guardAction(actor, { name: 'Inspire', cost: 2 }))) return false;
    await actor.rollSkill('command', null, {
        presetModifier: INSPIRE_MODIFIER,
        onResult: async ({ success }) => {
            const names = (await Promise.all(picked.map((u) => fromUuid(u)))).map((a) => a?.name).filter(Boolean).join(', ');
            if (success) report({ actorUuids: picked, by: actor.name });
            await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Inspire</h3><p>${esc(success ? `${actor.name} inspires ${names}: +10 on the next skill or characteristic test of each.` : `${actor.name} fails to inspire ${names}.`)}</p></div>` });
        },
    });
    return true;
}

const report = (payload) => {
    if (isExecutor()) return grant(payload);
    if (!game.users.activeGM) return notify.warn('No GM is here to note the inspiration.');
    game.socket.emit(SOCKET, { type: 'inspire', ...payload });
};

export function registerInspire() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'inspire' && isExecutor()) grant(data).catch((e) => console.error('Dark Heresy 2e | inspire', e));
    });
}
