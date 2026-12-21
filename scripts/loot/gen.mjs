// Writes the loot tables: src/packs/loot-tables/loot.yml (RollTables) and docs/loot-tables.md (the same tables as text).
// Run: node scripts/loot/gen.mjs
// Every item is looked up in its compendium source (name AND availability); the odds follow rules/loot/table-builder.mjs.
// HOUSE RULE: the rulebook has no loot tables. The themes, the "nothing" shares and the money are the proposal of the project.
import fs from 'node:fs';
import yaml from 'js-yaml';
import { buildTable, averageMoney, TIER_WEIGHT } from '../../src/module/rules/loot/table-builder.mjs';

const C = 'consumables', T = 'tools', W = 'weapons', A = 'armour', M = 'ammo';

// nothing: percent of "nothing";  money: [[percent, formula]];  pool: [pack, name, theme factor (default 1), quantity formula (default 1)]
const SPECS = [
  { type: 'human', name: 'Loot: Human', description: 'Personal belongings of ordinary humans: citizens, workers, mercenaries, guards, bandits.',
    nothing: 20, money: [[22, '1d10*5'], [3, '2d10*10']],
    pool: [[C, 'Ration Pack'], [C, 'Recaf'], [C, 'Lho-Sticks'], [C, 'Stimm'], [C, 'Amasec', 0.6], [C, 'Tranq', 0.5], [T, 'Medi-kit'], [T, 'Glow-globe/stab light'], [T, 'Chrono', 0.6], [T, 'Writing Kit', 0.5],
      [T, 'Multikey', 1.5], [T, 'Dataslate', 0.8], [W, 'Knife'], [W, 'Stub Revolver', 0.6], [W, 'Autopistol', 0.5], [W, 'Frag Grenade', 0.8], [W, 'Smoke Grenade', 0.5], [A, 'Heavy Leathers', 0.5], [A, 'Flak Vest', 0.4]] },
  { type: 'soldier', name: 'Loot: Soldier', description: 'Imperial Guard, planetary defence forces, Arbites, enforcers: issued field kit and personal effects.',
    nothing: 15, money: [[15, '1d10*5']],
    pool: [[C, 'Ration Pack', 1.3], [C, 'Recaf', 1.3], [C, 'Lho-Sticks'], [C, 'Stimm', 0.6], [T, 'Medi-kit'], [T, 'Field Suture', 0.7], [T, 'Weapon Maintenance Kit', 0.8], [T, 'Magnoculars', 0.6], [T, 'Vox-caster', 0.5], [T, 'Auspex/Scanner', 0.5],
      [T, 'Glow-globe/stab light'], [W, 'Frag Grenade', 1.2], [W, 'Smoke Grenade', 0.8], [W, 'Stun Grenade', 0.6], [W, 'Krak Grenade', 0.6], [W, 'Laspistol', 0.8], [W, 'Lasgun', 0.8], [M, 'Standard Ammunition (Lasgun)', 1.2, '2'],
      [M, 'Standard Ammunition (Laspistol)', 0.8], [W, 'Chainsword', 0.4], [W, 'Shock Maul', 0.5], [W, 'Truncheon', 0.5], [T, 'Manacles', 0.4], [A, 'Flak Vest'], [A, 'Flak Helmet'], [A, 'Flak Gauntlets', 0.8], [A, 'Imperial Guard Flak Armour', 0.7]] },
  { type: 'gang', name: 'Loot: Gang / criminal', description: 'Hive gangers, smugglers, outlaws, scum: cheap weapons, stimulants and cash.',
    nothing: 18, money: [[24, '1d10*5'], [5, '2d10*10']],
    pool: [[W, 'Knife', 1.3], [W, 'Stub Revolver'], [W, 'Stub Automatic', 0.8], [W, 'Autopistol', 0.8], [W, 'Shotgun', 0.6], [W, 'Hand Cannon', 0.6], [W, 'Sword', 0.5], [W, 'Whip', 0.4], [W, 'Truncheon', 0.5], [W, 'Frag Grenade', 0.6], [W, 'Stun Grenade', 0.4],
      [M, 'Standard Ammunition (Stub Revolver)', 0.8, '2'], [M, 'Standard Ammunition (Autopistol)', 0.7], [C, 'Stimm'], [C, 'Spook', 1.2], [C, 'Slaught', 1.2], [C, 'Obscura', 0.8], [C, 'Lho-Sticks'], [C, 'Amasec', 0.6], [C, 'Tranq', 0.4],
      [T, 'Multikey', 1.5], [T, 'Glow-globe/stab light', 0.5], [A, 'Heavy Leathers'], [A, 'Chainmail Suit', 0.5], [A, 'Flak Vest', 0.5], [A, 'Mesh Vest', 0.5]] },
  { type: 'noble', name: 'Loot: Noble / official', description: 'Nobles, officials, wealthy merchants and their retinue: fine goods, light arms and a full purse.',
    nothing: 22, money: [[28, '2d10*10'], [6, '3d10*20']],
    pool: [[C, 'Amasec', 2], [C, 'Officer’s Tack', 0.8], [C, 'Recaf', 0.5], [T, 'Chrono', 1.5], [T, 'Writing Kit', 0.8], [T, 'Auto Quill', 1.5], [T, 'Dataslate', 1.2], [T, 'Personal Cogitator', 1.5], [T, 'Adeptus Administratum Sigil of Office', 2.5],
      [A, 'Imperial Robes', 1.5], [A, 'Flak-weave Greatcoat', 2], [A, 'Mesh Vest', 1.5], [W, 'Laspistol', 1.5], [W, 'Flintlock Pistol', 1.2], [W, 'Sword', 1.5], [W, 'Stub Automatic', 0.8], [M, 'Standard Ammunition (Laspistol)', 0.8]] },
  { type: 'adept', name: 'Loot: Adept', description: 'Administratum clerks, Mechanicus adepts, Ecclesiarchy servants: tools of their office.',
    nothing: 25, money: [[18, '1d10*5']],
    pool: [[T, 'Dataslate', 1.5], [T, 'Auto Quill'], [T, 'Writing Kit', 1.2], [T, 'Adeptus Administratum Forms', 1.5], [T, 'Adeptus Administratum Sigil of Office', 1.5], [T, 'Combi-tool', 1.5], [T, 'Multikey'], [T, 'Lascutter', 0.8],
      [T, 'Weapon Maintenance Kit'], [T, 'Diagnostor', 1.3], [T, 'Auspex/Scanner'], [T, 'Micro-bead', 0.8], [T, 'Monotask Servo-Skull', 1.3], [T, 'Medi-kit', 0.8], [T, 'Chrono'], [C, 'Sacred Unguents', 2.5], [C, 'Recaf'], [A, 'Imperial Robes']] },
  { type: 'mutant', name: 'Loot: Mutant / outcast', description: 'Mutants, abhumans and the outcasts of the lower levels: scraps, crude weapons and little else.',
    nothing: 45, money: [[17, '1d10*2']],
    pool: [[W, 'Knife', 1.3], [W, 'Staff', 0.8], [W, 'Truncheon', 0.6], [W, 'Bolas', 0.6], [W, 'Stub Revolver', 0.6], [W, 'Fire Bomb', 0.5], [C, 'Algae Pack', 1.5], [C, 'Ration Pack', 0.7], [C, 'Lho-Sticks', 0.8], [C, 'Spook', 0.8], [C, 'Slaught', 0.6], [C, 'Tranq', 0.6],
      [T, 'Glow-globe/stab light', 0.8], [A, 'Heavy Leathers', 0.8]] },
  { type: 'cultist', name: 'Loot: Chaos cultist', description: 'Chaos cultists: forbidden drugs, profane trinkets, crude arms.',
    nothing: 18, money: [[20, '1d10*3']],
    pool: [[C, 'Obscura', 1.3], [C, 'Frenzon', 1.5], [C, 'Slaught', 1.3], [C, 'Spook', 1.3], [C, 'Lho-Sticks', 0.8], [C, 'Desoleum Fungus', 1.2], [W, 'Knife', 1.2], [W, 'Sword', 0.8], [W, 'Stub Revolver'], [W, 'Autopistol', 0.6], [W, 'Fire Bomb', 0.6],
      [W, 'Hallucinogen Grenade', 1.5], [W, 'Frag Grenade', 0.5], [A, 'Imperial Robes', 1.2], [A, 'Heavy Leathers', 0.6], [A, 'Chainmail Suit', 0.4]] },
  { type: 'daemon', name: 'Loot: Daemon', description: 'Daemons carry nothing of their own; only the possessions of a host (daemonhost, possessed) can drop.',
    nothing: 82, money: [[4, '1d10*10']],
    pool: [[C, 'Sacred Unguents', 2], [A, 'Imperial Robes', 2], [A, 'Heavy Leathers', 1], [C, 'Lho-Sticks', 1]] },
  { type: 'machine', name: 'Loot: Machine', description: 'Servitors, combat machines, constructs. Built-in weapons and implants are not lootable.',
    nothing: 30, money: [],
    pool: [[T, 'Combi-tool', 1.5], [T, 'Multikey', 1.3], [T, 'Lascutter', 1.2], [T, 'Auspex/Scanner'], [T, 'Dataslate', 1.2], [T, 'Comm Leech', 1.5], [T, 'Signal Jammer', 1.2], [T, 'Vox-caster', 1.2], [T, 'Micro-bead', 0.8],
      [T, 'Weapon Maintenance Kit', 0.8], [T, 'Diagnostor', 1.3], [T, 'Monotask Servo-Skull', 1.3], [T, 'Static Generator', 1.5]] },
  { type: 'xenos', name: 'Loot: Xenos', description: 'Xenos: alien arms, hide armour, trade goods.',
    nothing: 35, money: [[4, '1d10*20']],
    pool: [[A, 'Xenos Hide Vest', 2.5], [W, 'Needle Pistol', 2], [W, 'Quillgun', 1.8], [W, 'Needle Rifle', 2], [W, 'Ghost Blade', 2.5], [M, 'Standard Ammunition (Needle Pistol)', 1.5], [M, 'Standard Ammunition (Needle Rifle)', 1.5],
      [M, 'Standard Ammunition (Quillgun)', 1.2], [T, 'Auspex/Scanner', 1.5], [T, 'Multikey', 0.8]] },
  { type: 'beast', name: 'Loot: Beast', description: 'Animals and creatures: almost never anything (meat, hide).',
    nothing: 88, money: [],
    pool: [[C, 'Ration Pack', 3, '1d5'], [A, 'Xenos Hide Vest', 3]] },
];

