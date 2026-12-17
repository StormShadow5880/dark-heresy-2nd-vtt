/**
 * The items of the pack sources with the `_id` that the build (gulpfile.js compilePacks) gives them. Same algorithm: sha1 of
 * `folder:name:counter`, base64 stripped to 16 characters, one counter per folder, a collision takes the next counter. Files sorted by name. The MRG goods (own `_id`) are left out unless `{ mrg: true }`.
 * Used to check the approved market list against the sources without a build; scripts/market-list/verify-build.mjs checks the real build.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';

export const stableId = (pack, name, index) => crypto.createHash('sha1').update(`${pack}:${name}:${index}`).digest('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);

export function sourceItems(root = 'src/packs', packs = null, { mrg = false } = {}) {
    const out = [];
    const prices = yaml.load(fs.readFileSync('src/data/item-prices.yml', 'utf8')) ?? {}; // the build writes the prices of this file into system.price
    for (const folder of fs.readdirSync(root).sort()) {
        if (!fs.statSync(path.join(root, folder)).isDirectory() || (packs && !packs.includes(folder))) continue;
        const seen = new Set();
        let counter = 0;
        for (const file of fs.readdirSync(path.join(root, folder)).filter((f) => f.endsWith('.yml')).sort()) {
            for (const doc of yaml.loadAll(fs.readFileSync(path.join(root, folder, file), 'utf8')).filter(Boolean)) {
                if (doc.data !== undefined && doc.system === undefined) {
                    doc.system = doc.data; // the build renames the legacy `data` to `system`
                    delete doc.data;
                }
                if (prices[folder]?.[doc.name] && doc.type !== 'RollTable') (doc.system ??= {}).price = prices[folder][doc.name].price;
                const own = doc._id !== undefined; // a document with its own _id (the MRG goods) does not move the counter
                doc._id = doc._id ?? stableId(folder, doc.name, counter);
                while (seen.has(doc._id)) doc._id = stableId(folder, doc.name, ++counter);
                seen.add(doc._id);
                if (!own) counter++;
                // the MRG goods are not part of the approved market list / price list: their market data stands in their own flags
                if (!mrg && doc.flags?.['dark-heresy-2nd']?.mrg) continue;
                out.push({ pack: folder, id: doc._id, uuid: `Compendium.dark-heresy-2nd.${folder}.Item.${doc._id}`, name: doc.name, doc });
            }
        }
    }
    return out;
}
