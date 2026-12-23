/**
 * Explosive Collar and Remote Detonator on the sheet (rules/explosive-collar.mjs): fit, try to remove, trigger, take the trigger back.
 * The trigger is ALWAYS confirmed by the GM (a player asks over the socket) and written as a death record that can be taken back (combat/death-service.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { COLLAR_FLAG, DETONATOR_FLAG, REMOVE_MODIFIER, canFit, fitted, isDetonator, planDetonation, removalResult, restoredDetonator, usedDetonator } from '../rules/explosive-collar.mjs';
import { isExecutor } from './gm-executor.mjs';
import { recordDeath, revokeDeath, tokenOf } from '../combat/death-service.mjs';
import { pickTarget } from './target-picker.mjs';

const { DialogV2 } = foundry.applications.api;
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();
const now = () => Number(game.time?.worldTime) || 0;
const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });
const gmNote = (html) => ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id), content: `<div class="dh-ui dh-card"><p>${html}</p></div>` });
const allowed = (actor) => game.user.isGM || actor?.isOwner;
const collarState = (item) => item.getFlag(SYSTEM_ID, COLLAR_FLAG) ?? null;
const detState = (item) => item.getFlag(SYSTEM_ID, DETONATOR_FLAG) ?? { collarUuid: null, used: false };

export async function fitCollar(actor, collar) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const detonators = actor.items.filter((i) => isDetonator(i.name) && !detState(i).collarUuid && !detState(i).used);
    const target = await pickTarget({ title: 'Explosive Collar: target', exclude: actor });
    if (!target) return;
    const ok = await DialogV2.confirm({
        window: { title: `Collar: ${target.actor.name}` },
        content: `<p>${esc(target.actor.name)} has been unconscious or incapacitated for at least one minute and the collar is fitted now.</p><p class="notes">The Remote Detonator that comes with it is linked to this collar.</p>`,
        rejectClose: false,
        modal: false,
    });
    const key = collar.uuid;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const verdict = canFit({ collar: collarState(collar), detonator: detonators[0] ? detState(detonators[0]) : null, targetUuid: target.actor.uuid, helplessMinute: !!ok });
        if (!verdict.ok) return ui.notifications.warn(verdict.reason);
        await collar.setFlag(SYSTEM_ID, COLLAR_FLAG, fitted({ targetUuid: target.actor.uuid, targetName: target.actor.name, detonatorUuid: detonators[0].uuid, at: now(), by: actor.name }));
        await detonators[0].setFlag(SYSTEM_ID, DETONATOR_FLAG, { collarUuid: collar.uuid, used: false });
        await say(actor, `${actor.name} fits an Explosive Collar to ${target.actor.name}.`);
    } finally {
        busy.delete(key);
    }
}

async function unlink(collar) {
    const st = collarState(collar);
    await collar.unsetFlag(SYSTEM_ID, COLLAR_FLAG);
    const det = st?.detonatorUuid ? await fromUuid(st.detonatorUuid) : null;
    if (det && !detState(det).used) await det.setFlag(SYSTEM_ID, DETONATOR_FLAG, { collarUuid: null, used: false });
}

/** Removal test: Tech (Engineering) -30 (Tech-Use of the sheet); a failure only asks the GM, it never kills by itself */
export async function removeCollar(actor, collar) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const st = collarState(collar);
    if (!st?.wornByUuid) return ui.notifications.warn('The collar is not worn.');
    const wearer = await fromUuid(st.wornByUuid);
    if (!wearer?.rollSkill) return ui.notifications.warn('The wearer is not around.');
    ui.notifications.info('Tech (Engineering) -30. Removing it oneself is done with disadvantage: the GM applies it.');
    await wearer.rollSkill('techUse', undefined, {
        presetModifier: REMOVE_MODIFIER,
        onResult: async ({ success }) => {
            const r = removalResult({ success });
            if (r.removed) { await unlink(collar); await say(actor, `The collar of ${st.wornByName} is removed.`); }
            else if (r.askGM) await gmNote(`<b>${esc(st.wornByName)}</b>: the removal of the explosive collar failed. Improper removal can set it off: the GM decides (trigger it with the detonator of ${esc(st.by)}).`);
        },
    });
}

