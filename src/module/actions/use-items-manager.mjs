/**
 * Chirurgeon's Kit, Sacred Unguents and Emperor's Tarot on the sheet (rules/item-uses.mjs, rules/tarot.mjs plan; this file rolls, writes and tells).
 * Nothing is spent before the roll: closing the roll dialog costs nothing. A busy lock stops a second click while a step runs.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { ANOINT_FLAG, USES_FLAG, anoint, refill, spendUse, useRepeat, useSpec, usesLeft } from '../rules/item-uses.mjs';
import { TEST_MODIFIER, applyOutcome, canRead, evaluate, needsGmConfirm, sessionKey } from '../rules/tarot.mjs';
import { isExecutor } from './gm-executor.mjs';
import { pay } from './solar-pay.mjs';

const { DialogV2 } = foundry.applications.api;
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();
const now = () => Number(game.time?.worldTime) || 0;
const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });
const allowed = (actor) => game.user.isGM || actor?.isOwner;
const guard = async (key, fn) => { if (busy.has(key)) return; busy.add(key); try { return await fn(); } finally { busy.delete(key); } };

/* ---------- uses of the kit and the unguents ---------- */

export const usesText = (item) => { const spec = useSpec(item.name); return spec ? `${usesLeft(spec, item.getFlag(SYSTEM_ID, USES_FLAG))}/${spec.uses}` : ''; };

async function spendOne(item) {
    const spec = useSpec(item.name);
    const r = spendUse(spec, item.getFlag(SYSTEM_ID, USES_FLAG));
    if (r.ok) await item.setFlag(SYSTEM_ID, USES_FLAG, r.state);
    return r;
}

export async function useKit(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const spec = useSpec(item.name);
    if (usesLeft(spec, item.getFlag(SYSTEM_ID, USES_FLAG)) < 1) return ui.notifications.warn('No uses left: refill the kit.');
    await actor.rollSkill(spec.skill, undefined, { onResult: () => guard(`use:${item.uuid}`, async () => { await spendOne(item); await say(actor, `${actor.name}: one use of the ${item.name} is spent (${usesText(item)} left). A failed test costs the use too.`); }) });
}

export async function refillItem(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const spec = useSpec(item.name);
    const r = refill(spec, item.getFlag(SYSTEM_ID, USES_FLAG));
    if (!r.ok) return ui.notifications.warn(r.reason);
    await guard(`refill:${item.uuid}`, async () => {
        if (!(await pay(actor, r.price, `${item.name}: refill`))) return;
        await item.setFlag(SYSTEM_ID, USES_FLAG, r.state);
        await say(actor, `${actor.name} refills the ${item.name} (${r.price} Solar).`);
    });
}

/** Sacred Unguents: choose the object, roll Tech-Use +0, spend the use, anoint on success */
export async function anointObject(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const spec = useSpec(item.name);
    if (usesLeft(spec, item.getFlag(SYSTEM_ID, USES_FLAG)) < 1) return ui.notifications.warn('No uses left.');
    const objects = actor.items.filter((i) => i.id !== item.id && ['weapon', 'tool', 'gear', 'forceField', 'armour'].includes(i.type) && !i.isNestedItem?.());
    if (!objects.length) return ui.notifications.warn('There is nothing to anoint in the inventory.');
    const id = await DialogV2.prompt({
        window: { title: item.name },
        content: `<div class="form-group"><label>Imperial technical object, vehicle or weapon</label><select name="o">${objects.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select></div><p class="notes">One action. Tech (Engineering) +0. On a success the next failed test with this object can be repeated once; it ends after the repeat or after one day.</p>`,
        ok: { label: 'Anoint', callback: (e, b) => b.form.elements.o.value },
        rejectClose: false,
        modal: false,
    });
    const object = id ? actor.items.get(id) : null;
    if (!object) return;
    await actor.rollSkill(spec.skill, undefined, {
        onResult: ({ success }) => guard(`oil:${item.uuid}`, async () => {
            await spendOne(item);
            const effect = anoint({ success, now: now(), by: actor.name });
            if (effect) await object.setFlag(SYSTEM_ID, ANOINT_FLAG, effect);
            await say(actor, effect ? `${actor.name} anoints the ${object.name}: the next failed test with it may be repeated (one day).` : `${actor.name}'s anointing of the ${object.name} fails; the use is spent (${usesText(item)} left).`);
        }),
    });
}

export async function repeatAnointed(actor, object) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    await guard(`repeat:${object.uuid}`, async () => {
        const r = useRepeat(object.getFlag(SYSTEM_ID, ANOINT_FLAG), now());
        if (!r.ok) { await object.unsetFlag(SYSTEM_ID, ANOINT_FLAG); return ui.notifications.warn(r.reason); }
        await object.unsetFlag(SYSTEM_ID, ANOINT_FLAG);
        await say(actor, `${actor.name} repeats the failed test with the ${object.name} (the anointing is used up). Roll it again.`);
    });
}

