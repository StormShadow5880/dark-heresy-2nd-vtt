/**
 * Manufactorum 2.0: the migration (GM, once per world, idempotent). Non-destructive: a backup of the market data is stored first; nothing old is deleted.
 *  1. the stored market state gets its trade mode (closed) - the readers add it anyway, this writes it down;
 *  2. waiting orders of the old queue (flag `marketQueue`) become unbinding orders of the new system (the old flag stays);
 *  3. a report is kept in the GM journal and written to the console.
 * The stored availability / stock results need no change: their keys already are `<uuid>|<variant>`, which are the quality variants.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import { marketState, readPrivate, replaceMarketState, writePrivate } from './location-store.mjs';
import { AVAILABILITY } from './availability-service.mjs';
import { STOCK } from './stock-service.mjs';
import { QUEUE_FLAG } from '../rules/market/order-queue.mjs';
import { REQUEST_FLAG, migrateQueue, readRequests } from '../rules/market/orders.mjs';
import { emptyTrade } from '../rules/market/trade-mode.mjs';

export const MIGRATION_VERSION = 1;
const SETTING = 'marketMigration2';

export function registerMigration2Setting() {
    game.settings.register(SYSTEM_ID, SETTING, { scope: 'world', config: false, type: Number, default: 0 });
}

export async function migrateManufactorum2({ force = false } = {}) {
    if (!game.user.isGM || !isExecutor()) return null;
    if (!force && Number(game.settings.get(SYSTEM_ID, SETTING)) >= MIGRATION_VERSION) return null;
    const at = Date.now();
    const state = marketState();
    // 1. backup first (the old data stays recoverable from the GM journal)
    const raw = (name) => foundry.utils.deepClone(game.settings.get(SYSTEM_ID, name) ?? null);
    await writePrivate('market-backup-v2', { ...readPrivate('market-backup-v2'), [at]: { state: raw('market-state'), availability: raw(AVAILABILITY), stock: raw(STOCK) } });
    const report = { at, tradeAdded: false, queues: 0, migrated: 0, skipped: 0 };
    // 2. trade mode
    if (!state.trade || !['closed', 'orders', 'open'].includes(state.trade.mode)) {
        await replaceMarketState({ ...state, trade: emptyTrade() });
        report.tradeAdded = true;
    }
    // 3. waiting orders of the old queue
    for (const actor of game.actors.filter((a) => a.type === 'acolyte')) {
        const queue = actor.getFlag(SYSTEM_ID, QUEUE_FLAG);
        if (!Array.isArray(queue) || !queue.length) continue;
        report.queues += 1;
        const existing = actor.getFlag(SYSTEM_ID, REQUEST_FLAG);
        const m = migrateQueue(queue, existing, { marketId: state.activeId, marketGeneration: state.visit?.visitId });
        report.skipped += m.skipped;
        if (!m.requests.length) continue;
        await actor.setFlag(SYSTEM_ID, REQUEST_FLAG, [...readRequests(existing), ...m.requests.map((r) => ({ ...r, actorId: actor.id }))]);
        report.migrated += m.migrated;
    }
    await writePrivate('market-migration-report', { ...readPrivate('market-migration-report'), [at]: report });
    await game.settings.set(SYSTEM_ID, SETTING, MIGRATION_VERSION);
    console.info('Dark Heresy 2e | Manufactorum 2.0 migration', report);
    ui.notifications.info(tr('DH2.Market.Migration.Done', { orders: report.migrated }));
    return report;
}