/** The holder of the detonator asks; the GM confirms */
export async function triggerDetonator(actor, detonator) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const st = detState(detonator);
    if (!st.collarUuid) return ui.notifications.warn('This detonator is not linked to a collar.');
    if (st.used) return ui.notifications.warn('The detonator is already used.');
    const collar = await fromUuid(st.collarUuid);
    const wearer = collarState(collar ?? { getFlag: () => null })?.wornByName ?? '?';
    const ok = await DialogV2.confirm({ window: { title: 'Remote Detonator' }, content: `<p>Trigger the collar of <b>${esc(wearer)}</b>? The wearer dies at once, the GM confirms.</p>`, rejectClose: false, modal: false });
    if (!ok) return;
    if (game.user.isGM) return performDetonation(detonator.uuid, { confirmed: true });
    if (!game.users.activeGM) return ui.notifications.warn('No GM is online to confirm.');
    game.socket.emit(SOCKET, { type: 'collar-detonate', data: { detonatorUuid: detonator.uuid, by: game.user.name } });
    ui.notifications.info('The GM has been asked.');
}

/** GM side: confirm, then record the death once */
async function askAndDetonate({ detonatorUuid, by }) {
    const det = await fromUuid(detonatorUuid);
    const collar = det ? await fromUuid(detState(det).collarUuid) : null;
    const name = collar ? collarState(collar)?.wornByName : '?';
    const ok = await DialogV2.confirm({ window: { title: 'Explosive Collar' }, content: `<p><b>${esc(by)}</b> triggers the explosive collar of <b>${esc(name)}</b>.</p><p>Confirm? (Rules for saving the wearer, e.g. Fate Points, are yours to decide; the death can be taken back.)</p>`, rejectClose: false, modal: false });
    if (ok) await performDetonation(detonatorUuid, { confirmed: true });
}

export async function performDetonation(detonatorUuid, { confirmed = false } = {}) {
    if (!game.user.isGM) return;
    const key = `det:${detonatorUuid}`;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const det = await fromUuid(detonatorUuid);
        const collar = det ? await fromUuid(detState(det).collarUuid) : null;
        const plan = planDetonation({ collar: collar ? { ...collarState(collar), uuid: collar.uuid } : null, detonator: det ? detState(det) : null, confirmed });
        if (!plan.ok) return ui.notifications.warn(plan.reason);
        const wearer = await fromUuid(collarState(collar).wornByUuid);
        const tokenDoc = wearer ? tokenOf(wearer) : null;
        const eventId = `collar:${foundry.utils.randomID(8)}`;
        await det.setFlag(SYSTEM_ID, DETONATOR_FLAG, usedDetonator(detState(det), { eventId, at: now() }));
        if (tokenDoc) await recordDeath({ tokenUuid: tokenDoc.uuid, eventId, deathTrigger: 'effect', resolution: 'manual', force: true });
        else ui.notifications.warn(`No single token of ${wearer?.name ?? 'the wearer'} found: mark the death by hand.`);
        await ChatMessage.create({ content: `<div class="dh-ui dh-card"><p><b>${esc(collarState(collar).wornByName)}</b>: the explosive collar detonates.</p></div>` });
    } finally {
        busy.delete(key);
    }
}

/** GM: takes the trigger back (the death record is revoked, the defeated mark removed, the detonator can be used again) */
export async function takeBackDetonation(detonator) {
    if (!game.user.isGM) return ui.notifications.warn('Only the GM can take the trigger back.');
    const st = detState(detonator);
    if (!st.used || !st.eventId) return;
    const collar = await fromUuid(st.collarUuid);
    const wearer = collar ? await fromUuid(collarState(collar)?.wornByUuid) : null;
    const tokenDoc = wearer ? tokenOf(wearer) : null;
    if (tokenDoc) {
        await revokeDeath({ tokenUuid: tokenDoc.uuid, eventId: st.eventId });
        const id = CONFIG.specialStatusEffects?.DEFEATED;
        if (id && tokenDoc.actor?.statuses?.has(id)) await tokenDoc.actor.toggleStatusEffect(id, { active: false });
    }
    await detonator.setFlag(SYSTEM_ID, DETONATOR_FLAG, restoredDetonator(st));
    await ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id), content: '<p>The trigger of the explosive collar was taken back.</p>' });
}

export function registerCollarSocket() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'collar-detonate' && isExecutor()) askAndDetonate(data.data);
    });
}
