/**
 * Giving an item to another character (project rule). Only whole, unequipped pieces of kit change hands; a stack (quantity > 1) may be split.
 * The receiver gets the item first, then the giver loses it: if the second half fails the first is taken back, so nothing is duplicated or lost.
 */
import { amountOf } from './solar.mjs';

/** Types with a weight and a price: the pieces of kit. Implanted cybernetics and nested modifications do not change hands. */
export const TRANSFERABLE = ['weapon', 'armour', 'ammunition', 'gear', 'tool', 'consumable', 'drug', 'forceField', 'weaponModification', 'armourModification', 'backpack'];

export const quantityOf = (item) => {
    const q = Number(item?.system?.quantity ?? item?.quantity ?? 1);
    return Number.isInteger(q) && q >= 1 ? q : 1;
};

/** Can a stack of the receiver take the pieces (same kind of thing, nothing equipped, nothing nested)? */
export function canMerge(a, b) {
    const flat = (i) => !i.equipped && !(i.nestedCount > 0);
    return a.type === b.type && a.name === b.name && Number(a.price ?? 0) === Number(b.price ?? 0) && (a.condition ?? 'intact') === (b.condition ?? 'intact') && flat(a) && flat(b);
}

/**
 * @param item { id, type, name, equipped, price, nestedCount, quantity }
 * @param qty requested number of pieces
 * @param receiverItems [{ id, type, name, equipped, price, nestedCount, quantity }]
 * @returns { ok, reason?, qty, whole, mergeInto }  reason: 'type' | 'equipped' | 'quantity' | 'self'
 */
export function planItemTransfer({ item, qty, receiverItems = [], sameActor = false }) {
    if (sameActor) return { ok: false, reason: 'self' };
    if (!item || !TRANSFERABLE.includes(item.type)) return { ok: false, reason: 'type' };
    if (item.equipped) return { ok: false, reason: 'equipped' };
    const have = quantityOf(item);
    const n = amountOf(qty);
    if (n === null || n > have) return { ok: false, reason: 'quantity' };
    const target = receiverItems.find((r) => canMerge(item, r));
    return { ok: true, qty: n, whole: n === have, mergeInto: target?.id ?? null };
}
