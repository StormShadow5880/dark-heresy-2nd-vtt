/**
 * Install and remove weapon modifications on the sheet (rules/weapon-mod-install.mjs does the planning, this file applies it).
 * A modification moves from the inventory INTO the weapon and switched on (so its effect counts), or back out switched off.
 */
import { checkFit, chance, selfFit, selfRemove, slots, testModifier, isSight } from '../rules/weapon-mod-rules.mjs';
import { activate as activateState, deactivate as deactivateState, initial as initialState, refill as refillState } from '../rules/weapon-mod-state.mjs';
import { chargesOf, describe, effectsOf, getDefaults } from '../rules/weapon-mod-model.mjs';
import { chooseSkill } from '../ui/skill-choice.mjs';
import { toRuleDegrees } from '../rules/degrees.mjs';
import { canInstall, nestedData, quantityAfter, returnedData, stackFor } from '../rules/weapon-mod-install.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();

const installed = (weapon) => [...(weapon.items ?? [])].filter((i) => i.type === 'weaponModification');
const inventoryMods = (actor) => actor.items.filter((i) => i.type === 'weaponModification' && !i.isNestedItem?.());

export async function installMod(actor, weapon, modId, { external = false } = {}) {
    const mod = actor.items.get(modId);
    const verdict = canInstall({ weapon: { name: weapon.name, containerTypes: weapon.system.containerTypes }, mod: mod && { name: mod.name, type: mod.type }, installedNames: installed(weapon).map((i) => i.name) });
    if (!verdict.ok) { ui.notifications.warn(verdict.reason); return false; }
    // every way in (self, external, dealer) passes the same rules: compatibility, exclusions, slots; only the test is skipped
    const fit = checkFit({ weapon: weaponOf(weapon), mod: modOf(mod), installed: installed(weapon).map((i) => i.name) });
    if (!fit.ok) { ui.notifications.warn(fit.reason); return false; }
    const data = nestedData(mod.toObject());
    await weapon.createNestedDocuments([data]);
    const left = quantityAfter(mod.system.quantity);
    if (left > 0) await mod.update({ 'system.quantity': left });
    else await mod.delete();
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${esc(actor.name)}</strong>: ${esc(mod.name)} installed in the ${esc(weapon.name)}${external ? ' (external assembly: no test, no payment here)' : ''}.</p>` });
    return true;
}

export async function removeMod(actor, weapon, nestedId, { external = false, destroy = false } = {}) {
    const nested = weapon.items.get(nestedId);
    if (!nested) return false;
    const back = returnedData(nested.toObject());
    const name = nested.name;
    // delete first, then give back: a double click can never produce two pieces (the second call finds nothing)
    await weapon.deleteNestedDocuments([nestedId]);
    if (!destroy) {
        const stack = stackFor(inventoryMods(actor), back);
        // one piece goes back: onto the stack of the same modification, else as its own entry (the modification exists once, never twice)
        if (stack) await stack.update({ 'system.quantity': (Math.trunc(Number(stack.system.quantity)) || 1) + 1 });
        else await actor.createEmbeddedDocuments('Item', [back]);
    }
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p><strong>${esc(actor.name)}</strong>: ${esc(name)} ${destroy ? 'destroyed while removing it from' : 'removed from'} the ${esc(weapon.name)}${external ? ' (external disassembly: no test)' : ''}.</p>` });
    return true;
}

/** Activates or deactivates a modification with charges / an active mode (Tox Dispenser, Warpleech Canister); the state is a flag on the installed item */
export async function toggleActive(actor, weapon, nestedId) {
    const nested = weapon.items.get(nestedId);
    const def = nested && chargesOf(effectsOf(nested, getDefaults()));
    if (!def) return false;
    const cur = nested.getFlag('dark-heresy-2nd', 'modState') ?? initialState(def.max);
    const r = cur.active ? deactivateState(cur, def) : activateState(cur, def);
    if (!r.ok) { ui.notifications.warn(r.reason); return false; }
    await nested.setFlag('dark-heresy-2nd', 'modState', r.state);
    await log(actor, `<p><strong>${esc(actor.name)}</strong>: ${esc(nested.name)} of the ${esc(weapon.name)} ${r.state.active ? 'activated' : 'deactivated'} (${r.state.charges}/${def.max}).</p>`);
    return true;
}

