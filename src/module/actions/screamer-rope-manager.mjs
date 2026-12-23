/** Screamer (rules/screamer.mjs) and rope equipment (rules/rope-gear.mjs) on the sheet. State on the single item; time is the world time; a second click while a step runs is ignored. */
import { SYSTEM_ID } from '../system-id.mjs';
import { SCREAMER_FLAG, SETUP_MODIFIER, TRIGGERS, detect, disarmed, setup, triggered, normalize as screamState } from '../rules/screamer.mjs';
import { LINE, ROPE_FLAG, catchFall, endLift, releaseAnchor, rig, shoot, startLift, unrig } from '../rules/rope-gear.mjs';
import { pickTarget } from './target-picker.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const now = () => Number(game.time?.worldTime) || 0;
const allowed = (actor) => game.user.isGM || actor?.isOwner;
const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });
const gmOnly = (html) => ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id), content: `<div class="dh-ui dh-card"><p>${html}</p></div>` });
const alarm = (text) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">Alarm</div><h2 class="dh-card__name">${esc(text)}</h2><p>Long range.</p></div>` });
const busy = new Set();
const guard = async (key, fn) => { if (busy.has(key)) return; busy.add(key); try { return await fn(); } finally { busy.delete(key); } };
const deny = () => ui.notifications.warn('The Administratum denies your request: no permission.');

/* ---------- screamer ---------- */

export async function armScreamer(actor, item) {
    if (!allowed(actor)) return deny();
    if (screamState(item.getFlag(SYSTEM_ID, SCREAMER_FLAG)).status === 'armed') return ui.notifications.warn('The screamer is already armed.');
    const input = await DialogV2.prompt({
        window: { title: `${item.name}: set up` },
        content: `<div class="form-group"><label>Zone (your own or a neighbouring one)</label><input type="text" name="zone" /></div>
            <div class="form-group"><label>Watches for</label>${TRIGGERS.map((t) => `<label><input type="checkbox" name="t" value="${t}" ${t === 'movement' ? 'checked' : ''} /> ${t}</label>`).join(' ')}</div>
            <p class="notes">One action. Tech (Security) +20. A failure sounds the alarm at once. On a success each intruder rolls Stealth +0 in secret and loses the degrees of your set-up.</p>`,
        ok: { label: 'Roll', callback: (e, b) => ({ zone: b.form.elements.zone.value, triggers: [...b.form.querySelectorAll('input[name="t"]:checked')].map((x) => x.value) }) },
        rejectClose: false,
        modal: false,
    });
    if (!input) return;
    if (!input.triggers.length) return ui.notifications.warn('Choose at least one trigger.');
    await actor.rollSkill('security', undefined, {
        presetModifier: SETUP_MODIFIER,
        onResult: ({ success, dos }) => guard(`scream:${item.uuid}`, async () => {
            const r = setup({ state: item.getFlag(SYSTEM_ID, SCREAMER_FLAG), success, dos, zone: input.zone, triggers: input.triggers, now: now() });
            if (!r.ok) return ui.notifications.warn(r.reason);
            await item.setFlag(SYSTEM_ID, SCREAMER_FLAG, r.state);
            if (r.alarm) return alarm(`${item.name}: the set-up failed, the alarm sounds`);
            await say(actor, `${actor.name} arms the ${item.name}${r.state.zone ? ` (${r.state.zone})` : ''}.`);
            await gmOnly(`${esc(actor.name)}'s ${esc(item.name)} is armed: ${esc(r.state.zone || 'zone not named')}, ${r.state.triggers.join('/')}, ${r.state.degrees} degrees of set-up.`);
        }),
    });
}

/** Somebody enters the zone: a secret Stealth +0 for the intruder, the set-up degrees come off. Only the GM sees the numbers. */
export async function intrudeScreamer(actor, item) {
    if (!allowed(actor)) return deny();
    const state = screamState(item.getFlag(SYSTEM_ID, SCREAMER_FLAG));
    if (state.status !== 'armed') return ui.notifications.warn('The screamer is not armed.');
    const who = await pickTarget({ title: 'Who enters the zone?' });
    if (!who) return;
    const trigger = await DialogV2.prompt({
        window: { title: `${who.actor.name} enters` },
        content: `<div class="form-group"><label>What does it trigger?</label><select name="t">${state.triggers.concat(TRIGGERS.filter((t) => !state.triggers.includes(t))).map((t) => `<option value="${t}">${t}</option>`).join('')}</select></div>`,
        ok: { label: 'Roll in secret', callback: (e, b) => b.form.elements.t.value },
        rejectClose: false,
        modal: false,
    });
    if (!trigger) return;
    await guard(`scream:${item.uuid}`, async () => {
        const target = Number(who.actor.skills?.stealth?.current) || 0;
        const check = await who.actor.rollCheck(target, { show: false });
        const stealth = { success: !!check.success, dos: Number(check.dos) || 0, dof: Number(check.dof) || 0 };
        const r = detect({ state: item.getFlag(SYSTEM_ID, SCREAMER_FLAG), trigger, stealth });
        const line = r.ignored ? 'the trigger is not one the screamer watches' : `Stealth ${check.roll?.total} vs ${target}: ${stealth.success ? `${stealth.dos} degrees − ${state.degrees} = ${r.net}` : `failed (${stealth.dof} degrees)`} → ${r.detected ? 'DETECTED' : 'unnoticed'}`;
        await gmOnly(`<b>${esc(who.actor.name)}</b> enters the zone of ${esc(actor.name)}'s ${esc(item.name)} (${esc(trigger)}): ${esc(line)}.`);
        if (r.detected) {
            await item.setFlag(SYSTEM_ID, SCREAMER_FLAG, triggered(item.getFlag(SYSTEM_ID, SCREAMER_FLAG), now()));
            await alarm(`${item.name}: an intruder is detected`);
        }
    });
}

