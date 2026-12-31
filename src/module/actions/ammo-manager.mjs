/**
 * Magazines in the inventory, loading and unloading (rules/ammo-model.mjs does the planning, this file applies it).
 * A magazine is an ammunition item of the character. Loading moves it INTO the weapon (as the nested ammunition item that already
 * carries the effects) and moves the loaded magazine back with its remaining rounds: every magazine exists exactly once.
 */
import { isUsable, stateOf } from '../rules/loot/condition.mjs';
import { tr } from '../i18n.mjs';
import { compatibility, planLoad, planUnload, reserveFor, roundsOf } from '../rules/ammo-model.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { reloadCost } from '../rules/action-offers.mjs';
import { costLabel } from '../rules/action-account.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { SUPPLY_FLAG, ammoOptions, isStack, planRefill, planReturn, stackFits, supplyView } from '../rules/ammo-supply.mjs';

import { effectsOfWeapon, scaled } from '../rules/weapon-mod-model.mjs';
const clipMaxOf = (base, item) => scaled(effectsOfWeapon(item), 'clip', base);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();

const weaponOf = (item) => ({
    name: item.name,
    type: item.system.type,
    clipValue: Number(item.system.clip?.value ?? 0),
    clipMax: clipMaxOf(Number(item.system.clip?.max ?? 0), item),
    loaded: (() => {
        const a = item.items?.find((i) => i.isAmmunition);
        return a ? { name: a.name, id: a.id } : null;
    })(),
});

const magOf = (item) => ({
    id: item.id,
    name: item.name,
    rounds: item.system.rounds,
    capacity: item.system.capacity,
    compat: item.system.compat,
});

/** Magazines of the inventory (ammunition items that are not nested in a weapon) */
export const inventoryMagazines = (actor) => actor.items.filter((i) => i.type === 'ammunition' && !i.isNestedItem?.() && !isStack(i));

/** Stocks of rounds of the inventory (bought ammunition, rules/ammo-supply.mjs) */
export const stacksOf = (actor) => actor.items.filter((i) => i.type === 'ammunition' && !i.isNestedItem?.() && isStack(i));

/** The stack that is assigned to a weapon (or null: none, or it is gone) */
export function supplyOf(actor, weaponItem) {
    const id = weaponItem?.getFlag?.(SYSTEM_ID, SUPPLY_FLAG);
    const stack = id ? actor.items.get(id) : null;
    return stack && isStack(stack) ? stack : null;
}

/** Loaded ammunition, rounds and reserve of a weapon for the sheet */
export function ammoView(actor, weaponItem) {
    if (!weaponItem?.usesAmmo) return null;
    const w = weaponOf(weaponItem);
    const reserve = reserveFor(w, inventoryMagazines(actor).map(magOf));
    const stack = supplyOf(actor, weaponItem);
    const supply = supplyView({ weapon: w, stack });
    return {
        loaded: w.loaded?.name ?? 'Standard', rounds: w.clipValue, max: w.clipMax,
        reserveCount: reserve.count + (supply ? 1 : 0), reserveRounds: reserve.rounds + (supply?.fits ? supply.stock : 0),
        supply,
        options: ammoOptions({ weapon: w, loadedName: w.loaded?.name ?? null, supply: stack, stacks: stacksOf(actor).map((x) => ({ id: x.id, name: x.name, system: x.system })), mags: inventoryMagazines(actor).map(magOf) }),
    };
}

async function createReturned(actor, weaponItem, returned, source) {
    const data = source ? source.toObject() : { name: returned.name, type: 'ammunition', img: 'systems/dark-heresy-2nd/icons/items/ammo/ammo_06.PNG', system: { weapon_type: weaponItem.name, compat: { types: [], names: [weaponItem.name], nameIncludes: [] }, effects: [] } };
    delete data._id;
    data.system = { ...data.system, rounds: returned.rounds, capacity: returned.capacity };
    await actor.createEmbeddedDocuments('Item', [data]);
}