export async function refillMod(actor, weapon, nestedId) {
    const nested = weapon.items.get(nestedId);
    const def = nested && chargesOf(effectsOf(nested, getDefaults()));
    if (!def) return false;
    await nested.setFlag('dark-heresy-2nd', 'modState', refillState(def));
    await log(actor, `<p><strong>${esc(actor.name)}</strong>: ${esc(nested.name)} of the ${esc(weapon.name)} refilled (${def.max}/${def.max}).</p>`);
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


const log = (actor, html) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: html });
const specialsOf = (weapon) => [...(weapon.items ?? [])].filter((i) => i.type === 'attackSpecial');
const hasSpecial = (weapon, name) => specialsOf(weapon).some((i) => i.name.toLowerCase() === name);

/** The facts of the weapon that the rules need (class, type, rate of fire, Reliable / Unreliable as nested specials) */
const weaponOf = (weapon) => ({ ...weapon.system, special: { reliable: hasSpecial(weapon, 'reliable'), unreliable: hasSpecial(weapon, 'unreliable') } });
const modOf = (m) => ({ name: m.name, type: m.type });

/** One piece of the inventory stack is used up (destroyed) */
async function consume(mod) {
    const left = quantityAfter(mod.system.quantity);
    if (left > 0) await mod.update({ 'system.quantity': left });
    else await mod.delete();
}

/** Permanent damage of the weapon after a bad failure: Unreliable is added, or Reliable is taken away. The old state is kept in a flag. */
async function damageWeapon(weapon, change) {
    if (change === 'loseReliable') {
        const rel = specialsOf(weapon).find((i) => i.name.toLowerCase() === 'reliable');
        if (rel) await weapon.deleteNestedDocuments([rel.id]);
    } else if (change === 'unreliable') {
        const pack = game.packs.get('dark-heresy-2nd.attack-specials');
        const entry = pack && (await pack.getDocuments({ name: 'Unreliable' }))[0];
        if (entry) await weapon.createNestedDocuments([entry.toObject()]);
    }
    if (change) await weapon.setFlag('dark-heresy-2nd', 'modDamage', [...(weapon.getFlag('dark-heresy-2nd', 'modDamage') ?? []), change]);
}

const skillOf = (actor, key, spec) => { const s = actor.system.skills?.[key]; return spec ? s?.specialities?.[spec] : s; };

/** Shows the risks and the chance; true when the player goes on */
const confirm = (title, body, yes = 'Roll') => foundry.applications.api.DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title }, content: `<div class="wmods">${body}</div>`, yes: { label: yes, icon: 'fa-solid fa-dice-d20' }, no: { label: 'Cancel', icon: 'fa-solid fa-xmark' }, rejectClose: false, modal: false });

