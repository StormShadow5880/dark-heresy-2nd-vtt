/**
 * Backpack / Combat Vest: an item of type backpack with `system.container` raises the carrying capacity of its owner by its capacity (30 kg / 15 kg)
 * while it is equipped; only one is active at a time (rules/containers.mjs). The own weight of the item counts once as normal gear. Nothing is
 * stowed in them: all gear counts as carried. A container is never deleted by a player (documents/item.mjs).
 */
import * as C from '../rules/containers.mjs';
import { tr } from '../i18n.mjs';

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, system: i.system, totalWeight: i.totalWeight });
const list = (actor) => [...actor.items].filter((i) => !i.isNestedItem?.());

/** Equip / put away a container: only one is active, the other one is put away */
export async function setContainerEquipped(actor, container, equip) {
    if (equip) {
        const others = C.unequipOnEquip(list(actor).map(plain), plain(container));
        for (const id of others) await actor.items.get(id)?.update({ 'system.equipped': false });
    }
    await container.update({ 'system.equipped': !!equip });
}

/** Old data -> one container item (once per actor, lossless: the old fields stay, nothing is deleted, no Solar is booked) */
export async function migrateActor(actor) {
    if (actor.getFlag?.('dark-heresy-2nd', 'backpackMigrated')) return false;
    const items = list(actor).map(plain);
    const plan = C.legacyPlan(actor.system?.backpack, items.map((p) => ({ ...p, system: actor.items.get(p.id).system })), {});
    if (plan && !plan.existing) {
        const kind = plan.kind;
        const fields = { kind, capacity: plan.capacity, exempt: C.KINDS[kind].exempt, retrieval: C.KINDS[kind].retrieval };
        if (plan.upgrade) {
            // an old backpack item without container data is the container: it gets the data, a weight of 0 becomes the own weight of the kind
            const item = actor.items.get(plan.upgrade);
            await item.update({ 'system.container': fields, 'system.equipped': true, ...(Number(item.system.weight) > 0 ? {} : { 'system.weight': C.KINDS[kind].ownWeight }) });
        } else {
            await actor.createEmbeddedDocuments('Item', [{
                name: plan.name, type: 'backpack', img: 'systems/dark-heresy-2nd/icons/talents/red/gr_08.png',
                system: { weight: C.KINDS[kind].ownWeight, price: 0, quantity: 1, equipped: true, container: fields },
            }]);
            // the old Combat Vest tool is the same object as the new item: swapped, not counted twice
            if (plan.replace.length) await actor.deleteEmbeddedDocuments('Item', plan.replace);
        }
    }
    await actor.setFlag('dark-heresy-2nd', 'backpackMigrated', true);
    return !!plan;
}

const say = (key, data) => ui.notifications.warn(tr(`DH2.Container.${key}`, data));
const sameStack = (a, b) => a.id !== b.id && a.type === b.type && a.name === b.name && a.system.craftsmanship === b.system.craftsmanship && !(a.items?.size) && !(b.items?.size);

/** A new own container (item type storageLocation: no weight, what is inside has no encumbrance) */
export async function createStore(actor, name) {
    const clean = String(name ?? '').trim();
    if (!clean) return null;
    const [created] = await actor.createEmbeddedDocuments('Item', [{ name: clean, type: 'storageLocation', img: 'icons/svg/chest.svg' }]);
    return created;
}

export async function renameStore(actor, storeId, name) {
    const clean = String(name ?? '').trim();
    const store = actor.items.get(storeId);
    if (!clean || !store || !C.isStore(store)) return false;
    await store.update({ name: clean });
    return true;
}

/** Remove an own container: what is inside is carried again (nothing is deleted with it) */
export async function deleteStore(actor, storeId) {
    const store = actor.items.get(storeId);
    if (!store || !C.isStore(store)) return false;
    for (const item of list(actor).filter((i) => C.stowedIn(i) === store.id)) await item.update({ 'system.backpack.stowedIn': '', 'system.backpack.inBackpack': false });
    await store.delete();
    return true;
}

async function move(actor, item, target, qty) {
    const split = C.splitPlan(item, qty);
    const patch = (stowedIn) => ({ 'system.backpack.stowedIn': stowedIn, 'system.backpack.inBackpack': !!stowedIn });
    if (split.whole) {
        await item.update(patch(target));
        return item;
    }
    const twin = list(actor).find((o) => sameStack(o, item) && (o.system.backpack?.stowedIn ?? '') === target);
    if (twin) {
        await twin.update({ 'system.quantity': (Number(twin.system.quantity) || 1) + split.move });
        await item.update({ 'system.quantity': split.keep });
        return twin;
    }
    const data = item.toObject();
    delete data._id;
    data.system.quantity = split.move;
    data.system.equipped = false;
    data.system.backpack = { ...(data.system.backpack ?? {}), stowedIn: target, inBackpack: !!target };
    await item.update({ 'system.quantity': split.keep });
    const [created] = await actor.createEmbeddedDocuments('Item', [data]);
    return created;
}

/** Stow `qty` pieces of an item in an own container (no weight limit, no action cost). Returns true when done. */
export async function stowItem(actor, itemId, storeId, qty = null) {
    const item = actor.items.get(itemId);
    const store = actor.items.get(storeId);
    if (!item) return false;
    const check = C.canStore(item, store);
    if (!check.ok) {
        if (check.reason === 'equipped') say('PutAwayFirst', { name: item.name });
        else if (check.reason === 'notStowable') say('NotStowable', { name: item.name });
        return false;
    }
    await move(actor, item, store.id, qty ?? item.system.quantity);
    return true;
}

/** Take `qty` pieces out of an own container (free, nothing is booked) */
export async function retrieveItem(actor, itemId, qty = null) {
    const item = actor.items.get(itemId);
    if (!item || !C.stowedIn(item)) return false;
    await move(actor, item, '', qty ?? item.system.quantity);
    return true;
}

/** Items that an earlier version put into a backpack / combat vest (not into an own container) are carried again; returns how many */
export async function releaseStowed(actor) {
    const stores = new Set(list(actor).filter((i) => C.isStore(i)).map((i) => i.id));
    const stowed = list(actor).filter((i) => C.stowedIn(i) && !stores.has(C.stowedIn(i)));
    for (const item of stowed) await item.update({ 'system.backpack.stowedIn': '', 'system.backpack.inBackpack': false });
    return stowed.length;
}

/** At the start (GM): characters with old backpack switches get their container item once; items stowed by an earlier version are released */
export async function migrateAllBackpacks() {
    const { isExecutor } = await import('./gm-executor.mjs');
    if (!isExecutor()) return 0;
    const actors = [...game.actors.contents, ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor))];
    let n = 0;
    for (const actor of actors) {
        try {
            if (await releaseStowed(actor)) n += 1;
            if (actor.system?.backpack?.hasBackpack && !actor.getFlag('dark-heresy-2nd', 'backpackMigrated') && (await migrateActor(actor))) n += 1;
        } catch (e) { console.warn('Dark Heresy 2e | backpack migration', actor.name, e); }
    }
    return n;
}
