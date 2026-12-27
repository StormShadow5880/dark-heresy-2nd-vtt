/**
 * Manufactorum: the catalogue of the system compendia. Built from the compendium INDEX (no document is loaded), cached, rebuilt only when a
 * compendium item or a world item changes. Players may read it (it holds no GM data; availability and modifiers are NOT part of it).
 */
import { effectsOf, getDefaults as getItemEffectDefaults } from '../rules/item-effects.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { MRG_NON_GOODS, tagsFromHint } from '../rules/market/mrg.mjs';
import { TRADABLE_TYPES, buildEntry, catalogIssues, searchCatalog } from '../rules/market/catalog.mjs';

const FIELDS = ['name', 'type', 'img', 'system.price', 'system.availability', 'system.craftsmanship', 'system.class', 'system.type', 'system.weight', 'system.heavy', 'system.heavyUnpowered', `flags.${SYSTEM_ID}.market`, `flags.${SYSTEM_ID}.mrg.tagHint`, `flags.${SYSTEM_ID}.im`];

let cache = null;
let byKey = new Map();
let building = null;

const entryOf = (pack, row) => {
    const market = { ...(row.flags?.[SYSTEM_ID]?.market ?? {}) };
    // MRG goods: a tag hint of the package that means the same as a trade tag becomes the tag list (an own list on the item always wins)
    if (!Array.isArray(market.tags)) {
        const tags = tagsFromHint(row.flags?.[SYSTEM_ID]?.mrg?.tagHint);
        if (tags) market.tags = tags;
    }
    // a cybernetic implant whose effects depend on the quality (data: item-effects.yml) can be bought in several qualities
    const hasQualityEffects = row.type === 'cybernetic' && effectsOf({ name: row.name, system: {}, flags: {} }, getItemEffectDefaults()).some((e) => e.quality);
    return buildEntry({ ...row, uuid: row.uuid ?? `Compendium.${pack.collection}.Item.${row._id}` }, { market, hasQualityEffects });
};

/** All tradable compendium items of the system; built once, then from the cache */
export async function catalog() {
    if (cache) return cache;
    building ??= (async () => {
        const entries = [];
        for (const pack of game.packs) {
            if (pack.documentName !== 'Item' || pack.metadata.packageName !== SYSTEM_ID) continue;
            if (MRG_NON_GOODS.includes(pack.metadata.name)) continue; // curios and services are no goods (own tabs)
            const index = await pack.getIndex({ fields: FIELDS });
            for (const row of index) if (TRADABLE_TYPES.includes(row.type)) entries.push(entryOf(pack, row));
        }
        cache = entries;
        byKey = new Map(entries.map((e) => [e.key, e]));
        building = null;
        return entries;
    })();
    return building;
}

/** The catalogue entry of a compendium key, from the built cache (null while it is not built or when the item is unknown). Synchronous. */
export const entryByKey = (key) => byKey.get(key) ?? null;

export const invalidateCatalog = () => {
    cache = null;
    byKey = new Map();
    building = null;
};

export const searchItems = async (filter, options) => searchCatalog(await catalog(), filter, options);
export const catalogReport = async () => catalogIssues(await catalog());

/** Entries are rebuilt when items in the compendia of the system change */
export function initCatalog() {
    for (const hook of ['createItem', 'updateItem', 'deleteItem']) Hooks.on(hook, (item) => item.pack?.startsWith(SYSTEM_ID) && invalidateCatalog());
}