/* ---------- Emperor's Tarot ---------- */

const TAROT = 'tarot';
const log = (html) => ChatMessage.create({ content: `<div class="dh-ui dh-card"><p>${html}</p></div>` });

async function writeFate(target, outcome, by) {
    const r = applyOutcome(target.system.fate, outcome);
    if (!r.changed) return { ...r };
    await target.update({ 'system.fate.value': r.value, 'system.fate.max': r.max });
    return r;
}

const tell = (target, outcome, before, after, by) => {
    const text = { gain: 'regenerates 1 Fate Point', loss: 'loses 1 Fate Point', burn: 'has 1 Fate Point burnt permanently', none: 'is not changed' }[outcome.kind];
    return log(`<b>Emperor’s Tarot</b> (${esc(by)}): ${esc(target.name)} ${text}${outcome.kind === 'none' ? '' : ` (${before.value}/${before.max} → ${after.value}/${after.max})`}.`);
};

/** Applies the outcome to the target: itself, or over the executor GM when the reader cannot write to it; a permanent burn is confirmed by the GM */
async function settle(target, outcome, by) {
    const before = { value: Number(target.system.fate.value) || 0, max: Number(target.system.fate.max) || 0 };
    if (needsGmConfirm(outcome) || !(game.user.isGM || target.isOwner)) {
        if (game.user.isGM) return confirmAndApply({ targetUuid: target.uuid, outcome, by });
        if (!game.users.activeGM) return ui.notifications.warn('No GM is online: the result must be applied by the GM later.');
        game.socket.emit(SOCKET, { type: 'tarot-apply', data: { targetUuid: target.uuid, outcome, by } });
        return ui.notifications.info(needsGmConfirm(outcome) ? 'The GM confirms the permanent change.' : 'The GM applies the result.');
    }
    const after = await writeFate(target, outcome, by);
    await tell(target, outcome, before, after, by);
}

async function confirmAndApply({ targetUuid, outcome, by }) {
    const target = await fromUuid(targetUuid);
    if (!target?.system?.fate) return;
    if (needsGmConfirm(outcome)) {
        const ok = await DialogV2.confirm({ window: { title: 'Emperor’s Tarot' }, content: `<p>${esc(by)} fumbled: <b>${esc(target.name)}</b> loses 1 Fate Point PERMANENTLY. Confirm?</p>`, rejectClose: false, modal: false });
        if (!ok) return;
    }
    const before = { value: Number(target.system.fate.value) || 0, max: Number(target.system.fate.max) || 0 };
    const after = await writeFate(target, outcome, by);
    await tell(target, outcome, before, after, by);
}

export async function readTarot(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const session = sessionKey(null);
    const used = actor.getFlag(SYSTEM_ID, TAROT)?.session ?? null;
    const choices = [actor, ...(canvas?.scene?.tokens ?? []).map((t) => t.actor).filter((a) => a && a !== actor)];
    const unique = [...new Map(choices.map((a) => [a.uuid, a])).values()];
    const picked = await DialogV2.prompt({
        window: { title: item.name },
        content: `<div class="form-group"><label>Willing target</label><select name="t">${unique.map((a, i) => `<option value="${i}">${esc(a.name)}${a === actor ? ' (yourself)' : ''}</option>`).join('')}</select></div><p class="notes">One hour. Once per session and reader. Discipline -10, no Fate Point to change the roll. +2 degrees or better regenerates 1 Fate Point, -2 or worse loses 1, a fumble burns 1 permanently (the GM confirms). You roll, the target bears the result.</p>`,
        ok: { label: 'Read', callback: (e, b) => Number(b.form.elements.t.value) },
        rejectClose: false,
        modal: false,
    });
    const target = picked == null ? null : unique[picked];
    if (!target?.system?.fate) return;
    const verdict = canRead({ used, session, targetMax: target.system.fate.max });
    if (!verdict.ok) return ui.notifications.warn(verdict.reason);
    await actor.rollCharacteristic('willpower', 'Emperor’s Tarot', {
        presetModifier: TEST_MODIFIER,
        onResult: (result) => guard(`tarot:${actor.uuid}`, async () => {
            if (actor.getFlag(SYSTEM_ID, TAROT)?.session === session) return; // a second card of the same roll
            await actor.setFlag(SYSTEM_ID, TAROT, { session, at: now(), item: item.name });
            await settle(target, evaluate(result), actor.name);
        }),
    });
}

/** GM: the reader may use the cards again (a new session, or a roll that has to be undone) */
export async function resetTarot(actor) {
    if (!game.user.isGM) return;
    await actor.unsetFlag(SYSTEM_ID, TAROT);
    await say(actor, `${actor.name} may read the Tarot again.`);
}

export const tarotUsed = (actor) => actor.getFlag(SYSTEM_ID, TAROT)?.session === sessionKey(null);

export function registerUseItemSockets() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'tarot-apply' && isExecutor()) confirmAndApply(data.data);
    });
}