/** Loads a magazine of the inventory into the weapon (or unloads when `magId` is null) */
export async function loadMagazine(actor, weaponItem, magId) {
    const key = weaponItem.uuid ?? weaponItem.id;
    if (busy.has(key)) return { ok: false, reason: 'busy' };
    busy.add(key);
    try {
        if (!(game.user.isGM || actor.isOwner)) return { ok: false, reason: 'The Administratum denies your request: no permission.' };
        const w = weaponOf(weaponItem);
        const loadedItem = weaponItem.items.find((i) => i.isAmmunition);
        let plan;
        let mag = null;
        if (magId) {
            mag = actor.items.get(magId);
            if (!mag || mag.type !== 'ammunition') return { ok: false, reason: 'The magazine is not in the inventory any more.' };
            plan = planLoad(w, magOf(mag));
        } else {
            plan = planUnload(w);
        }
        if (!plan.ok) {
            ui.notifications.warn(plan.error);
            return { ok: false, reason: plan.error };
        }
        // 1. the loaded magazine leaves the weapon (its data is kept for the inventory)
        if (loadedItem) await weaponItem.deleteNestedDocuments([loadedItem.id]);
        // 2. the new magazine moves in
        if (mag) {
            const data = mag.toObject();
            await weaponItem.createNestedDocuments([data]);
            await mag.delete();
        }
        await weaponItem.update({ 'system.clip.value': plan.weaponClip });
        // 3. what was loaded goes back
        if (plan.returned) await createReturned(actor, weaponItem, plan.returned, loadedItem);
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({ actor }),
            content: `<p><strong>${esc(actor.name)}</strong> (${esc(weaponItem.name)}): ${plan.notes.map(esc).join('; ')}.${weaponItem.system.reload ? ` Reload: ${esc(weaponItem.system.reload)}${hasTalent(talentsOf(actor.items), 'Rapid Reload') ? ` (Rapid Reload: ${costLabel(reloadCost({ text: weaponItem.system.reload, rapid: true }))})` : ''}.` : ''}</p>`,
        });
        return { ok: true, plan };
    } finally {
        busy.delete(key);
    }
}