/** After the roll: the result is shown first, a Fate Point can still re-roll it, and only then are the consequences applied */
async function settle({ actor, text, ok, again, apply }) {
    const fate = Number(actor.system?.fate?.value) || 0;
    const buttons = [{ action: 'apply', label: 'Accept the result', icon: 'fa-solid fa-check', default: true }];
    if (!ok && fate > 0) buttons.push({ action: 'fate', label: 'Burn a Fate Point and re-roll', icon: 'fa-solid fa-fire' });
    const pick = await foundry.applications.api.DialogV2.wait({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Result' }, content: `<div class="wmods"><p>${esc(text)}</p></div>`, buttons, rejectClose: false, modal: false });
    if (pick === 'fate') { await actor.spendFate({ label: 'Re-roll (weapon modification)' }); return again(); }
    return apply();
}

/** Fits a modification itself: Trade (Armourer) with the availability modifier of the modification; the consequences come after the final result */
export async function selfInstall(actor, weapon, modId) {
    const mod = actor.items.get(modId);
    const fit = checkFit({ weapon: weaponOf(weapon), mod: mod && modOf(mod), installed: installed(weapon).map((i) => i.name) });
    if (!fit.ok) return ui.notifications.warn(fit.reason);
    const avail = testModifier(mod.system.availability);
    if (avail === null) return ui.notifications.warn(`${mod.name} has no known availability: use external assembly.`);
    const reliable = hasSpecial(weapon, 'reliable');
    const choice = await chooseSkill({ actor, availabilityModifier: avail, title: `Fit ${mod.name} yourself`, intro: `<p>Availability ${esc(mod.system.availability)}: ${avail >= 0 ? '+' : ''}${avail}.</p>
        <ul><li>Success: fitted.</li><li>1 degree of failure: <b>${esc(mod.name)} is destroyed</b>.</li><li>2 or more: destroyed, and ${reliable ? 'the weapon <b>loses Reliable</b>' : 'the weapon becomes <b>Unreliable</b>'}.</li></ul>${fit.unknownCompat ? '<p><em>Compatibility of this modification is not known to the rules: check it yourself.</em></p>' : ''}` });
    if (!choice) return;
    const run = () => actor.rollSkill(choice.key, choice.spec, {
        presetModifier: choice.modifier,
        onResult: ({ success, dof }) => guardOnce(`fit:${mod.uuid}`, async () => {
            const res = selfFit({ success, ruleDof: success ? 0 : toRuleDegrees(dof), weaponSpecial: { reliable, unreliable: hasSpecial(weapon, 'unreliable') } });
            await settle({
                actor, ok: success, text: res.text, again: run,
                apply: async () => {
                    if (res.fitted) return installMod(actor, weapon, modId);
                    await consume(mod);
                    await damageWeapon(weapon, res.weapon);
                    await log(actor, `<p><strong>${esc(actor.name)}</strong>: ${esc(res.text)} (${esc(mod.name)}, ${esc(weapon.name)})</p>`);
                },
            });
        }),
    });
    return run();
}

/** Takes it off itself: Tech-Use with the same modifier; success returns the parts, failure destroys them */
export async function selfUninstall(actor, weapon, nestedId) {
    const nested = weapon.items.get(nestedId);
    if (!nested) return;
    const avail = testModifier(nested.system.availability);
    if (avail === null) return ui.notifications.warn(`${nested.name} has no known availability: use external disassembly.`);
    const choice = await chooseSkill({ actor, availabilityModifier: avail, title: `Remove ${nested.name} yourself`, intro: `<p>Availability ${esc(nested.system.availability)}: ${avail >= 0 ? '+' : ''}${avail}.</p><ul><li>Success: the parts go back to the inventory.</li><li>Failure: the parts are <b>destroyed</b>.</li></ul>` });
    if (!choice) return;
    const run = () => actor.rollSkill(choice.key, choice.spec, {
        presetModifier: choice.modifier,
        onResult: ({ success }) => guardOnce(`unfit:${nested.uuid}`, async () => {
            const res = selfRemove({ success });
            await settle({ actor, ok: success, text: res.text, again: run, apply: () => removeMod(actor, weapon, nestedId, { destroy: res.destroyed }) });
        }),
    });
    return run();
}

/** Someone else did it (a character, a dealer): no test, no payment, no approval. Slots and compatibility still count. */
export async function externalInstall(actor, weapon, modId) {
    const mod = actor.items.get(modId);
    const fit = checkFit({ weapon: weaponOf(weapon), mod: mod && modOf(mod), installed: installed(weapon).map((i) => i.name) });
    if (!fit.ok) return ui.notifications.warn(fit.reason);
    const ok = await confirm('External assembly', EXTERNAL, 'Confirm');
    if (ok) await installMod(actor, weapon, modId, { external: true });
}
export async function externalUninstall(actor, weapon, nestedId) {
    const ok = await confirm('External disassembly', EXTERNAL, 'Confirm');
    if (ok) await removeMod(actor, weapon, nestedId, { external: true });
}
const EXTERNAL = '<p>The modification was fitted or removed by another character or a specialist dealer. The required test or payment is handled outside this dialog.</p>';

/** one click, one action: the same action is not started twice */
const running = new Set();
async function guardOnce(key, fn) {
    if (running.has(key)) return;
    running.add(key);
    try { return await fn(); } finally { running.delete(key); }
}

const RULES = `<details class="wmods__rules"><summary>Weapon modifications: rules</summary>
<p>A weapon takes up to four modifications, at most one of them a sight.</p>
<p><b>Fitting:</b> a successful Trade (Armourer) test fits the modification. On a failure the parts are lost. From two degrees of failure the weapon is damaged as well (Unreliable, or it loses Reliable).</p>
<p><b>Removing:</b> a successful Tech-Use test keeps the parts. On a failure they are destroyed.</p>
<p><b>External assembly:</b> choose this when another character or a dealer did the work.</p>
<p>The difficulty follows the availability of the modification.</p></details>`;

/** The dialog of a weapon: slots, installed modifications with their effects, compatible modifications of the inventory, three ways to fit, test or external removal. It opens again after an action. */
export async function manageMods(actor, weapon) {
    if (!(game.user.isGM || actor.isOwner)) return ui.notifications.warn('The Administratum denies your request: no permission.');
    const key = weapon.uuid ?? weapon.id;
    if (busy.has(key)) return;
    busy.add(key);
    let picked = null;
    try {
        const inst = installed(weapon);
        const names = inst.map((i) => i.name);
        const slot = slots(names);
        const wf = weaponOf(weapon);
        const avail = inventoryMods(actor);
        const trade = skillOf(actor, 'trade', 'armourer');
        const tech = skillOf(actor, 'techUse');
        const btn = (action, icon, text, title = '') => `<button type="button" class="dh-btn" data-wm="${esc(action)}" title="${esc(title)}"><i class="fa-solid ${icon}"></i><span>${esc(text)}</span></button>`;
        const odds = (sk, m) => { const mod = testModifier(m.system?.availability); return sk && mod !== null ? ` ${sk.current}${mod >= 0 ? '+' : ''}${mod} = ${chance({ skill: sk.current, modifier: mod }).percent}%` : ''; };
        const effect = (m) => { const list = effectsOf(m, getDefaults()); const auto = list.filter((e) => e.op !== 'manual').map(describe); const notes = list.filter((e) => e.op === 'manual').map(describe); return `<small class="wmods__fx">${auto.length ? `<b>Automatic:</b> ${esc(auto.join('; '))}. ` : ''}${notes.length ? `<i>Note:</i> ${esc(notes.join(' '))}` : ''}</small>`; };
        const modeBtns = (m) => { const def = chargesOf(effectsOf(m, getDefaults())); if (!def) return ''; const st = m.getFlag('dark-heresy-2nd', 'modState') ?? initialState(def.max); return `<small>${st.charges}/${def.max}${st.active ? ', active' : ''}</small>${btn(`ac:${m.id}`, 'fa-bolt', st.active ? 'Deactivate' : 'Activate', def.unit === 'activation' ? 'Uses one charge' : 'Uses one per round fired')}${btn(`rf:${m.id}`, 'fa-rotate', 'Refill')}`; };
        const instRows = inst.length ? inst.map((m) => `<div class="wmods__row"><span class="wmods__name">${esc(m.name)}${m.system?.equipped === false ? ' <small>(off)</small>' : ''}${effect(m)}</span><span class="wmods__acts">${modeBtns(m)}${btn(`tg:${m.id}`, 'fa-power-off', m.system?.equipped === false ? 'On' : 'Off')}${btn(`tu:${m.id}`, 'fa-screwdriver-wrench', 'Tech-Use', `Remove with a Tech-Use test:${odds(tech, m)}`)}${btn(`xu:${m.id}`, 'fa-handshake', 'External', 'Removed by someone else, no test')}</span></div>`).join('') : '<p class="wmods__none"><em>none</em></p>';
        const rows = avail.map((m) => {
            const fit = checkFit({ weapon: wf, mod: modOf(m), installed: names });
            return { m, fit };
        });
        const okRows = rows.filter((r) => r.fit.ok);
        const noRows = rows.filter((r) => !r.fit.ok);
        const invRows = okRows.length ? okRows.map(({ m, fit }) => `<div class="wmods__row"><span class="wmods__name">${esc(m.name)}${m.system?.quantity > 1 ? ` ×${m.system.quantity}` : ''}${effect(m)}${fit.unknownCompat ? '<small> (compatibility unknown)</small>' : ''}</span><span class="wmods__acts">${btn(`si:${m.id}`, 'fa-wrench', 'Fit', `Trade (Armourer) test:${odds(trade, m)}`)}${btn(`xi:${m.id}`, 'fa-handshake', 'External', 'Fitted by someone else, no test')}</span></div>`).join('') : '<p class="wmods__none"><em>none that fit</em></p>';
        const noFit = noRows.length ? `<details><summary>${noRows.length} that cannot be fitted</summary>${noRows.map(({ m, fit }) => `<p class="wmods__none">${esc(m.name)}: ${esc(fit.reason)}</p>`).join('')}</details>` : '';
        const content = `<div class="wmods">
            <h4>${esc(weapon.name)} <small>${slot.used}/${slot.max} slots${slot.sights ? `, ${slot.sights}/${slot.maxSights} sight` : ''}</small></h4>
            <h4>Installed</h4>${instRows}
            <h4>In the inventory</h4>${invRows}${noFit}
            ${RULES}
        </div>`;
        await foundry.applications.api.DialogV2.wait({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: `Modifications: ${weapon.name}` },
            position: { width: 540 },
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
    const [op, id] = picked.split(':');
    const ops = { si: selfInstall, xi: externalInstall, tu: selfUninstall, xu: externalUninstall, tg: toggleMod, ac: toggleActive, rf: refillMod };
    await guardOnce(`wm:${weapon.uuid}:${picked}`, () => ops[op]?.(actor, weapon, id));
    await manageMods(actor, weapon);
}
