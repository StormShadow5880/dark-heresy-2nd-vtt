// Writes src/packs/loot-tables/loot.yml (the loot tables per enemy type) from the approved draft docs/loot-tables-draft.md.
// Run: node scripts/loot/gen.mjs   (checks that every item name exists in its compendium source)
import fs from 'node:fs';
import yaml from 'js-yaml';

const E = 'none';
// [from, to, kind, ...]  kind: none | money formula multiplier | item pack name qtyFormula
const TABLES = [
  { type: 'human', name: 'Loot: Human', description: 'Personal belongings of humans (citizens, mercenaries, guards, bandits). House rule, proposal of the project.', rows: [
    [1, 25, E], [26, 45, 'money', '1d10*5'], [46, 55, 'item', 'consumables', 'Ration Pack', '1'], [56, 62, 'item', 'consumables', 'Recaf', '1'], [63, 69, 'item', 'consumables', 'Lho-Sticks', '1'],
    [70, 75, 'item', 'consumables', 'Stimm', '1'], [76, 80, 'item', 'tools', 'Medi-kit', '1'], [81, 85, 'item', 'tools', 'Glow-globe/stab light', '1'], [86, 89, 'item', 'weapons', 'Knife', '1'],
    [90, 93, 'item', 'weapons', 'Frag Grenade', '1'], [94, 96, 'item', 'tools', 'Dataslate', '1'], [97, 98, 'item', 'tools', 'Multikey', '1'], [99, 100, 'money', '2d10*10'] ] },
  { type: 'cultist', name: 'Loot: Chaos cultist', description: 'Belongings of chaos cultists. House rule, proposal of the project.', rows: [
    [1, 20, E], [21, 35, 'money', '1d10*3'], [36, 45, 'item', 'consumables', 'Obscura', '1'], [46, 54, 'item', 'consumables', 'Frenzon', '1'], [55, 62, 'item', 'consumables', 'Slaught', '1'],
    [63, 70, 'item', 'consumables', 'Spook', '1'], [71, 78, 'item', 'weapons', 'Knife', '1'], [79, 85, 'item', 'weapons', 'Stub Revolver', '1'], [86, 91, 'item', 'weapons', 'Hallucinogen Grenade', '1'],
    [92, 96, 'item', 'armour', 'Imperial Robes', '1'], [97, 100, 'item', 'weapons', 'Sword', '1'] ] },
  { type: 'daemon', name: 'Loot: Daemon', description: 'Daemons carry nothing of their own; loot only comes from the possessions of a host. House rule, proposal of the project.', rows: [
    [1, 80, E], [81, 90, 'item', 'consumables', 'Sacred Unguents', '1'], [91, 95, 'item', 'armour', 'Imperial Robes', '1'], [96, 100, 'money', '1d10*10'] ] },
  { type: 'machine', name: 'Loot: Machine', description: 'Parts and technology of servitors, combat machines and constructs. Built-in weapons and implants are not lootable. House rule, proposal of the project.', rows: [
    [1, 30, E], [31, 45, 'item', 'tools', 'Combi-tool', '1'], [46, 55, 'item', 'tools', 'Multikey', '1'], [56, 65, 'item', 'tools', 'Lascutter', '1'], [66, 75, 'item', 'tools', 'Auspex/Scanner', '1'],
    [76, 85, 'item', 'tools', 'Dataslate', '1'], [86, 92, 'item', 'tools', 'Comm Leech', '1'], [93, 97, 'item', 'tools', 'Signal Jammer', '1'], [98, 100, 'item', 'tools', 'Vox-caster', '1'] ] },
  { type: 'xenos', name: 'Loot: Xenos', description: 'Belongings of xenos. House rule, proposal of the project.', rows: [
    [1, 35, E], [36, 50, 'item', 'armour', 'Xenos Hide Vest', '1'], [51, 62, 'item', 'weapons', 'Needle Pistol', '1'], [63, 72, 'item', 'weapons', 'Quillgun', '1'], [73, 82, 'item', 'weapons', 'Needle Rifle', '1'],
    [83, 90, 'item', 'weapons', 'Ghost Blade', '1'], [91, 96, 'item', 'tools', 'Auspex/Scanner', '1'], [97, 100, 'money', '1d10*20'] ] },
  { type: 'beast', name: 'Loot: Beast', description: 'Animals and creatures: almost never anything. House rule, proposal of the project.', rows: [
    [1, 85, E], [86, 95, 'item', 'armour', 'Xenos Hide Vest', '1'], [96, 100, 'item', 'consumables', 'Ration Pack', '1d5'] ] },
];

const source = (pack) => fs.readdirSync(`src/packs/${pack}`).filter((f) => f.endsWith('.yml')).flatMap((f) => yaml.loadAll(fs.readFileSync(`src/packs/${pack}/${f}`, 'utf8')).filter(Boolean));
const names = {};
const docs = [];
for (const t of TABLES) {
  let next = 1;
  const results = t.rows.map(([from, to, kind, a, b, c]) => {
    if (from !== next) throw new Error(`${t.name}: gap or overlap at ${from} (expected ${next})`);
    next = to + 1;
    let text; let loot;
    if (kind === 'none') { text = 'Nothing'; loot = { kind: 'none' }; }
    else if (kind === 'money') { text = `Money: ${a.replace('*', ' x ')} Solar`; loot = { kind: 'money', formula: a }; }
    else {
      names[a] ??= new Set(source(a).map((d) => d.name));
      if (!names[a].has(b)) throw new Error(`${t.name}: item "${b}" not in pack ${a}`);
      text = `${b} x ${c}`; loot = { kind: 'item', pack: a, name: b, qty: c };
    }
    return { type: 0, weight: to - from + 1, range: [from, to], drawn: false, documentCollection: '', text, img: 'icons/svg/d20-black.svg', documentId: null, flags: { 'dark-heresy-2nd': { loot } } };
  });
  if (next !== 101) throw new Error(`${t.name}: table ends at ${next - 1}`);
  docs.push({ name: t.name, img: 'icons/svg/chest.svg', description: t.description, results, formula: '1d100', replacement: true, displayRoll: false, flags: { 'dark-heresy-2nd': { lootType: t.type } } });
}
fs.writeFileSync('src/packs/loot-tables/loot.yml', docs.map((d) => `---\n${yaml.dump(d, { lineWidth: 120 })}`).join(''));
console.log(`loot tables written: ${docs.length}`);
