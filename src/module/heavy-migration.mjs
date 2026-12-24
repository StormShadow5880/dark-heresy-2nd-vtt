/** Heavy (X): preview and apply for existing world / character items (the rules are in rules/heavy-migration.mjs). GM only, idempotent. */
import { isExecutor } from './actions/gm-executor.mjs';
import { SYSTEM_ID } from './system-id.mjs';
import { plan, summary, TYPES } from './rules/heavy-migration.mjs';
import { tr } from './i18n.mjs';

const holders = () => [
    ...[game.items],
    ...game.actors.contents.map((a) => a.items),
    ...game.scenes.contents.flatMap((s) => s.tokens.filter((t) => !t.actorLink && t.actor).map((t) => t.actor.items)),
];

async function compendium() {
    const out = [];
    for (const pack of game.packs.filter((p) => p.metadata.packageName === SYSTEM_ID && p.documentName === 'Item')) {
        const index = await pack.getIndex({ fields: ['system.heavy', 'system.heavyUnpowered', 'type'] });
        for (const e of index) if (TYPES.includes(e.type)) out.push({ uuid: e.uuid ?? `Compendium.${pack.collection}.Item.${e._id}`, name: e.name, type: e.type, heavy: e.system?.heavy, heavyUnpowered: e.system?.heavyUnpowered });
    }
    return out;
}

const rowsOf = () => holders().flatMap((collection) => collection.contents.filter((i) => TYPES.includes(i.type)).map((i) => ({
    id: i.id,
    holder: collection.parent?.uuid ?? 'world',
    name: i.name,
    type: i.type,
    sourceUuid: i._stats?.compendiumSource ?? i.flags?.core?.sourceId ?? null,
    heavy: i._source?.system?.heavy,
    heavyUnpowered: i._source?.system?.heavyUnpowered,
    manual: !!i.getFlag(SYSTEM_ID, 'heavyManual'),
})));

export const previewHeavy = async () => plan(rowsOf(), await compendium());

/** Applies the updates of a preview (again: it is computed fresh) and returns how many items changed */
export async function applyHeavy() {
    if (!isExecutor()) { ui.notifications.warn(tr('DH2.Heavy.MigrationGm')); return 0; }
    const p = await previewHeavy();
    const byHolder = new Map();
    for (const u of p.updates) byHolder.set(u.holder, [...(byHolder.get(u.holder) ?? []), { _id: u.id, 'system.heavy': u.to.heavy, 'system.heavyUnpowered': u.to.heavyUnpowered }]);
    let changed = 0;
    for (const [holder, updates] of byHolder) {
        const parent = holder === 'world' ? null : await fromUuid(holder);
        try {
            await Item.updateDocuments(updates, { parent });
            changed += updates.length;
        } catch (e) {
            console.warn('Dark Heresy 2e | heavy migration', e);
        }
    }
    return changed;
}

/** The dialog: shows the preview and applies on request */
export async function offerHeavyMigration({ always = false } = {}) {
    if (!game.user.isGM) return;
    const p = await previewHeavy();
    if (!always && !p.updates.length && !p.unclear.length) return;
    const list = (rows, f) => (rows.length ? `<ul>${rows.slice(0, 40).map((r) => `<li>${foundry.utils.escapeHTML(r.name)}${f ? ` <small>${f(r)}</small>` : ''}</li>`).join('')}${rows.length > 40 ? `<li>… ${rows.length - 40}</li>` : ''}</ul>` : '');
    const ok = await foundry.applications.api.DialogV2.confirm({
        window: { title: tr('DH2.Heavy.MigrationTitle') },
        content: `<p>${foundry.utils.escapeHTML(summary(p))}</p>${list(p.updates, (r) => `${r.from.heavy}/${r.from.heavyUnpowered} → ${r.to.heavy}/${r.to.heavyUnpowered}`)}${p.unclear.length ? `<p>${tr('DH2.Heavy.MigrationUnclear')}</p>${list(p.unclear)}` : ''}`,
        yes: { label: tr('DH2.Heavy.MigrationApply'), disabled: !p.updates.length },
        no: { label: tr('DH2.Heavy.MigrationLater') },
        rejectClose: false,
    });
    if (ok && p.updates.length) ui.notifications.info(tr('DH2.Heavy.MigrationDone', { n: await applyHeavy() }));
}