const source = (pack) => fs.readdirSync(`src/packs/${pack}`).filter((f) => f.endsWith('.yml')).flatMap((f) => yaml.loadAll(fs.readFileSync(`src/packs/${pack}/${f}`, 'utf8')).filter(Boolean));
const cache = {};
const lookup = (pack, name) => {
  cache[pack] ??= new Map();
  if (!cache[pack].size) for (const d of source(pack)) if (!cache[pack].has(d.name)) cache[pack].set(d.name, { availability: d.data?.availability ?? d.system?.availability });
  return cache[pack].get(name) ?? null;
};

const docs = [];
const md = [];
const label = (r) => (r.kind === 'none' ? 'nothing' : r.kind === 'money' ? `${r.formula.replace('*', ' × ')} Solar` : `${r.name}${r.qty !== '1' ? ` × ${r.qty}` : ''}`);
for (const spec of SPECS) {
  const { rows } = buildTable(spec, lookup);
  const results = rows.map((r) => {
    const text = r.kind === 'none' ? 'Nothing' : r.kind === 'money' ? `Money: ${r.formula.replace('*', ' x ')} Solar` : `${r.name} x ${r.qty}`;
    const loot = r.kind === 'none' ? { kind: 'none' } : r.kind === 'money' ? { kind: 'money', formula: r.formula } : { kind: 'item', pack: r.pack, name: r.name, qty: r.qty };
    return { type: 0, weight: r.to - r.from + 1, range: [r.from, r.to], drawn: false, documentCollection: '', text, img: 'icons/svg/d20-black.svg', documentId: null, flags: { 'dark-heresy-2nd': { loot } } };
  });
  docs.push({ name: spec.name, img: 'icons/svg/chest.svg', description: `${spec.description} House rule: the rulebook has no loot tables.`, results, formula: '1d100', replacement: true, displayRoll: false, flags: { 'dark-heresy-2nd': { lootType: spec.type } } });
  const nothing = rows.filter((r) => r.kind === 'none').reduce((a, r) => a + r.to - r.from + 1, 0);
  md.push(`## ${spec.name.replace('Loot: ', '')} (\`${spec.type}\`)\n\n${spec.description}\n\nNothing: ${nothing} % · average money per roll: ${averageMoney(rows)} Solar\n\n| d100 | Result | Availability |\n|---|---|---|\n${rows.map((r) => `| ${String(r.from).padStart(2, '0')}–${r.to === 100 ? '00' : String(r.to).padStart(2, '0')} | ${label(r)} | ${r.tier ?? ''} |`).join('\n')}\n`);
}
fs.writeFileSync('src/packs/loot-tables/loot.yml', docs.map((d) => `---\n${yaml.dump(d, { lineWidth: 120 })}`).join(''));
const head = `# Loot tables (random loot of the treasure board)

*Generated by \`scripts/loot/gen.mjs\` — do not edit by hand; change the specification in the script and run \`node scripts/loot/gen.mjs\`.*
The RollTables of the compendium **Loot tables** are written from the same data. **House rule:** the rulebook has no loot tables; themes, "nothing" shares and money are the proposal of this project.

## Rules

- **Rolls per enemy by role:** Troop 1, Elite 2, Master 3 (d100 on the table of each type of the NPC; several types are rolled one after the other).
- **Rank bonus:** Elite +5, Master +10 on every d100 (at most 100). The tables run from "nothing" over money to the items, from the most common to the rarest, so higher ranks find less "nothing" and rarer things.
- **How the odds are made:** each item of a theme pool is weighted by its availability (${Object.entries(TIER_WEIGHT).map(([k, v]) => `${k} ${v}`).join(', ')}) times a theme factor of the author; the pool share is split in whole percents, every item at least 1 %.
- Money is in Solar; the rolled sum goes to the common pool of the board. Quantities are formulas (\`1d5\`).
- The real gear of the token comes in addition from its inventory (and is rolled for damage when salvaged); these tables are **extra** random loot (personal effects, finds).
- Expected yield per type and role: [loot-tables-simulation.md](loot-tables-simulation.md) (one-off simulation, not regenerated).
- The type of an NPC is suggested from traits and faction (\`rules/loot/tables.mjs\`) and can be set on the NPC sheet.

`;
fs.writeFileSync('docs/loot-tables.md', `${head}${md.join('\n')}`);
console.log(`loot tables written: ${docs.length}`);