/** The reload dialog: the compatible magazines, with reasons for the others */
export async function reloadWeapon(actor, weaponItem) {
    const w = weaponOf(weaponItem);
    const mags = inventoryMagazines(actor);
    // damaged or destroyed ammunition cannot be loaded (house rule)
    const rows = mags.map((m) => ({ m, fit: isUsable(m) ? compatibility(w, magOf(m)) : { ok: false, reason: tr('DH2.ItemCondition.Block.' + stateOf(m), { name: m.name }) } }));
    const usable = rows.filter((r) => r.fit.ok);
    const stacks = stacksOf(actor);
    const supply = supplyOf(actor, weaponItem);
    const assignable = stacks.filter((s) => stackFits(w, s).ok);
    // old characters track no ammunition: the former reload (refill the clip) stays possible, also for the GM. With a stock it is the GM's alone.
    const legacy = (!mags.length && !stacks.length) || game.user.isGM;
    if (!usable.length && !legacy && !supply && !assignable.length) return ui.notifications.warn(`${actor.name} has no ammunition left for the ${weaponItem.name}.`);
    const buttons = [];
    if (supply) buttons.push({ action: 'supply', label: `Reload from the supply: ${supply.name} (${supply.system.stock} rounds)` });
    for (const s of assignable) if (s.id !== supply?.id) buttons.push({ action: `assign:${s.id}`, label: `Assign ${s.name} (${s.system.stock} rounds)` });
    if (supply) buttons.push({ action: 'assign:', label: 'Remove the assigned ammunition' });
    for (const r of usable) buttons.push({ action: `mag:${r.m.id}`, label: `${r.m.name} (${roundsOf(magOf(r.m), w.clipMax)} rounds)` });
    if (w.loaded || w.clipValue > 0) buttons.push({ action: 'unload', label: 'Unload' });
    if (legacy) buttons.push({ action: 'refill', label: `Refill the clip (rounds not tracked)` });
    const skipped = rows.filter((r) => !r.fit.ok).map((r) => `<li>${esc(r.m.name)}: ${esc(r.fit.reason)}</li>`).join('');
    const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: `Reload: ${weaponItem.name}` },
        content: `<p>Loaded: <strong>${esc(w.loaded?.name ?? 'Standard')}</strong> (${w.clipValue}/${w.clipMax}).${supply ? ` Assigned supply: <strong>${esc(supply.name)}</strong>, ${supply.system.stock} rounds.` : ''} Reload: ${esc(weaponItem.system.reload ?? '')}</p>${skipped ? `<p>Does not fit:</p><ul>${skipped}</ul>` : ''}`,
        buttons,
        rejectClose: false,
        modal: false,
    });
    if (!choice) return;
    if (choice === 'refill') {
        const max = clipMaxOf(Number(weaponItem.system.clip?.max ?? 0), weaponItem);
        await weaponItem.update({ 'system.clip.value': max });
        return ui.notifications.info(`${weaponItem.name} reloaded (${max}/${max}).`);
    }
    if (choice === 'supply') return reloadFromSupply(actor, weaponItem);
    if (choice.startsWith('assign:')) {
        const r = await assignSupply(actor, weaponItem, choice.slice(7) || null);
        // an assigned stock is loaded at once when the clip is not full
        return r.ok && choice.length > 7 ? reloadFromSupply(actor, weaponItem) : r;
    }
    if (choice === 'unload') return unloadToSupply(actor, weaponItem);
    if (choice.startsWith('mag:')) return loadMagazine(actor, weaponItem, choice.slice(4));
}


/* ------------------------------------------------------------------------------------------------
 * Supply: ammunition is bought as a stock of rounds, assigned to ONE weapon, and the clip is refilled from it.
 * ------------------------------------------------------------------------------------------------ */