export async function disarmScreamer(actor, item) {
    if (!allowed(actor)) return deny();
    await item.setFlag(SYSTEM_ID, SCREAMER_FLAG, disarmed());
    await say(actor, `${actor.name} switches the ${item.name} off.`);
}

/* ---------- rope equipment ---------- */

const ropeState = (item) => item.getFlag(SYSTEM_ID, ROPE_FLAG);

export async function rigHarness(actor, item) {
    if (!allowed(actor)) return deny();
    const input = await DialogV2.prompt({
        window: { title: `${item.name}: rig` },
        content: '<div class="form-group"><label>Anchor</label><input type="text" name="a" /></div><div class="form-group"><label>Secured load (one medium creature or object)</label><input type="text" name="l" /></div><p class="notes">One action. 50 m of line. It brakes a fall that is too fast.</p>',
        ok: { label: 'Rig', callback: (e, b) => ({ anchor: b.form.elements.a.value, load: b.form.elements.l.value }) },
        rejectClose: false,
        modal: false,
    });
    if (!input) return;
    await guard(`rope:${item.uuid}`, async () => {
        const r = rig(ropeState(item), { ...input, now: now() });
        if (!r.ok) return ui.notifications.warn(r.reason);
        await item.setFlag(SYSTEM_ID, ROPE_FLAG, r.state);
        await say(actor, `${actor.name} rigs the ${item.name}: ${r.state.rig.load} on ${r.state.rig.anchor}.`);
    });
}

export async function unrigHarness(actor, item) {
    if (!allowed(actor)) return deny();
    await item.setFlag(SYSTEM_ID, ROPE_FLAG, unrig(ropeState(item)));
    await say(actor, `${actor.name} takes the ${item.name} down.`);
}

export async function fallIntoLine(actor, item) {
    if (!allowed(actor)) return deny();
    const metres = await DialogV2.prompt({
        window: { title: `${item.name}: a fall` },
        content: '<div class="form-group"><label>Height of the fall (metres)</label><input type="number" name="m" min="1" value="10" /></div>',
        ok: { label: 'Fall', callback: (e, b) => Number(b.form.elements.m.value) },
        rejectClose: false,
        modal: false,
    });
    if (!metres) return;
    const r = catchFall(ropeState(item), metres);
    if (!r.ok) return ui.notifications.warn(r.reason);
    const st = ropeState(item).rig;
    await say(actor, r.braked ? `The ${item.name} brakes the fall of ${st.load} (${metres} m): no fall damage.` : `The line of the ${item.name} ends after ${LINE} m: ${r.unbrakedMetres} m are not braked, the GM decides.`);
}

/** The shot: Ranged (Pistols) +20; the grapnel holds only after a success */
export async function shootGrapnel(actor, item) {
    if (!allowed(actor)) return deny();
    if (ropeState(item)?.anchor) return ui.notifications.warn('The grapnel is already anchored.');
    const height = await DialogV2.prompt({
        window: { title: `${item.name}: shoot` },
        content: `<div class="form-group"><label>Target height (metres, at most ${LINE})</label><input type="number" name="h" min="1" max="${LINE}" value="10" /></div><p class="notes">One action, Ballistic Skill +20, range ${LINE} m.</p>`,
        ok: { label: 'Shoot', callback: (e, b) => Number(b.form.elements.h.value) },
        rejectClose: false,
        modal: false,
    });
    if (!height) return;
    await actor.rollCharacteristic('ballisticSkill', item.name, {
        presetModifier: 20,
        onResult: ({ success }) => guard(`rope:${item.uuid}`, async () => {
            const r = shoot(ropeState(item), { success, height, now: now() });
            if (!r.ok) return ui.notifications.warn(r.reason);
            if (!r.anchored) return say(actor, `${actor.name}'s grapnel misses: nothing holds.`);
            await item.setFlag(SYSTEM_ID, ROPE_FLAG, r.state);
            await say(actor, `${actor.name}'s grapnel holds, ${r.state.anchor.height} m up.`);
        }),
    });
}

export async function liftWithGrapnel(actor, item) {
    if (!allowed(actor)) return deny();
    const loads = await DialogV2.prompt({
        window: { title: `${item.name}: lift` },
        content: '<div class="form-group"><label>Load 1</label><input type="text" name="a" /></div><div class="form-group"><label>Load 2 (optional)</label><input type="text" name="b" /></div><p class="notes">Up to two medium creatures or objects, 5 m per round, up to the target height.</p>',
        ok: { label: 'Lift', callback: (e, b) => [b.form.elements.a.value, b.form.elements.b.value] },
        rejectClose: false,
        modal: false,
    });
    if (!loads) return;
    await guard(`rope:${item.uuid}`, async () => {
        const r = startLift(ropeState(item), { loads, now: now() });
        if (!r.ok) return ui.notifications.warn(r.reason);
        await item.setFlag(SYSTEM_ID, ROPE_FLAG, r.state);
        await say(actor, `${actor.name} starts the winch: ${r.state.lift.loads.join(' and ')} go up, 5 m per round.`);
    });
}

export async function endGrapnelLift(actor, item) {
    if (!allowed(actor)) return deny();
    await item.setFlag(SYSTEM_ID, ROPE_FLAG, endLift(ropeState(item)));
    await say(actor, `${actor.name} stops the winch.`);
}

export async function cutGrapnel(actor, item) {
    if (!allowed(actor)) return deny();
    await item.setFlag(SYSTEM_ID, ROPE_FLAG, releaseAnchor(ropeState(item)));
    await say(actor, `${actor.name} lets the grapnel go.`);
}
