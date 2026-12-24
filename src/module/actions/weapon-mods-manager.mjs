/**
 * Install and remove weapon modifications on the sheet (rules/weapon-mod-install.mjs does the planning, this file applies it).
 * A modification moves from the inventory INTO the weapon and switched on (so its effect counts), or back out switched off.
 */
import { canInstall, nestedData, quantityAfter, returnedData, stackFor } from '../rules/weapon-mod-install.mjs';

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
    const back = returnedData(nested.toObject());
    const stack = stackFor(inventoryMods(actor), back);
    // one piece goes back: onto the stack of the same modification, else as its own entry (the modification exists once, never twice)
    if (stack) await stack.update({ 'system.quantity': (Math.trunc(Number(stack.system.quantity)) || 1) + 1 });
    else await actor.createEmbeddedDocuments('Item', [back]);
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

/** The dialog of a weapon: one row per modification with its buttons on the right (installed: switch on/off, remove; inventory: install). The dialog opens again after an action. */
export async function manageMods(actor, weapon) {
    if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const key = weapon.uuid ?? weapon.id;
    if (busy.has(key)) return;
    busy.add(key);
    let picked = null;
    try {
        const inst = installed(weapon);
        const avail = inventoryMods(actor);
        const btn = (action, icon, text) => `<button type="button" class="dh-btn" data-wm="${esc(action)}"><i class="fa-solid ${icon}"></i><span>${esc(text)}</span></button>`;
        const rows = (items, buttons) => (items.length
            ? items.map((m) => `<div class="wmods__row"><span class="wmods__name">${esc(m.name)}${m.system?.equipped === false ? ' <small>(off)</small>' : ''}</span><span class="wmods__acts">${buttons(m)}</span></div>`).join('')
            : '<p class="wmods__none"><em>none</em></p>');
        const content = `<div class="wmods">
            <h4>Installed</h4>
            ${rows(inst, (m) => btn(`tg:${m.id}`, 'fa-power-off', m.system?.equipped === false ? 'Switch on' : 'Switch off') + btn(`rm:${m.id}`, 'fa-minus', 'Remove'))}
            <h4>In the inventory</h4>
            ${rows(avail, (m) => btn(`add:${m.id}`, 'fa-plus', 'Install'))}
            ${avail.length || inst.length ? '' : '<p>No weapon modifications here yet: add them to the inventory first.</p>'}
            <p class="wmods__hint">Install moves it into the weapon, switched on. A switched-off modification does not count. Remove takes it out again.</p>
        </div>`;
        await foundry.applications.api.DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: `Modifications: ${weapon.name}` },
            position: { width: 460 },
            content,
            buttons: [{ action: 'close', label: 'Close', icon: 'fa-solid fa-xmark', default: true, callback: () => 'close' }],
            render: (event, dialog) => {
                dialog.element.querySelectorAll('[data-wm]').forEach((b) => b.addEventListener('click', () => { picked = b.dataset.wm; dialog.close(); }));
            },
            rejectClose: false,
            modal: false,
        });
    } finally {
        busy.delete(key);
    }
    if (!picked) return;
    if (picked.startsWith('add:')) await installMod(actor, weapon, picked.slice(4));
    else if (picked.startsWith('rm:')) await removeMod(actor, weapon, picked.slice(3));
    else if (picked.startsWith('tg:')) await toggleMod(actor, weapon, picked.slice(3));
    await manageMods(actor, weapon);
}