const chat = (actor, text) => ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${text}</p>` });

/** The rounds in the clip go back to the stock they came from (nothing is lost) */
async function returnClip(actor, weaponItem, stack) {
    const plan = planReturn({ clipValue: weaponItem.system.clip?.value, stock: stack.system.stock });
    if (!plan.ok) return 0;
    await stack.update({ 'system.stock': plan.stockAfter });
    await weaponItem.update({ 'system.clip.value': 0 });
    return plan.back;
}

/** Assigns a stack to the weapon (null: no supply). Another supply takes its rounds back from the clip first. */
export async function assignSupply(actor, weaponItem, stackId) {
    if (!(game.user.isGM || actor.isOwner)) return { ok: false, reason: 'no permission' };
    const old = supplyOf(actor, weaponItem);
    const next = stackId ? actor.items.get(stackId) : null;
    if (stackId && (!next || !isStack(next))) return { ok: false, reason: 'The stock is not in the inventory any more.' };
    if (next) {
        const fit = stackFits(weaponOf(weaponItem), next);
        if (!fit.ok) { ui.notifications.warn(fit.reason); return { ok: false, reason: fit.reason }; }
    }
    if (old && old.id !== next?.id && (Number(weaponItem.system.clip?.value) || 0) > 0 && weaponItem.items.find((i) => i.isAmmunition)?.name === old.name) await returnClip(actor, weaponItem, old);
    if (next) await weaponItem.setFlag(SYSTEM_ID, SUPPLY_FLAG, next.id);
    else await weaponItem.unsetFlag(SYSTEM_ID, SUPPLY_FLAG);
    await chat(actor, next ? `<strong>${esc(actor.name)}</strong>: ${esc(next.name)} (${next.system.stock} rounds) assigned to the ${esc(weaponItem.name)}.` : `<strong>${esc(actor.name)}</strong>: no ammunition assigned to the ${esc(weaponItem.name)} any more.`);
    return { ok: true };
}

/** Refills the clip from the assigned stock. The ammunition type of the stack becomes the loaded type (its effects count). */
export async function reloadFromSupply(actor, weaponItem) {
    const key = `supply:${weaponItem.uuid ?? weaponItem.id}`;
    if (busy.has(key)) return { ok: false, reason: 'busy' };
    busy.add(key);
    try {
        if (!(game.user.isGM || actor.isOwner)) return { ok: false, reason: 'no permission' };
        const stack = supplyOf(actor, weaponItem);
        if (!stack) return { ok: false, reason: 'No ammunition is assigned to this weapon.' };
        const w = weaponOf(weaponItem);
        const fit = stackFits(w, stack);
        if (!fit.ok) { ui.notifications.warn(fit.reason); return { ok: false, reason: fit.reason }; }
        if (!isUsable(stack)) { const m = tr('DH2.ItemCondition.Block.' + stateOf(stack), { name: stack.name }); ui.notifications.warn(m); return { ok: false, reason: m }; }
        const loadedItem = weaponItem.items.find((i) => i.isAmmunition);
        let clip = w.clipValue;
        // another type is loaded: its rounds go back (an old magazine to the inventory, a stock to its stack)
        if (loadedItem && loadedItem.name !== stack.name) {
            const otherStack = stacksOf(actor).find((s) => s.name === loadedItem.name);
            if (otherStack) { await returnClip(actor, weaponItem, otherStack); await weaponItem.deleteNestedDocuments([loadedItem.id]); }
            else await loadMagazine(actor, weaponItem, null);
            clip = 0;
        }
        const plan = planRefill({ clipValue: clip, clipMax: w.clipMax, stock: stack.system.stock });
        if (!plan.ok) { ui.notifications.warn(plan.error); return { ok: false, reason: plan.error }; }
        if (!weaponItem.items.find((i) => i.isAmmunition)) {
            // the loaded type carries the effects: a copy of the stack without the stock moves into the weapon
            const data = stack.toObject();
            delete data._id;
            data.system = { ...data.system, stack: false, stock: 0, rounds: -1 };
            await weaponItem.createNestedDocuments([data]);
        }
        await stack.update({ 'system.stock': plan.stockAfter });
        await weaponItem.update({ 'system.clip.value': plan.clipAfter });
        await chat(actor, `<strong>${esc(actor.name)}</strong> (${esc(weaponItem.name)}): ${plan.take} rounds of ${esc(stack.name)} loaded (${plan.clipAfter}/${w.clipMax}), ${plan.stockAfter} left in the supply.${weaponItem.system.reload ? ` Reload: ${esc(weaponItem.system.reload)}.` : ''}`);
        return { ok: true, plan };
    } finally {
        busy.delete(key);
    }
}

/** Unloads the clip into the assigned stock (when the loaded rounds came from it) */
export async function unloadToSupply(actor, weaponItem) {
    const stack = supplyOf(actor, weaponItem);
    const loaded = weaponItem.items.find((i) => i.isAmmunition);
    if (!stack || !loaded || loaded.name !== stack.name) return loadMagazine(actor, weaponItem, null);
    const back = await returnClip(actor, weaponItem, stack);
    await chat(actor, `<strong>${esc(actor.name)}</strong> (${esc(weaponItem.name)}): ${back} rounds go back to the supply (${stack.system.stock}).`);
    return { ok: true };
}


/** The choice of the ammunition dropdown on the sheet */
export async function chooseAmmo(actor, weaponItem, value) {
    if (!value || value === 'keep') return;
    if (value === 'unload') return unloadToSupply(actor, weaponItem);
    if (value.startsWith('mag:')) return loadMagazine(actor, weaponItem, value.slice(4));
    if (value.startsWith('stack:')) {
        const r = await assignSupply(actor, weaponItem, value.slice(6));
        return r.ok ? reloadFromSupply(actor, weaponItem) : r;
    }
}
