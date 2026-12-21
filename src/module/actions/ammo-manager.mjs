/**
 * Magazines in the inventory, loading and unloading (rules/ammo-model.mjs does the planning, this file applies it).
 * A magazine is an ammunition item of the character. Loading moves it INTO the weapon (as the nested ammunition item that already
 * carries the effects) and moves the loaded magazine back with its remaining rounds: every magazine exists exactly once.
 */
import { isUsable, stateOf } from '../rules/loot/condition.mjs';
import { tr } from '../i18n.mjs';
import { compatibility, planLoad, planUnload, reserveFor, roundsOf } from '../rules/ammo-model.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const busy = new Set();

const weaponOf = (item) => ({
    name: item.name,
    type: item.system.type,
    clipValue: Number(item.system.clip?.value ?? 0),
    clipMax: Number(item.system.clip?.max ?? 0),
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
export const inventoryMagazines = (actor) => actor.items.filter((i) => i.type === 'ammunition' && !i.isNestedItem?.());

/** Loaded ammunition, rounds and reserve of a weapon for the sheet */
export function ammoView(actor, weaponItem) {
    if (!weaponItem?.usesAmmo) return null;
    const w = weaponOf(weaponItem);
    const reserve = reserveFor(w, inventoryMagazines(actor).map(magOf));
    return { loaded: w.loaded?.name ?? 'Standard', rounds: w.clipValue, max: w.clipMax, reserveCount: reserve.count, reserveRounds: reserve.rounds };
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
            content: `<p><strong>${esc(actor.name)}</strong> (${esc(weaponItem.name)}): ${plan.notes.map(esc).join('; ')}.${weaponItem.system.reload ? ` Reload: ${esc(weaponItem.system.reload)}.` : ''}</p>`,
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
    // old characters track no magazines: the former reload (refill the clip) stays possible, also for the GM
    const legacy = !mags.length || game.user.isGM;
    if (!usable.length && !legacy) return ui.notifications.warn(`${actor.name} has no magazine left for the ${weaponItem.name}.`);
    const buttons = [];
    for (const r of usable) buttons.push({ action: `mag:${r.m.id}`, label: `${r.m.name} (${roundsOf(magOf(r.m), w.clipMax)} rounds)` });
    if (w.loaded || w.clipValue > 0) buttons.push({ action: 'unload', label: 'Unload' });
    if (legacy) buttons.push({ action: 'refill', label: `Refill the clip (rounds not tracked)` });
    const skipped = rows.filter((r) => !r.fit.ok).map((r) => `<li>${esc(r.m.name)}: ${esc(r.fit.reason)}</li>`).join('');
    const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: `Reload: ${weaponItem.name}` },
        content: `<p>Loaded: <strong>${esc(w.loaded?.name ?? 'Standard')}</strong> (${w.clipValue}/${w.clipMax}). Reload: ${esc(weaponItem.system.reload ?? '')}</p>${skipped ? `<p>Does not fit:</p><ul>${skipped}</ul>` : ''}`,
        buttons,
        rejectClose: false,
        modal: false,
    });
    if (!choice) return;
    if (choice === 'refill') {
        const max = Number(weaponItem.system.clip?.max ?? 0);
        await weaponItem.update({ 'system.clip.value': max });
        return ui.notifications.info(`${weaponItem.name} reloaded (${max}/${max}).`);
    }
    if (choice === 'unload') return loadMagazine(actor, weaponItem, null);
    if (choice.startsWith('mag:')) return loadMagazine(actor, weaponItem, choice.slice(4));
}
