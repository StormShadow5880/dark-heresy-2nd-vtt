#!/usr/bin/env node
/**
 * Checks the REAL build (build/dark-heresy-2nd/packs, made by `npm run build`) against the approved market list:
 * every one of the 377 UUIDs exists exactly once in the compiled compendia, the names agree, the market flags are written as the list says,
 * the DH2 availability and the price of every item are untouched, and the build holds no tradable item that the list does not know.
 * Usage: npm run build && node scripts/market-list/verify-build.mjs [--json]
 */
import fs from 'node:fs';
import { readBuiltPacks } from './read-built-packs.mjs';
import { normalizeStage, STAGES } from '../../src/module/rules/market/stages.mjs';

const list = JSON.parse(fs.readFileSync('src/data/market-list.json', 'utf8'));
const prices = (await import('js-yaml')).default.load(fs.readFileSync('src/data/item-prices.yml', 'utf8'));
const built = await readBuiltPacks(['ammo', 'armour', 'consumables', 'cybernetics', 'tools', 'weapon-mods', 'weapons']);
const byUuid = new Map();
const problems = [];
for (const b of built) {
    if (byUuid.has(b.uuid)) problems.push(`duplicate uuid ${b.uuid}`);
    byUuid.set(b.uuid, b);
}
const rows = [];
const distribution = Object.fromEntries(STAGES.map((s) => [s, { regular: 0, gm: 0 }]));
const access = { regular: 0, gm: 0, none: 0 };
for (const [pack, items] of Object.entries(list.items)) {
    for (const [id, e] of Object.entries(items)) {
        const uuid = `Compendium.dark-heresy-2nd.${pack}.Item.${id}`;
        const b = byUuid.get(uuid);
        if (!b) {
            problems.push(`MISSING in build: ${uuid} (${e.name})`);
            continue;
        }
        if (b.name !== e.name) problems.push(`name differs: ${uuid} list "${e.name}" / build "${b.name}"`);
        const flag = b.doc.flags?.['dark-heresy-2nd']?.market;
        if (!flag) problems.push(`no market flag: ${e.name}`);
        else {
            if (JSON.stringify(flag.tags) !== JSON.stringify(e.tags)) problems.push(`tags differ: ${e.name}`);
            if ((flag.access ?? 'regular') !== (e.access === 'gm' ? 'gm' : 'regular')) problems.push(`access differs: ${e.name}`);
            if ((flag.tradable === false) !== (e.access === 'none')) problems.push(`tradable differs: ${e.name}`);
        }
        const stage = normalizeStage(b.doc.system?.availability);
        if (e.stage && stage !== e.stage) problems.push(`DH2 stage differs from the list: ${e.name} (${b.doc.system?.availability} / ${e.stage})`);
        const wanted = prices[pack]?.[e.name]?.price;
        if (wanted !== undefined && b.doc.system?.price !== wanted) problems.push(`price differs from item-prices.yml: ${e.name}`);
        access[e.access]++;
        if (e.stage) distribution[e.stage][e.access === 'gm' ? 'gm' : 'regular']++;
        rows.push(uuid);
    }
}
const known = new Set(rows);
// the MRG goods (flag mrg) carry their own market data and are not part of the approved list
const unknown = built.filter((b) => !known.has(b.uuid) && !b.doc.flags?.['dark-heresy-2nd']?.mrg);
for (const b of unknown) problems.push(`item of the build that the list does not know: ${b.uuid} (${b.name})`);
const summary = { built: built.length, listed: list.count, matched: rows.length, access, distribution, unknown: unknown.map((b) => b.uuid), problems };
if (process.argv.includes('--json')) console.log(JSON.stringify(summary, null, 1));
else {
    console.log(`build holds ${built.length} tradable items, the list ${list.count}, ${rows.length} matched by UUID`);
    console.log('access', access);
    console.table(Object.fromEntries(Object.entries(distribution).map(([k, v]) => [k, { ...v, total: v.regular + v.gm }])));
    console.log(problems.length ? `PROBLEMS (${problems.length}):\n${problems.join('\n')}` : 'UUID check: OK, no problems');
}
process.exit(problems.length ? 1 : 0);
