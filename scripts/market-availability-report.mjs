/**
 * Report of the tradable compendium items after the conversion of the DH2 availability into the four market tiers.
 * Usage: node scripts/market-availability-report.mjs [out.md]   (reads src/packs/*, src/data/item-prices.yml; changes nothing)
 */
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { baseTierOf } from '../src/module/rules/market/availability.mjs';

const TRADABLE = new Set(['weapon', 'armour', 'ammunition', 'consumable', 'drug', 'tool', 'cybernetic', 'weaponModification', 'gear', 'forceField']);
const root = new URL('../src/', import.meta.url);

// prices: { pack: { name: price } }
const prices = {};
let pack = null;
for (const line of readFileSync(new URL('data/item-prices.yml', root), 'utf8').split('\n')) {
    const top = /^([A-Za-z][\w-]*):\s*$/.exec(line);
    if (top) pack = top[1];
    const entry = /^\s+"(.+?)":\s*\{\s*price:\s*(\d+)/.exec(line);
    if (entry && pack) (prices[pack] ??= {})[entry[1]] = Number(entry[2]);
}

const items = [];
for (const dir of readdirSync(new URL('packs/', root))) {
    for (const file of readdirSync(new URL(`packs/${dir}/`, root)).filter((f) => f.endsWith('.yml'))) {
        for (const doc of readFileSync(new URL(`packs/${dir}/${file}`, root), 'utf8').split(/^---\s*$/m)) {
            const type = /^type:\s*(.+)$/m.exec(doc)?.[1]?.trim();
            const name = /^name:\s*(.+)$/m.exec(doc)?.[1]?.trim().replace(/^['"]|['"]$/g, '');
            if (!type || !name || !TRADABLE.has(type)) continue;
            const availability = /^\s+availability:\s*(.*)$/m.exec(doc)?.[1]?.trim().replace(/^['"]|['"]$/g, '') ?? '';
            const price = prices[dir]?.[name] ?? 0;
            items.push({ pack: dir, type, name, availability, price, tier: baseTierOf(availability) });
        }
    }
}

const TIER_LABEL = { widespread: 'Verbreitet', scarce: 'Knapp', rare: 'Selten', exotic: 'Exotisch', none: 'Nicht zuordenbar' };
const count = (list) => {
    const c = { widespread: 0, scarce: 0, rare: 0, exotic: 0, none: 0 };
    for (const i of list) c[i.tier ?? 'none']++;
    return c;
};
const table = (list) => {
    const c = count(list);
    const pct = (n) => (list.length ? `${((n * 100) / list.length).toFixed(1)} %` : '-');
    return ['| Verfügbarkeit | Anzahl | Prozentanteil |', '|---|---:|---:|', ...Object.keys(TIER_LABEL).map((k) => `| ${TIER_LABEL[k]} | ${c[k]} | ${pct(c[k])} |`), `| **Gesamt** | **${list.length}** | |`].join('\n');
};

const priced = items.filter((i) => i.price > 0);
const unknown = items.filter((i) => !i.tier);
const byPack = [...new Set(items.map((i) => i.pack))].sort();
const out = [
    '# Verfügbarkeit der handelbaren Kompendiumsgegenstände (nach der Konvertierung)',
    '',
    'Erzeugt mit `node scripts/market-availability-report.mjs`. Konvertierung: DH2-Verfügbarkeit → vier Marktstufen (Hausregel, `rules/market/availability.mjs`).',
    `Handelbare Typen: ${[...TRADABLE].join(', ')}. Nicht enthalten: Talente, Merkmale, Psikräfte, Angriffsspezialitäten, Aptitudes, Tabellen.`,
    '',
    '## Alle handelbaren Gegenstände',
    '',
    table(items),
    '',
    `## Nur Gegenstände mit Preis in \`item-prices.yml\` (also tatsächlich kaufbar): ${priced.length} von ${items.length}`,
    '',
    table(priced),
    '',
    '## Nach Kompendium',
    '',
    ...byPack.flatMap((p) => [`### ${p}`, '', table(items.filter((i) => i.pack === p)), '']),
    '## Nicht zuordenbar (Erwerb gesperrt)',
    '',
    unknown.length ? unknown.map((i) => `- ${i.pack}: ${i.name} (Verfügbarkeit „${i.availability}“)`).join('\n') : 'Keine.',
    '',
    `## Ohne Preis (nicht kaufbar): ${items.length - priced.length}`,
    '',
    items.filter((i) => !i.price).length > 30 ? 'Die Liste ist lang; mit `--list-unpriced` ausgeben.' : items.filter((i) => !i.price).map((i) => `- ${i.pack}: ${i.name}`).join('\n') || 'Keine.',
    '',
];
if (process.argv.includes('--list-unpriced')) out.push(...items.filter((i) => !i.price).map((i) => `- ${i.pack}: ${i.name}`));
const target = process.argv.find((a) => a.endsWith('.md'));
if (target) writeFileSync(target, out.join('\n'));
else console.log(out.join('\n'));
