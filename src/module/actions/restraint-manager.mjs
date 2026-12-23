/** Manacles on the sheet (rules/restraints.mjs): bind hands or feet, open with the key, try to break free, damage them. State on the manacles item. */
import { SYSTEM_ID } from '../system-id.mjs';
import { BOND_FLAG, ESCAPES, ESCAPE_MODIFIER, bondOf, bondsOn, canBind, damageManacles, isManacles } from '../rules/restraints.mjs';
import { pickTarget } from './target-picker.mjs';

const { DialogV2 } = foundry.applications.api;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();
const say = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${esc(text)}</p>` });
const allowed = (actor) => game.user.isGM || actor?.isOwner;

/** Every actor that can carry manacles: world actors and the unlinked token actors of the scene */
function actorsAround() {
    const seen = new Map();
    for (const a of game.actors ?? []) seen.set(a.uuid, a);
    for (const t of canvas?.scene?.tokens ?? []) if (t.actor) seen.set(t.actor.uuid, t.actor);
    return [...seen.values()];
}

export const allManacles = () => actorsAround().flatMap((a) => a.items.filter((i) => isManacles(i.name)).map((i) => ({ uuid: i.uuid, name: i.name, bond: i.getFlag(SYSTEM_ID, BOND_FLAG) ?? null, item: i, holder: a })));

/** The bonds on an actor, for the sheet */
export const bondsOfActor = (actor) => bondsOn(allManacles(), actor.uuid).map((b) => ({ ...b, holder: allManacles().find((m) => m.uuid === b.itemUuid)?.holder?.name ?? '' }));

export async function bindManacles(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const bond = item.getFlag(SYSTEM_ID, BOND_FLAG);
    if (bond?.limb) return ui.notifications.warn('These manacles already hold somebody.');
    const target = await pickTarget({ title: 'Manacles: target', exclude: actor });
    if (!target) return;
    const choice = await DialogV2.prompt({
        window: { title: `Manacles: ${target.actor.name}` },
        content: `<div class="form-group"><label>Limbs</label><select name="limb"><option value="hands">Hands</option><option value="feet">Feet</option></select></div>
            <div class="form-group"><label><input type="checkbox" name="helpless" /> The target does not resist (stunned, incapacitated or unconscious)</label></div>
            <p class="notes">One action. Bound limbs are unusable. Key or code opens them; otherwise Dexterity (Lock Picking), Athletics (Might) or Tech (Security) at -30; self-liberation with disadvantage (the GM applies it).</p>`,
        ok: { label: 'Bind', callback: (e, b) => ({ limb: b.form.elements.limb.value, helpless: b.form.elements.helpless.checked }) },
        rejectClose: false,
        modal: false,
    });
    if (!choice) return;
    const key = item.uuid;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const other = bondsOn(allManacles(), target.actor.uuid);
        const verdict = canBind({ bond: item.getFlag(SYSTEM_ID, BOND_FLAG), limb: choice.limb, helpless: choice.helpless, other, targetUuid: target.actor.uuid });
        if (!verdict.ok) return ui.notifications.warn(verdict.reason);
        await item.setFlag(SYSTEM_ID, BOND_FLAG, bondOf({ limb: choice.limb, targetUuid: target.actor.uuid, targetName: target.actor.name, by: actor.name, at: Number(game.time?.worldTime) || 0 }));
        await say(actor, `${actor.name} binds the ${choice.limb} of ${target.actor.name} with manacles.`);
    } finally {
        busy.delete(key);
    }
}

async function free(actor, item, how) {
    const bond = item.getFlag(SYSTEM_ID, BOND_FLAG);
    if (!bond?.limb) return;
    await item.unsetFlag(SYSTEM_ID, BOND_FLAG);
    await say(actor, `${bond.targetName}: the ${bond.limb} are free (${how}).`);
}

/** Key or code: free, no test */
export async function openManacles(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    return free(actor, item, 'key or code');
}

/** Escape attempt of the bound one: the test of their own sheet at -30; success frees only THIS bond */
export async function escapeManacles(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const bond = item.getFlag(SYSTEM_ID, BOND_FLAG);
    if (!bond?.limb) return ui.notifications.warn('These manacles hold nobody.');
    const target = await fromUuid(bond.targetUuid);
    if (!target?.rollSkill) return ui.notifications.warn('The bound one is not around.');
    const method = await DialogV2.prompt({
        window: { title: `${target.name}: break free` },
        content: `<div class="form-group"><label>Test</label><select name="m">${ESCAPES.map((e) => `<option value="${e.id}">${esc(e.label)} (${ESCAPE_MODIFIER})</option>`).join('')}</select></div>
            <p class="notes">Freeing oneself is done with disadvantage: the GM applies it (the system has no equivalent). 10 damage destroy the manacles.</p>`,
        ok: { label: 'Roll', callback: (e, b) => b.form.elements.m.value },
        rejectClose: false,
        modal: false,
    });
    const esc1 = ESCAPES.find((e) => e.id === method);
    if (!esc1) return;
    await target.rollSkill(esc1.skill, undefined, { presetModifier: ESCAPE_MODIFIER, onResult: async ({ success }) => { if (success) await free(actor, item, esc1.label); } });
}

/** Damage to the manacles themselves: kept apart from the wounds of the target; 10 destroy them */
export async function damageManaclesDialog(actor, item) {
    if (!allowed(actor)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const bond = item.getFlag(SYSTEM_ID, BOND_FLAG);
    if (!bond?.limb) return ui.notifications.warn('These manacles hold nobody.');
    const amount = await DialogV2.prompt({
        window: { title: 'Damage to the manacles' },
        content: `<div class="form-group"><label>Damage (now ${Number(bond.damage) || 0} of 10)</label><input type="number" name="n" min="1" value="1" /></div>`,
        ok: { label: 'Apply', callback: (e, b) => Number(b.form.elements.n.value) },
        rejectClose: false,
        modal: false,
    });
    const r = damageManacles(bond, amount);
    if (!r.changed) return;
    if (r.destroyed) {
        await say(actor, `The manacles of ${bond.targetName} are destroyed.`);
        await item.delete();
    } else {
        await item.setFlag(SYSTEM_ID, BOND_FLAG, r.bond);
        await say(actor, `The manacles of ${bond.targetName} hold (${r.bond.damage} of 10 damage).`);
    }
}
