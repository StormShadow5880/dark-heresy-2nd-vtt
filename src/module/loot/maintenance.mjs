/**
 * GM maintenance of the death records and loot data (system settings -> "Death records and loot data").
 * Shows counts, previews what would go and deletes only after the GM confirms. Valid records, open boards and duplicate protection stay.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import * as store from './death-store.mjs';
import { cleanup, report } from '../rules/loot/maintenance.mjs';
import { readLog, currentBoard } from './loot-service.mjs';

const T = (k, p) => tr(`DH2.Maintenance.${k}`, p);
const exists = (uuid) => { try { return !!fromUuidSync(uuid); } catch { return false; } };

export async function openMaintenance() {
    if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
    const all = await store.readAll();
    const board = currentBoard();
    const open = board?.status === 'open' || board?.status === 'draft' ? [board.id] : [];
    const r = report({ store: all, tokenExists: exists, openBoardIds: open, logEntries: readLog().length });
    const tokensWithRecord = (canvas?.scene?.tokens ?? []).filter?.((t) => t.getFlag(SYSTEM_ID, 'deathRecord')).length ?? 0;
    const kb = (r.size / 1024).toFixed(1);
    const row = (k, v) => `<tr><td>${foundry.utils.escapeHTML(T(k))}</td><td><b>${v}</b></td></tr>`;
    const content = `<table>${row('Records', r.records)}${row('Processed', r.processed)}${row('Logs', r.logEntries)}${row('Orphans', r.orphans.length)}${row('SceneTokens', tokensWithRecord)}${row('Size', `${kb} KB`)}${row('Removable', r.removable.length)}</table><p>${foundry.utils.escapeHTML(T('Hint'))}</p>`;
    if (!r.removable.length) return foundry.applications.api.DialogV2.prompt({ window: { title: T('Title') }, content, ok: { label: T('Close') } });
    const go = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Title') }, content: `${content}<p><b>${foundry.utils.escapeHTML(T('Confirm', { n: r.removable.length }))}</b></p>`, rejectClose: false });
    if (!go) return;
    let removed = 0;
    await store.mutate((cur) => { const c = cleanup(cur, r.removable, open, exists); removed = c.removed; return c.store; });
    ui.notifications.info(T('Done', { n: removed }));
}

/** Settings menu entry: a tiny application that only opens the dialog */
export function registerMaintenanceMenu() {
    const Base = foundry.applications.api.ApplicationV2;
    class MaintenanceMenu extends Base {
        async render() { openMaintenance(); return this; }
    }
    game.settings.registerMenu(SYSTEM_ID, 'lootMaintenance', { name: 'DH2.Maintenance.Title', label: 'DH2.Maintenance.Open', hint: 'DH2.Maintenance.Hint', icon: 'fa-solid fa-broom', type: MaintenanceMenu, restricted: true });
}
