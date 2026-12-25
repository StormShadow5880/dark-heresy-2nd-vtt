/**
 * CURRENT USE (capacity model): the active container raises the carrying capacity of its owner by its `capacity` (backpack 30 kg, combat vest 15 kg);
 * everything carried counts as normal load, the own weight of the container once. Stowing items in a container is no longer a feature of the
 * sheet; the stow / retrieval functions below are kept (tested) but unused. See docs/backpack-containers.md.
 *
 * Backpack and Combat Vest as containers (pure, no Foundry). DH2 core p.170 and the Dark Maledictum integration.
 *
 * An item of type `backpack` with `system.container = { kind, capacity, exempt, retrieval }`:
 *   backpack   : own weight 2 kg (the weight of the item), capacity 30 kg, the contents up to the capacity are NOT part of the normal load,
 *                taking one item out is a Full Action
 *   combatVest : own weight 2 kg, capacity 15 kg, the contents count fully, taking one item out is a Free Action in the own turn
 * Only the EQUIPPED container is active, and only one of them (equipping another puts the first away). Items are stowed with
 * `system.backpack.stowedIn` = the id of the container (the old flag `inBackpack` is kept in step). Missing fields fall back to the kind.
 *
 * Load (one calculation, no parallel one): normal load = the weight of all items (containers included, their own weight exactly once)
 * minus the exempted contents. Contents above the capacity (old data) count as normal load and are never deleted. Items stowed in a
 * container that is not active count as normal load too. Nothing here deletes or changes an item.
 */
export const KINDS = Object.freeze({
    backpack: { capacity: 30, exempt: true, retrieval: 'full', ownWeight: 2 },
    combatVest: { capacity: 15, exempt: false, retrieval: 'free', ownWeight: 2 },
});
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const round2 = (n) => Math.round(n * 100) / 100;

/** The container definition of an item, or null when it is not a container */
export function spec(item) {
    if (item?.type !== 'backpack') return null;
    const c = item.system?.container ?? {};
    const kind = c.kind in KINDS ? c.kind : '';
    if (!kind && !(num(c.capacity) > 0)) return null;
    const def = KINDS[kind] ?? {};
    return {
        kind: kind || 'backpack',
        capacity: num(c.capacity) > 0 ? num(c.capacity) : def.capacity ?? 0,
        exempt: typeof c.exempt === 'boolean' ? c.exempt : def.exempt ?? false,
        retrieval: c.retrieval === 'free' || c.retrieval === 'full' ? c.retrieval : def.retrieval ?? 'full',
    };
}

export const isContainer = (item) => !!spec(item);
/** An own container of the character (item type storageLocation): named freely, no weight, what is inside has no encumbrance */
export const isStore = (item) => item?.type === 'storageLocation';
/** The id of the container (own container or backpack) an item is stowed in ('' = not stowed) */
export const stowedIn = (item) => String(item?.system?.backpack?.stowedIn ?? '');

/** The active container: the equipped one (the first when data holds several: `conflict` lists the others, nothing is changed) */
export function active(items = []) {
    const eq = items.filter((i) => isContainer(i) && i.system?.equipped);
    return { container: eq[0] ?? null, conflict: eq.slice(1) };
}

/** The ids to put away when `container` is equipped (only one is active) */
export const unequipOnEquip = (items, container) => items.filter((i) => isContainer(i) && i.system?.equipped && i.id !== container.id).map((i) => i.id);

/**
 * The load of an actor.
 * @param items the items of the actor (not the nested ones); each `{ id, type, system }`
 * @param weightOf (item) => total weight of the item (quantity and contents as the system calculates it)
 */
export function load(items, weightOf) {
    const counted = items.filter((i) => !isStore(i));
    const { container, conflict } = active(counted);
    const sp = container ? spec(container) : null;
    const inside = container ? counted.filter((i) => stowedIn(i) === container.id && i.id !== container.id) : [];
    const insideWeight = round2(inside.reduce((n, i) => n + num(weightOf(i)), 0));
    // own containers of the character (items of type storageLocation): what is stowed in one of them has no encumbrance
    const stores = new Set(items.filter((i) => isStore(i)).map((i) => i.id));
    const stored = counted.filter((i) => stores.has(stowedIn(i)));
    const storedWeight = round2(stored.reduce((n, i) => n + num(weightOf(i)), 0));
    const total = round2(counted.reduce((n, i) => n + num(weightOf(i)), 0) - storedWeight);
    const exempted = sp?.exempt ? Math.min(insideWeight, sp.capacity) : 0;
    const overhang = sp ? Math.max(0, round2(insideWeight - sp.capacity)) : 0;
    return {
        normal: round2(total - exempted),
        total,
        stored: storedWeight,
        container,
        conflict,
        spec: sp,
        contents: inside,
        contentsWeight: insideWeight,
        capacity: sp?.capacity ?? 0,
        exempted: round2(exempted),
        overhang,
        full: !!sp && insideWeight >= sp.capacity,
        over: !!sp && insideWeight > sp.capacity,
        free: sp ? Math.max(0, round2(sp.capacity - insideWeight)) : 0,
        // stowed in a container that is not the active one: counts as normal load
        orphans: counted.filter((i) => stowedIn(i) && (!container || stowedIn(i) !== container.id)),
    };
}

