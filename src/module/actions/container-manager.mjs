/**
 * Backpack / Combat Vest: stow, take out, equip a container (the rules are in rules/containers.mjs).
 * Stowing needs the active (equipped) container and room for the weight (house rule: no overfilling); an equipped item has to be put away
 * first. Taking an item out costs a Full Action (backpack) or nothing (combat vest) and only in the combat turn of the character; outside
 * combat nothing is booked. Items are never deleted: a partial move splits the stack, an identical stack on the other side is merged.
 */
import * as C from '../rules/containers.mjs';
import { guardAction } from '../combat/action-account.mjs';
import { tr } from '../i18n.mjs';

const plain = (i) => ({ id: i.id, name: i.name, type: i.type, system: i.system, totalWeight: i.totalWeight });
const list = (actor) => [...actor.items].filter((i) => !i.isNestedItem?.());
const weightOf = (i) => i.totalWeight ?? 0;
const say = (key, data) => ui.notifications.warn(tr(`DH2.Container.${key}`, data));

const sameStack = (a, b) => a.id !== b.id && a.type === b.type && a.name === b.name && a.system.craftsmanship === b.system.craftsmanship && !(a.items?.size) && !(b.items?.size);

async function move(actor, item, target, qty) {
    const split = C.splitPlan(item, qty);
    const patch = (stowedIn) => ({ 'system.backpack.stowedIn': stowedIn, 'system.backpack.inBackpack': !!stowedIn });
    if (split.whole) { await item.update(patch(target)); return item; }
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

/** Stow `qty` pieces of an item in the active container. Returns true when done. */
export async function stowItem(actor, itemId, qty = null) {
    const item = actor.items.get(itemId);
    if (!item) return false;
    const { container } = C.active(list(actor));
    if (!container) { say('NoActive'); return false; }
    if (item.system.equipped) { say('PutAwayFirst', { name: item.name }); return false; }
    const total = Math.max(1, Math.trunc(Number(item.system.quantity)) || 1);
    const check = C.canStow(list(actor).map(plain), plain(item), plain(container), qty ?? total, weightOf);
    if (!check.ok) {
        say(check.reason === 'full' ? 'Full' : check.reason === 'notStowable' ? 'NotStowable' : 'NoActive', { name: item.name, container: container.name, free: check.free, need: check.weight });
        return false;
    }
    await move(actor, item, container.id, check.qty);
    return true;
}

/** Take `qty` pieces out (a Full Action with a backpack, free with a combat vest; only in the own combat turn) */
export async function retrieveItem(actor, itemId, qty = null) {
    const item = actor.items.get(itemId);
    const cid = item?.system.backpack?.stowedIn;
    const container = cid ? actor.items.get(cid) : null;
    if (!item || !container) return false;
    const cost = C.retrievalCost(container);
    if (cost.kind === 'full' && !(await guardAction(actor, { name: tr('DH2.Container.RetrieveAction', { item: item.name, container: container.name }), cost: cost.cost }))) return false;
    await move(actor, item, '', qty ?? item.system.quantity);
    return true;
}

/** Equip / put away a container: only one is active, the other one is put away (its contents stay assigned to it) */
export async function setContainerEquipped(actor, container, equip) {
    if (equip) {
        const others = C.unequipOnEquip(list(actor).map(plain), plain(container));
        for (const id of others) await actor.items.get(id)?.update({ 'system.equipped': false });
    }
    await container.update({ 'system.equipped': !!equip });
}

/** The text for the tooltip: what taking an item out costs */
export const retrievalText = (container) => tr(C.retrievalCost(container).kind === 'free' ? 'DH2.Container.CostFree' : 'DH2.Container.CostFull');

/** Old data -> container items (once per actor, lossless: the old fields stay, nothing is deleted, no Solar is booked) */
export async function migrateActor(actor) {
    if (actor.getFlag?.('dark-heresy-2nd', 'backpackMigrated')) return false;
    const items = list(actor).map(plain);
    const plan = C.legacyPlan(actor.system?.backpack, items.map((p) => ({ ...p, system: actor.items.get(p.id).system })), {});
    if (plan) {
        const kind = plan.kind;
        const fields = { kind, capacity: plan.capacity, exempt: C.KINDS[kind].exempt, retrieval: C.KINDS[kind].retrieval };
        let id = plan.existing;
        if (!id && plan.upgrade) {
            // the existing item is the container: it gets the data, a weight of 0 becomes the own weight of the kind
            const item = actor.items.get(plan.upgrade);
            await item.update({ 'system.container': fields, 'system.equipped': true, ...(Number(item.system.weight) > 0 ? {} : { 'system.weight': C.KINDS[kind].ownWeight }) });
            id = item.id;
        } else if (!id) {
            const [created] = await actor.createEmbeddedDocuments('Item', [{
                name: plan.name, type: 'backpack', img: 'systems/dark-heresy-2nd/icons/talents/red/gr_08.png',
                system: { weight: C.KINDS[kind].ownWeight, price: 0, quantity: 1, equipped: true, container: fields },
            }]);
            id = created.id;
            if (plan.replace.length) await actor.deleteEmbeddedDocuments('Item', plan.replace);
        }
        for (const itemId of plan.stow) await actor.items.get(itemId)?.update({ 'system.backpack.stowedIn': id });
    }
    await actor.setFlag('dark-heresy-2nd', 'backpackMigrated', true);
    return !!plan;
}

/** At the start (GM): every character with old backpack switches gets its container item once */
export async function migrateAllBackpacks() {
    const { isExecutor } = await import('./gm-executor.mjs');
    if (!isExecutor()) return 0;
    const actors = [...game.actors.contents, ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor))];
    let n = 0;
    for (const actor of actors) {
        if (!actor.system?.backpack?.hasBackpack || actor.getFlag('dark-heresy-2nd', 'backpackMigrated')) continue;
        try { if (await migrateActor(actor)) n += 1; } catch (e) { console.warn('Dark Heresy 2e | backpack migration', actor.name, e); }
    }
    return n;
}
