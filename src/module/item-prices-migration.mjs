/** Once per world: items that exist already (world items, items of characters and of unlinked tokens) get the price of their compendium item */
import { isExecutor } from './actions/gm-executor.mjs';
import { SYSTEM_ID } from './system-id.mjs';
import { buildPriceIndex, priceUpdates } from './rules/item-prices.mjs';

export const SETTING = 'itemPricesMigrated';

export async function migrateItemPrices() {
    if (!isExecutor()) return 0;
    if (game.settings.get(SYSTEM_ID, SETTING)) return 0;
    const entries = [];
    for (const pack of game.packs.filter((p) => p.metadata.packageName === SYSTEM_ID && p.documentName === 'Item')) {
        const index = await pack.getIndex({ fields: ['system.price', 'type'] });
        for (const e of index) entries.push({ name: e.name, type: e.type, price: e.system?.price });
    }
    const prices = buildPriceIndex(entries);
    if (!prices.size) return 0; // the compendium has no prices (yet): try again at the next start
    const holders = [
        game.items,
        ...game.actors.contents.map((a) => a.items),
        ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor.items)),
    ];
    let changed = 0;
    for (const items of holders) {
        const rows = items.contents.map((i) => ({ id: i.id, name: i.name, type: i.type, price: i.system?.price }));
        const updates = priceUpdates(rows, prices).map((u) => ({ _id: u.id, 'system.price': u.price }));
        if (!updates.length) continue;
        try {
            await Item.updateDocuments(updates, { parent: items.parent ?? null });
            changed += updates.length;
        } catch (e) {
            console.warn('Dark Heresy 2e | item price migration', e);
        }
    }
    await game.settings.set(SYSTEM_ID, SETTING, true);
    return changed;
}
