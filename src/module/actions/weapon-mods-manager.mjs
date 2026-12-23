/**
 * Install and remove weapon modifications on the sheet (rules/weapon-mod-install.mjs does the planning, this file applies it).
 * A modification moves from the inventory INTO the weapon and switched on (so its effect counts), or back out switched off.
 */
import { canInstall, nestedData, quantityAfter, returnedData } from '../rules/weapon-mod-install.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();

const installed = (weapon) => [...(weapon.items ?? [])].filter((i) => i.type === 'weaponModification');
const inventoryMods = (actor) => actor.items.filter((i) => i.type === 'weaponModification' && !i.isNestedItem?.());

export async function installMod(actor, weapon, modId) {
    const mod = actor.items.get(modId);
    const verdict = canInstall({ weapon: { name: weapon.name, containerTypes: weapon.system.containerTypes }, mod: mod && { name: mod.name, type: mod.type }, installedNames: installed(weapon).map((i) => i.name) });
    if (!verdict.ok) { ui.notifications.warn(verdict.reason); return false; }
    const data = nestedData(mod.toObject());
    await weapon.createNestedDocuments([data]);
    const left = quantityAfter(mod.system.quantity);
    if (left > 0) await mod.update({ 'system.quantity': left });
    else await mod.delete();
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${esc(actor.name)}</strong>: ${esc(mod.name)} installed in the ${esc(weapon.name)}.</p>` });
    return true;
}

export async function removeMod(actor, weapon, nestedId) {
    const nested = weapon.items.get(nestedId);
    if (!nested) return false;
    await actor.createEmbeddedDocuments('Item', [returnedData(nested.toObject())]);
    await weapon.deleteNestedDocuments([nestedId]);
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${esc(actor.name)}</strong>: ${esc(nested.name)} removed from the ${esc(weapon.name)}.</p>` });
    return true;
}

/** Switches an installed modification on or off (its effect counts only while it is on) */
export async function toggleMod(actor, weapon, nestedId) {
    const nested = weapon.items.get(nestedId);
    if (!nested) return false;
    const on = nested.system?.equipped === false;
    await nested.update({ 'system.equipped': on });
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${esc(actor.name)}</strong>: ${esc(nested.name)} of the ${esc(weapon.name)} switched ${on ? 'on' : 'off'}.</p>` });
    return true;
}

/** The dialog of a weapon: installed modifications (remove / switch) and the ones of the inventory (install) */
export async function manageMods(actor, weapon) {
    if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const key = weapon.uuid ?? weapon.id;
    if (busy.has(key)) return;
    busy.add(key);
    try {
        const inst = installed(weapon);
        const avail = inventoryMods(actor);
        const buttons = [
            ...avail.map((m) => ({ action: `add:${m.id}`, icon: 'fa-solid fa-plus', label: `Install ${m.name}` })),
            ...inst.map((m) => ({ action: `tg:${m.id}`, icon: 'fa-solid fa-power-off', label: `${m.system?.equipped === false ? 'Switch on' : 'Switch off'} ${m.name}` })),
            ...inst.map((m) => ({ action: `rm:${m.id}`, icon: 'fa-solid fa-minus', label: `Remove ${m.name}` })),
            { action: 'close', label: 'Close', default: true },
        ];
        const list = (items) => (items.length ? `<ul>${items.map((m) => `<li>${esc(m.name)}${m.system?.equipped === false ? ' (off)' : ''}</li>`).join('')}</ul>` : '<p><em>none</em></p>');
        const choice = await foundry.applications.api.DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: `Modifications: ${weapon.name}` },
            content: `<p>Installed:</p>${list(inst)}<p>In the inventory (Install moves it into the weapon, switched on; Remove takes it out again):</p>${list(avail)}${avail.length || inst.length ? '' : '<p>No weapon modification in the inventory. Buy one in the Manufactorum.</p>'}`,
            buttons,
            rejectClose: false,
            modal: false,
        });
        if (!choice || choice === 'close') return;
        if (choice.startsWith('add:')) return installMod(actor, weapon, choice.slice(4));
        if (choice.startsWith('rm:')) return removeMod(actor, weapon, choice.slice(3));
        if (choice.startsWith('tg:')) return toggleMod(actor, weapon, choice.slice(3));
    } finally {
        busy.delete(key);
    }
}
