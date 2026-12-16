/**
 * Reads the compiled compendia of the build (build/dark-heresy-2nd/packs) and returns the item documents: { pack, id, uuid, name, doc }.
 * Used by the UUID check (test/market-list.test.mjs, scripts/market-list/verify-build.mjs). Needs `npm run build` first.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const BUILD_PACKS = path.resolve('build/dark-heresy-2nd/packs');
export const SYSTEM_PACK_PREFIX = 'Compendium.dark-heresy-2nd';

export async function readBuiltPacks(packs = null) {
    const { extractPack } = await import('@foundryvtt/foundryvtt-cli');
    const out = [];
    const names = fs.readdirSync(BUILD_PACKS).filter((n) => !packs || packs.includes(n));
    for (const pack of names) {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), `dh2-${pack}-`));
        try {
            await extractPack(path.join(BUILD_PACKS, pack), tmp, { yaml: false, log: false });
            for (const f of fs.readdirSync(tmp).filter((x) => x.endsWith('.json'))) {
                const doc = JSON.parse(fs.readFileSync(path.join(tmp, f), 'utf8'));
                if (!doc._id || !doc.type) continue;
                out.push({ pack, id: doc._id, uuid: `${SYSTEM_PACK_PREFIX}.${pack}.Item.${doc._id}`, name: doc.name, doc });
            }
        } finally {
            fs.rmSync(tmp, { recursive: true, force: true });
        }
    }
    return out;
}
