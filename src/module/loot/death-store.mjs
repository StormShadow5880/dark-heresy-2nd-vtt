/**
 * GM-only store of the SECRET part of the death records and of the loot damage rolls (Foundry glue).
 * Why: flags on a token document are readable by every client; the wounds of an enemy, its role and the D100 rolls of the loot damage are not for the players.
 * The token carries only the public part (rules/death-record.mjs publicPart); this journal (ownership NONE: it is not even sent to players) holds
 *   { [deathId]: { tokenUuid, record (full), results: { [originKey]: result }, boardId, at } }
 * Entries of deleted tokens are found by the maintenance (loot/maintenance.mjs); nothing is deleted without the GM's confirmation.
 */
import { SYSTEM_ID } from '../system-id.mjs';

const NAME = 'Dark Heresy: death records (GM only)';
const FLAG = 'deathSecrets';

async function doc({ create = false } = {}) {
    let d = game.journal?.find((j) => j.getFlag(SYSTEM_ID, 'deathStore'));
    if (!d && create && game.user.isGM) d = await JournalEntry.create({ name: NAME, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { [SYSTEM_ID]: { deathStore: true } } });
    return d ?? null;
}

/** All entries (GM client only; a player gets {}) */
export async function readAll() {
    const d = await doc();
    try { return JSON.parse(d?.getFlag(SYSTEM_ID, FLAG) ?? '{}'); } catch { return {}; }
}

let chain = Promise.resolve();
/** Changes the whole map in one serialised step (two writers never overwrite each other) */
export function mutate(fn) {
    chain = chain.then(async () => {
        const d = await doc({ create: true });
        if (!d) return null;
        let all = {};
        try { all = JSON.parse(d.getFlag(SYSTEM_ID, FLAG) ?? '{}'); } catch { all = {}; }
        const next = (await fn(all)) ?? all;
        await d.setFlag(SYSTEM_ID, FLAG, JSON.stringify(next));
        return next;
    }).catch((e) => { console.error('Dark Heresy 2e | death store', e); return null; });
    return chain;
}

export const entryOf = async (deathId) => (await readAll())[deathId] ?? null;
export const sizeOf = (all) => JSON.stringify(all ?? {}).length;
