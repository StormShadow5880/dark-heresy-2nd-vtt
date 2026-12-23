/**
 * Ammunition supply (pure, no Foundry): ammunition is bought as a stock of ROUNDS, assigned to a weapon, and every attack takes rounds
 * out of the clip of that weapon; reloading refills the clip from the stock.
 *
 * - A STACK is an ammunition item with `system.stack === true`; `system.stock` is the number of rounds in it.
 * - One purchase unit is a PACK: `system.pack` rounds, or the magazine size (`capacity`) when it is not set, or 10. The catalog price is per pack.
 * - A weapon is assigned ONE stack (flag `ammoSupply` with the item id). Only a stack that fits the weapon (compatibility) can be assigned.
 * - Old magazines (no `stack`) keep working as before (rules/ammo-model.mjs); stacks are never counted as magazines.
 * Rounds are conserved: they only move between the stock and the clip (tested).
 */
import { compatibility } from './ammo-model.mjs';

export const SUPPLY_FLAG = 'ammoSupply';
export const FALLBACK_PACK = 10;

const whole = (v, d = 0) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : d);

export const isStack = (ammo) => ammo?.system?.stack === true;

/** Rounds of one purchase unit */
export function packSize(ammo) {
    const s = ammo?.system ?? ammo ?? {};
    return whole(s.pack) || whole(s.capacity) || FALLBACK_PACK;
}

/** Rounds that a purchase of `qty` units adds */
export const roundsOfPurchase = (ammo, qty) => packSize(ammo) * Math.max(1, whole(qty, 1));

/** Does the stack fit the weapon? The magazine size of the source item does not matter for a stack of loose rounds. */
export function stackFits(weapon, stack) {
    const s = stack?.system ?? {};
    return compatibility(weapon, { name: stack?.name, compat: s.compat, capacity: 0 });
}

/**
 * Finds the stack that a purchase merges into: same name, a stack, owned (never a nested item).
 * @param items the ammunition items of the actor [{ id, name, system, nested? }]
 */
export function stackToMerge(items, name) {
    return (items ?? []).find((i) => !i.nested && isStack(i) && i.name === name) ?? null;
}

/**
 * Plans the refill of a clip from a stock.
 * @param p { clipValue, clipMax, stock, sameType (the loaded rounds come from this stack) }
 * @returns {{ ok, error?, take, clipAfter, stockAfter }}
 */
export function planRefill({ clipValue = 0, clipMax = 0, stock = 0 } = {}) {
    const max = whole(clipMax);
    const clip = Math.min(max, whole(clipValue));
    const have = whole(stock);
    if (!(max > 0)) return { ok: false, error: 'This weapon does not use magazines.', take: 0, clipAfter: clip, stockAfter: have };
    if (clip >= max) return { ok: false, error: 'The magazine is already full.', take: 0, clipAfter: clip, stockAfter: have };
    if (have <= 0) return { ok: false, error: 'The supply is empty: buy more ammunition.', take: 0, clipAfter: clip, stockAfter: have };
    const take = Math.min(max - clip, have);
    return { ok: true, take, clipAfter: clip + take, stockAfter: have - take };
}

/** Rounds of the clip go back to the stock (unloading, or another stack is assigned) */
export function planReturn({ clipValue = 0, stock = 0 } = {}) {
    const back = whole(clipValue);
    return { ok: back > 0, back, clipAfter: 0, stockAfter: whole(stock) + back };
}

/** What the sheet shows about the supply of a weapon */
export function supplyView({ weapon, stack }) {
    if (!stack) return null;
    const fit = stackFits(weapon, stack);
    return { name: stack.name, stock: whole(stack.system?.stock), fits: fit.ok, reason: fit.reason };
}

/**
 * The choices of the ammunition dropdown of a weapon row. The first, selected entry is what is loaded now ("keep"); then the supplies that fit
 * (assigned and loaded at once), the magazines of the inventory that fit, and unloading.
 * @param p { weapon: {name,type,clipMax,clipValue}, loadedName, supply (assigned stack item or null), stacks: items, mags: [{id,name,rounds,capacity,compat}] }
 * @returns {{ value: string, label: string, selected: boolean }[]}
 */
export function ammoOptions({ weapon, loadedName = null, supply = null, stacks = [], mags = [] } = {}) {
    const clip = whole(weapon?.clipValue);
    const max = whole(weapon?.clipMax);
    const current = `${loadedName ?? 'Standard'} (${clip}/${max})`;
    const out = [{ value: 'keep', label: current, selected: true }];
    for (const s of stacks) {
        if (!stackFits(weapon, s).ok) continue;
        const same = supply?.id === s.id;
        out.push({ value: `stack:${s.id}`, label: `${same ? 'Refill from' : 'Supply'}: ${s.name} (${whole(s.system?.stock)} rounds)`, selected: false });
    }
    for (const m of mags) {
        if (!compatibility(weapon, { name: m.name, compat: m.compat, capacity: m.capacity }).ok) continue;
        const rounds = Number(m.rounds) === -1 || m.rounds === undefined || m.rounds === null ? max : whole(m.rounds);
        out.push({ value: `mag:${m.id}`, label: `Magazine: ${m.name} (${rounds} rounds)`, selected: false });
    }
    if (clip > 0 || loadedName) out.push({ value: 'unload', label: 'Unload', selected: false });
    return out;
}
