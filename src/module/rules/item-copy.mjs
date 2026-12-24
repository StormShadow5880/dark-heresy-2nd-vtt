/**
 * Copying an item with everything inside (pure). Weapons carry their loaded ammunition, weapon modifications and other accessories as
 * NESTED items: complete item data in `flags.dark-heresy-2nd.nested` (the nested ids only have to be unique inside their container).
 * The copy is made from the complete source data (`item.toObject()`), never from the fields of a list row:
 *   - the item gets no id (Foundry makes one), the stored state (clip, condition, effects, flags, nested items) is copied as it is;
 *   - every nested item (also nested in nested ones) gets a NEW id, and every reference to an old nested id inside the copy
 *     (exact id, or an `Item.<id>` part of a uuid) is changed to the new one;
 *   - references to documents outside of the item (e.g. a uuid of a compendium entry or of another actor) stay unchanged;
 *   - effect origins that point to the source item itself are cleared (Foundry sets the origin of the transferred effects of the copy);
 *   - the copy is independent: nothing is shared with the source (deep copies).
 */
const NESTED = ['flags', 'dark-heresy-2nd', 'nested'];
const STRIP = ['_id', '_stats', 'folder', 'sort', 'ownership', 'pack'];

const randomId = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = '';
    for (let i = 0; i < 16; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
};

const deep = (v) => JSON.parse(JSON.stringify(v));

/** Collects the ids of all nested items (any depth) */
export function nestedIds(data, out = []) {
    for (const n of data?.flags?.['dark-heresy-2nd']?.nested ?? []) {
        out.push(n._id);
        nestedIds(n, out);
    }
    return out;
}

/** Replaces references to old ids (exact string, or `Item.<id>` inside a longer uuid) */
export function remap(value, map) {
    if (typeof value === 'string') {
        if (map.has(value)) return map.get(value);
        return value.replace(/Item\.([A-Za-z0-9]{16})(?![A-Za-z0-9])/g, (m, id) => (map.has(id) ? `Item.${map.get(id)}` : m));
    }
    if (Array.isArray(value)) return value.map((v) => remap(v, map));
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, remap(v, map)]));
    return value;
}

/**
 * @param source complete item data (toObject())
 * @param options {{quantity?: number, newId?: () => string}}
 * @returns {{data: object, idMap: Map<string,string>}}
 */
export function cloneItemData(source, { quantity = null, newId = randomId } = {}) {
    const data = deep(source);
    const sourceId = source._id;
    for (const key of STRIP) delete data[key];
    const idMap = new Map();
    for (const old of nestedIds(data)) idMap.set(old, newId());
    // nested ids are replaced where they are defined, every reference follows
    const renumber = (list) => (list ?? []).map((n) => ({ ...n, _id: idMap.get(n._id), flags: n.flags?.['dark-heresy-2nd']?.nested ? { ...n.flags, 'dark-heresy-2nd': { ...n.flags['dark-heresy-2nd'], nested: renumber(n.flags['dark-heresy-2nd'].nested) } } : n.flags }));
    const nested = data.flags?.['dark-heresy-2nd']?.nested;
    if (Array.isArray(nested)) data.flags['dark-heresy-2nd'].nested = renumber(nested);
    const mapped = remap(data, idMap);
    // the effects of the item must not point back to the source
    const clearOrigin = (doc) => {
        for (const e of doc.effects ?? []) if (typeof e.origin === 'string' && sourceId && new RegExp(`Item\\.${sourceId}(?![A-Za-z0-9])`).test(e.origin)) e.origin = null;
        for (const n of doc.flags?.['dark-heresy-2nd']?.nested ?? []) clearOrigin(n);
    };
    clearOrigin(mapped);
    mapped.system = { ...(mapped.system ?? {}) };
    if (quantity !== null) mapped.system.quantity = quantity;
    mapped.system.equipped = false;
    // a copy never points into a container of the giver (the caller sets the link when the contents travel with their container)
    if (mapped.system.backpack) mapped.system.backpack = { ...mapped.system.backpack, inBackpack: false, stowedIn: '' };
    return { data: mapped, idMap };
}

/**
 * Is the created copy complete? Same number of nested items at every level, same names and types, same state (system data of the
 * nested items). Returns the list of problems (empty: complete).
 */
export function verifyCopy(source, copy, idMap = new Map()) {
    const problems = [];
    const walk = (a, b, path) => {
        const an = a?.flags?.['dark-heresy-2nd']?.nested ?? [];
        const bn = b?.flags?.['dark-heresy-2nd']?.nested ?? [];
        if (an.length !== bn.length) return problems.push(`${path}: ${an.length} nested items expected, ${bn.length} found`);
        an.forEach((n, i) => {
            const m = bn[i];
            if (n.name !== m.name || n.type !== m.type) problems.push(`${path}/${n.name}: differs`);
            if (JSON.stringify(remap(n.system, idMap)) !== JSON.stringify(m.system)) problems.push(`${path}/${n.name}: state differs`);
            walk(n, m, `${path}/${n.name}`);
        });
    };
    if (source.name !== copy.name || source.type !== copy.type) problems.push('name or type differs');
    walk(source, copy, source.name);
    return problems;
}
