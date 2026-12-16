/**
 * Manufactorum: the migration of an existing world to the eleven availability stages (Foundry side of rules/market/migration.mjs).
 * It is NEVER started by itself: the stored data is read correctly as it is (modifiers are converted when they are read), and a GM runs the
 * migration by hand when the table is ready (dry run first, then the real run with a backup that can be restored).
 *   game.dh2Market.migration.dryRun()   report only, nothing is written
 *   game.dh2Market.migration.run()      asks for confirmation, makes a backup (world setting + file download), migrates, verifies
 *   game.dh2Market.migration.restore(i) puts a backup back (i = 0 is the newest)
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { backupBundle, migrateWorld, needsMigration, restoreBundle, verifyMigration } from '../rules/market/migration.mjs';
import { marketState, replaceMarketState } from './location-store.mjs';
import { storedAvailability } from './availability-service.mjs';
import { SALES, storedSales } from './sale-service.mjs';
import { writeFresh } from './fresh.mjs';
import { AVAILABILITY } from './availability-service.mjs';

export const MIGRATION = 'market-migration';
const KEEP = 3;
const T = (k, d) => tr(`DH2.Market.${k}`, d);

export function registerMigrationSettings() {
    game.settings.register(SYSTEM_ID, MIGRATION, { scope: 'world', config: false, type: Object, default: { backups: [], log: [] } });
}
const stored = () => ({ backups: [], log: [], ...(game.settings.get(SYSTEM_ID, MIGRATION) ?? {}) });

const gather = () => ({ state: JSON.parse(JSON.stringify(marketState())), availability: storedAvailability(), sales: storedSales() });

const report = (r, title) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${foundry.utils.escapeHTML(title)}</div><pre class="dh-note" style="white-space:pre-wrap">${foundry.utils.escapeHTML(JSON.stringify(r, null, 2))}</pre></div>`, whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id) });

/** Report only; nothing is written. Returns the report (also whispered to the GMs). */
export async function dryRun() {
    if (!game.user.isGM) return null;
    const before = gather();
    const { data, report: r } = migrateWorld(before);
    const problems = verifyMigration(before, data);
    const out = { ...r, needed: needsMigration(r), problems };
    await report(out, T('Migration.DryRun'));
    return out;
}

/** Makes the migration permanent: backup first, verification before anything is written */
export async function run({ confirm = true } = {}) {
    if (!game.user.isGM) return null;
    const before = gather();
    const { data, report: r } = migrateWorld(before);
    if (!needsMigration(r)) return (ui.notifications.info(T('Migration.Nothing')), { ...r, done: false });
    const problems = verifyMigration(before, data);
    if (problems.length) return (await report({ problems }, T('Migration.Refused')), { ...r, done: false, problems });
    if (confirm) {
        const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Migration.Title') }, content: `<p>${foundry.utils.escapeHTML(T('Migration.Confirm'))}</p>`, rejectClose: false });
        if (!ok) return { ...r, done: false };
    }
    const backup = backupBundle(before, { at: game.time?.worldTime ?? null, note: 'before eleven-stage migration' });
    const s = stored();
    await game.settings.set(SYSTEM_ID, MIGRATION, { ...s, backups: [backup, ...s.backups].slice(0, KEEP) });
    foundry.utils.saveDataToFile(JSON.stringify(backup, null, 2), 'application/json', `dh2-market-backup-${Date.now()}.json`);
    await replaceMarketState(data.state);
    await writeFresh(AVAILABILITY, { ...data.availability, rev: storedAvailability().rev });
    await writeFresh(SALES, { ...data.sales, rev: storedSales().rev });
    const now = stored();
    await game.settings.set(SYSTEM_ID, MIGRATION, { ...now, log: [...now.log, { id: r.id, at: game.time?.worldTime ?? null, report: r }].slice(-10) });
    await report(r, T('Migration.Done'));
    return { ...r, done: true };
}

/** Puts back the backup `index` (0 = newest) */
export async function restore(index = 0) {
    if (!game.user.isGM) return null;
    const data = restoreBundle(stored().backups[index]);
    if (!data) return (ui.notifications.warn(T('Migration.NoBackup')), null);
    if (data.state) await replaceMarketState(data.state);
    if (data.availability) await writeFresh(AVAILABILITY, { ...data.availability, rev: storedAvailability().rev });
    if (data.sales) await writeFresh(SALES, { ...data.sales, rev: storedSales().rev });
    ui.notifications.info(T('Migration.Restored'));
    return data;
}

export const migrationApi = { dryRun, run, restore };
