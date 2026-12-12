/**
 * Manufactorum: the catalogue of the system compendia. Built from the compendium INDEX (no document is loaded), cached, rebuilt only when a
 * compendium item or a world item changes. Players may read it (it holds no GM data; availability and modifiers are NOT part of it).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { TRADABLE_TYPES, buildEntry, catalogIssues, searchCatalog } from '../rules/market/catalog.mjs';

const FIELDS = ['name', 'type', 'img', 'system.price', 'system.availability', 'system.craftsmanship', 'system.class', 'system.type', 'system.weight', `flags.${SYSTEM_ID}.market`];

let cache = null;
let building = null;

const entryOf = (pack, row) => {
    const market = row.flags?.[SYSTEM_ID]?.market ?? {};
    return buildEntry({ ...row, uuid: row.uuid ?? `Compendium.${pack.collection}.Item.${row._id}` }, { explicitTier: market.availability ?? null, itemTags: Array.isArray(market.tags) ? market.tags : null });
};

/** All tradable compendium items of the system; built once, then from the cache */
export async function catalog() {
    if (cache) return cache;
    building ??= (async () => {
        const entries = [];
        for (const pack of game.packs) {
            if (pack.documentName !== 'Item' || pack.metadata.packageName !== SYSTEM_ID) continue;
            const index = await pack.getIndex({ fields: FIELDS });
            for (const row of index) if (TRADABLE_TYPES.includes(row.type)) entries.push(entryOf(pack, row));
        }
        cache = entries;
        building = null;
        return entries;
    })();
    return building;
}

export const invalidateCatalog = () => {
    cache = null;
    building = null;
};

export const searchItems = async (filter, options) => searchCatalog(await catalog(), filter, options);
export const catalogReport = async () => catalogIssues(await catalog());

/** Entries are rebuilt when items in the compendia of the system change */
export function initCatalog() {
    for (const hook of ['createItem', 'updateItem', 'deleteItem']) Hooks.on(hook, (item) => item.pack?.startsWith(SYSTEM_ID) && invalidateCatalog());
}
