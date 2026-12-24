/**
 * Containers of an actor (rules/containers.mjs): the actor side. Old data (actor.system.backpack.hasBackpack / isCombatVest and
 * items with backpack.inBackpack) that is not migrated yet is read as a virtual container, so the load is the same one calculation.
 */
import * as C from '../rules/containers.mjs';

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, system: i.system, totalWeight: i.totalWeight, source: i });

/** The load of an actor { normal, contentsWeight, capacity, container, ... } */
export function containerLoad(actor) {
    let items = [...(actor.items ?? [])].filter((i) => !i.isNestedItem?.()).map(plain);
    const legacy = actor.system?.backpack;
    const migrated = !!actor.flags?.['dark-heresy-2nd']?.backpackMigrated;
    const plan = C.legacyPlan(legacy, items, { migrated });
    if (plan) {
        // virtual: only for the calculation, nothing is stored
        const virtual = { id: '__legacy', name: plan.name, type: 'backpack', system: { weight: 0, quantity: 1, equipped: true, container: { kind: plan.kind, capacity: plan.capacity }, backpack: {} }, totalWeight: 0 };
        items = [...items.map((i) => (plan.stow.includes(i.id) ? { ...i, system: { ...i.system, backpack: { ...i.system.backpack, stowedIn: '__legacy' } } } : i)), virtual];
    }
    return C.load(items, (i) => i.totalWeight ?? 0);
}

/** The items of an actor that are NOT stowed in a container (stowed items grant no equipment effect and are not used directly) */
export function carried(items) {
    const list = [...(items ?? [])];
    return list.filter((i) => !C.isStowed(plain(i), list.map(plain)));
}

/** Is this item of the actor stowed in an existing container? */
export const isStowedItem = (item) => !!item?.actor && C.isStowed(plain(item), [...item.actor.items].map(plain));
