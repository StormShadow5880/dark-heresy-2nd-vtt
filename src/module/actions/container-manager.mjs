/**
 * Backpack / Combat Vest: an item of type backpack with `system.container` raises the carrying capacity of its owner by its capacity (30 kg / 15 kg)
 * while it is equipped; only one is active at a time (rules/containers.mjs). The own weight of the item counts once as normal gear. Nothing is
 * stowed in them: all gear counts as carried. A container is never deleted by a player (documents/item.mjs).
 */
import * as C from '../rules/containers.mjs';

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

/** Items that an earlier version put into a container are carried again (the link is dropped, nothing is deleted); returns how many */
export async function releaseStowed(actor) {
    const stowed = list(actor).filter((i) => C.stowedIn(i));
    for (const item of stowed) await item.update({ 'system.backpack.stowedIn': '' });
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