/** An item that cannot be stowed: containers, storage locations, and (for an unknown reason) nothing else */
export const stowable = (item) => !!item && !isContainer(item) && !isStore(item);

/** Can `item` go into the own container `store`? { ok } or { ok: false, reason: 'noStore' | 'notStowable' | 'equipped' | 'alreadyThere' } */
export function canStore(item, store) {
    if (!store || !isStore(store)) return { ok: false, reason: 'noStore' };
    if (!stowable(item)) return { ok: false, reason: 'notStowable' };
    if (item.system?.equipped) return { ok: false, reason: 'equipped' };
    if (stowedIn(item) === store.id) return { ok: false, reason: 'alreadyThere' };
    return { ok: true };
}

/**
 * Can `qty` pieces of `item` be stowed in `container`? House rule: no overfilling when stowing.
 * @returns {{ ok, reason?, weight, free }} reason: 'noContainer' | 'notActive' | 'notStowable' | 'alreadyThere' | 'full'
 */
export function canStow(items, item, container, qty, weightOf) {
    const free = (() => { const l = load(items, weightOf); return l.container?.id === container?.id ? l.free : 0; })();
    if (!container || !isContainer(container)) return { ok: false, reason: 'noContainer', weight: 0, free: 0 };
    if (!container.system?.equipped) return { ok: false, reason: 'notActive', weight: 0, free };
    if (!stowable(item)) return { ok: false, reason: 'notStowable', weight: 0, free };
    const total = Math.max(1, Math.trunc(num(item.system?.quantity)) || 1);
    const n = Math.min(Math.max(1, Math.trunc(num(qty)) || 1), total);
    const each = num(weightOf(item)) / total;
    const weight = round2(each * n);
    if (weight > free + 1e-9) return { ok: false, reason: 'full', weight, free };
    return { ok: true, weight, free, qty: n };
}

/**
 * How a stack is split when only a part is stowed / taken out: { whole: true } moves the item itself, otherwise `keep` pieces stay and
 * `move` pieces go (the caller merges into an existing stack of the other side when it has the same name and type).
 */
export function splitPlan(item, qty) {
    const total = Math.max(1, Math.trunc(num(item?.system?.quantity)) || 1);
    const n = Math.min(Math.max(1, Math.trunc(num(qty)) || total), total);
    return n >= total ? { whole: true, move: total, keep: 0 } : { whole: false, move: n, keep: total - n };
}

/** What taking an item out costs: { text key, kind: 'full'|'free', cost (half actions, null = free) } */
export function retrievalCost(container) {
    const sp = spec(container);
    if (!sp) return { kind: 'none', cost: null };
    return sp.retrieval === 'free' ? { kind: 'free', cost: null } : { kind: 'full', cost: 2 };
}

/** An item that is stowed gets no active equipment effect and cannot be used directly: it must be taken out first */
export const isStowed = (item, items = []) => {
    const id = stowedIn(item);
    return !!id && items.some((c) => c.id === id && isStore(c));
};

/**
 * Legacy data (actor.system.backpack { hasBackpack, isCombatVest, name, weight.max } and items with backpack.inBackpack) -> what to create.
 * Nothing is deleted; the old fields stay as they are. Idempotent: nothing to do when a container exists or the actor was migrated.
 * @returns {null | { kind, name, capacity, stow: [itemId...] }}
 */
export function legacyPlan(legacy, items, { migrated = false } = {}) {
    if (migrated || !legacy?.hasBackpack) return null;
    const vest = !!legacy.isCombatVest;
    const stow = items.filter((i) => i.system?.backpack?.inBackpack && !stowedIn(i) && i.type !== 'storageLocation' && !isContainer(i) && i.type !== 'backpack').map((i) => i.id);
    // a container item that is already there (from the compendium): the old items go into it, nothing is created twice
    const containers = items.filter((i) => isContainer(i));
    if (containers.length) {
        const target = containers.find((i) => i.system?.equipped) ?? containers[0];
        return { kind: spec(target).kind, existing: target.id, name: target.name, capacity: spec(target).capacity, stow, upgrade: null, replace: [] };
    }
    // an old backpack item without container data (type backpack, no kind): it becomes the container, no second item
    const bare = items.find((i) => i.type === 'backpack' && !isContainer(i));
    // the old Combat Vest tool of the compendium is the same physical object as the new container: it is swapped, not counted twice
    const replace = vest && !bare ? items.filter((i) => i.type === 'tool' && i.name === 'Combat Vest' && !i.system?.container?.kind).map((i) => i.id) : [];
    return {
        upgrade: bare?.id ?? null, existing: null, replace,
        kind: vest ? 'combatVest' : 'backpack',
        name: String(legacy.name || (vest ? 'Combat Vest' : 'Backpack')),
        // the old maximum is the capacity (nothing is lost); a vest has its own capacity
        capacity: vest ? KINDS.combatVest.capacity : num(legacy.weight?.max) > 0 ? num(legacy.weight.max) : KINDS.backpack.capacity,
        stow,
    };
}
