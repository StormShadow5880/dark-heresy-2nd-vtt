/**
 * Backpack / Combat Vest on an actor (rules/containers.mjs has the rules): the carrying capacity that the active container adds.
 * An old character that still has the backpack switches (not migrated yet) is read as a virtual container, so there is one calculation.
 */
import * as C from '../rules/containers.mjs';

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, system: i.system, totalWeight: i.totalWeight, source: i });

/** { total, capacity, container, spec, conflict }: total = the weight of everything carried (the own weight of the container included, once) */
export function containerLoad(actor) {
    let items = [...(actor.items ?? [])].filter((i) => !i.isNestedItem?.()).map(plain);
    const legacy = actor.system?.backpack;
    const migrated = !!actor.flags?.['dark-heresy-2nd']?.backpackMigrated;
    const plan = C.legacyPlan(legacy, items, { migrated });
    if (plan && !plan.existing) {
        // virtual: only for the calculation, nothing is stored
        const virtual = { id: '__legacy', name: plan.name, type: 'backpack', system: { weight: 0, quantity: 1, equipped: true, container: { kind: plan.kind, capacity: plan.capacity }, backpack: {} }, totalWeight: 0 };
        items = [...items, virtual];
    }
    return C.load(items, (i) => i.totalWeight ?? 0);
}

/** An item that is stowed in an own container of its character: it is in storage, not usable and without effect until it is taken out */
export const isStowedItem = (item) => !!item?.actor && C.isStowed({ system: item.system }, [...item.actor.items].map((i) => ({ id: i.id, type: i.type })));

/** The items that count as carried (not in storage): for effects and bonuses */
export const carried = (items) => [...(items ?? [])].filter((i) => !isStowedItem(i));
