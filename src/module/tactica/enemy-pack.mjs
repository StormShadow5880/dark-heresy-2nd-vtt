/**
 * Enemy compendium of the world: one Actor compendium (world.enemies) with folders Faction -> Role.
 * It lives in the world, not in the system: a system update must not touch the own creatures. The Tactica Imperialis reads
 * every readable Actor compendium, so enemies stored here appear in its enemy database at once.
 * Nothing changes on existing actors until the GM stores one (button on the NPC sheet or game.dh.enemyPack.*).
 */
import { normalizeRole } from './encounter.mjs';
import { resetEnemyIndex } from './world.mjs';
import { tr } from '../i18n.mjs';

export const PACK_NAME = 'enemies';
export const PACK_ID = `world.${PACK_NAME}`;
const L = (k, d) => tr(`DH2.Tactica.${k}`, d);

/** Pure: the folder path of an NPC: [faction name or null, role key] (role: troop when none is set) */
export function folderPathOf(system) {
    const faction = String(system?.faction ?? '').trim();
    return [faction || null, normalizeRole(system?.type) ?? 'troop'];
}

/** Pure: the same enemy = same name in the same folder */
export const sameEnemy = (a, b) => String(a.name).trim().toLowerCase() === String(b.name).trim().toLowerCase() && (a.folder ?? null) === (b.folder ?? null);

const packOf = () => game.packs.get(PACK_ID) ?? null;

/** The enemy compendium; created when missing (GM only) */
export async function ensureEnemyPack() {
    if (!game.user.isGM) return null;
    let pack = packOf();
    if (pack) return pack;
    const Collection = foundry.documents?.collections?.CompendiumCollection ?? CompendiumCollection;
    pack = await Collection.createCompendium({ type: 'Actor', label: L('EnemyPackLabel'), name: PACK_NAME });
    return pack;
}

async function folderIn(pack, name, parent) {
    const parentId = parent?.id ?? null;
    const found = pack.folders.find((f) => f.name === name && (f._source?.folder ?? null) === parentId);
    if (found) return found;
    return Folder.create({ name, type: 'Actor', folder: parentId }, { pack: pack.collection });
}

/** The target folder of an NPC (Faction -> Role), created when missing */
export async function enemyFolder(pack, system) {
    const [faction, role] = folderPathOf(system);
    const top = await folderIn(pack, faction ?? L('NoFaction'), null);
    return folderIn(pack, L(`Role.${role}`), top);
}

async function existingIn(pack, name, folderId) {
    const index = await pack.getIndex({ fields: ['folder'] });
    return index.find((e) => sameEnemy(e, { name, folder: folderId })) ?? null;
}

/**
 * Stores one NPC in the enemy compendium. options.remove: delete the world actor afterwards; options.ask: ask before replacing.
 * @returns {{ok: boolean, status: 'stored'|'skipped'|'cancelled'|'locked'|'no-npc', path?: string}}
 */
export async function storeEnemy(actor, { remove = false, ask = true } = {}) {
    if (!game.user.isGM || actor?.type !== 'npc') return { ok: false, status: 'no-npc' };
    const pack = await ensureEnemyPack();
    if (!pack) return { ok: false, status: 'no-npc' };
    if (pack.locked) {
        ui.notifications.warn(L('PackLocked'));
        return { ok: false, status: 'locked' };
    }
    const folder = await enemyFolder(pack, actor.system);
    const path = [folder.folder?.name, folder.name].filter(Boolean).join(' / ');
    const same = await existingIn(pack, actor.name, folder.id);
    if (same) {
        if (!ask) return { ok: false, status: 'skipped', path };
        const replace = await foundry.applications.api.DialogV2.confirm({ window: { title: L('StoreTitle') }, content: `<p>${foundry.utils.escapeHTML(L('ReplaceText', { name: actor.name, path }))}</p>`, rejectClose: false });
        if (!replace) return { ok: false, status: 'cancelled', path };
        await (await pack.getDocument(same._id))?.delete();
    }
    const data = actor.toObject();
    delete data._id;
    data.folder = folder.id;
    await Actor.implementation.create(data, { pack: pack.collection });
    if (remove) await actor.delete();
    resetEnemyIndex();
    return { ok: true, status: 'stored', path };
}

/** Button of the NPC sheet: ask copy or move, then store */
export async function storeEnemyDialog(actor) {
    const choice = await foundry.applications.api.DialogV2.wait({
        window: { title: L('StoreTitle') },
        content: `<p>${foundry.utils.escapeHTML(L('StoreText', { name: actor.name }))}</p>`,
        buttons: [
            { action: 'copy', label: L('StoreCopy'), default: true },
            { action: 'move', label: L('StoreMove') },
            { action: 'cancel', label: L('Cancel') },
        ],
        rejectClose: false,
    });
    if (!choice || choice === 'cancel') return null;
    const r = await storeEnemy(actor, { remove: choice === 'move' });
    if (r.ok) ui.notifications.info(L('Stored', { name: actor.name, path: r.path }));
    return r;
}

/** All NPCs of the world into the compendium (copies; existing entries are skipped) */
export async function storeAllEnemies({ remove = false } = {}) {
    let stored = 0;
    let skipped = 0;
    for (const actor of [...game.actors].filter((a) => a.type === 'npc')) {
        const r = await storeEnemy(actor, { remove, ask: false });
        if (r.ok) stored++;
        else skipped++;
    }
    ui.notifications.info(L('StoreAllDone', { n: stored, skipped }));
    return { stored, skipped };
}

export const openEnemyPack = async () => (await ensureEnemyPack())?.render(true);
