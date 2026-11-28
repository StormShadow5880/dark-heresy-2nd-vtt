// Generates src/packs/ammo/standard.yml: one "Standard Ammunition (<weapon>)" magazine for every ranged weapon of the compendium that
// uses a magazine. Standard ammunition uses the base profile of the weapon (no effects) and fits only that weapon, with its magazine size.
// The names do not claim a book term. Run: node scripts/build-standard-ammo.mjs
import fs from 'node:fs';
import yaml from 'js-yaml';

const weapons = yaml.loadAll(fs.readFileSync('src/packs/weapons/weapons.yml', 'utf8')).filter(Boolean);
const seen = new Set();
const out = [];
for (const w of weapons) {
    const d = w.data ?? w.system ?? {};
    const cap = Number(d.clip?.max ?? 0);
    const reload = String(d.reload ?? '').trim();
    if (!(cap > 0) || !reload || reload === 'N/A') continue;
    if (String(d.class ?? '').toLowerCase() === 'melee' || String(d.class ?? '').toLowerCase() === 'thrown') continue;
    const key = `${w.name}|${cap}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
        name: `Standard Ammunition (${w.name})`,
        type: 'ammunition',
        img: 'systems/dark-heresy-2nd/icons/items/ammo/ammo_06.PNG',
        data: {
            availability: d.availability ?? 'Common',
            effect: '',
            special: {},
            weapon_type: w.name,
            weight: 0,
            description: 'Standard ammunition: the base profile of the weapon, no modifiers. Generated from the weapon data; the magazine size is the one of the weapon.',
            rounds: -1,
            capacity: cap,
            compat: { names: [w.name] },
            effects: [],
            verification: 'standard',
            source: 'Generated from the weapon data of this system (no printed term).',
        },
    });
}
const text = out.map((doc) => yaml.dump(doc, { lineWidth: -1, noRefs: true })).join('---\n');
fs.writeFileSync('src/packs/ammo/standard.yml', text);
console.log(`${out.length} standard magazines`);
