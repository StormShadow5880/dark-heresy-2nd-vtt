import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';
import * as IM from '../src/module/rules/im-equipment.mjs';
import { normalizeName, EQUIPMENT_PACKS } from '../src/module/creator/finalize.mjs';

const entries = yaml.load(fs.readFileSync('src/data/im-equipment.yml', 'utf8'));
const docs = (pack) => yaml.loadAll(fs.readFileSync(`src/packs/${pack}/im.yml`, 'utf8')).filter(Boolean);
const prices = yaml.load(fs.readFileSync('src/data/item-prices.yml', 'utf8'));
const existing = (pack) => fs.readdirSync(`src/packs/${pack}`).filter((f) => f.endsWith('.yml')).flatMap((f) => yaml.loadAll(fs.readFileSync(`src/packs/${pack}/${f}`, 'utf8')).filter(Boolean));

test('48 positions, numbered 1-48, each once; 18 are new and 30 refer to existing items', () => {
    assert.deepEqual(entries.map((e) => e.n), Array.from({ length: 48 }, (_, i) => i + 1));
    assert.equal(entries.filter((e) => e.new).length, 18);
    assert.equal(entries.filter((e) => !e.new && e.targets?.length).length, 30);
});

test('every new item exists once in its pack source with a stable explicit _id; no id is shared', () => {
    const ids = new Set();
    for (const e of entries.filter((x) => x.new)) {
        const hit = docs(e.new.pack).filter((d) => d.name === e.name);
        assert.equal(hit.length, 1, e.name);
        assert.equal(hit[0]._id, e.new.id);
        assert.equal(hit[0].type, e.new.type);
        assert.ok(!ids.has(hit[0]._id), `duplicate id ${e.name}`);
        ids.add(hit[0]._id);
    }
});

test('new items take the IM price and the table availability (Exotic is written as Extremely Rare like the MRG goods); no invented weight', () => {
    for (const e of entries.filter((x) => x.new)) {
        const d = docs(e.new.pack).find((x) => x.name === e.name);
        assert.equal(d.system.price, e.price ?? 0, e.name);
        assert.equal(d.system.availability, e.availability === 'Exotic' ? 'Extremely Rare' : e.availability, e.name);
        // DH2 p. 170 supplies the backpack weight directly. No ENC conversion.
        assert.equal(d.system.weight, e.name === 'Backpack/Slings' ? 2 : 0, e.name);
    }
});

test('existing items: every target exists, and its price in the project already equals the IM table price (nothing changes silently)', () => {
    for (const e of entries.filter((x) => !x.new)) {
        for (const t of e.targets) {
            const it = existing(t.pack).find((d) => d.name === t.name);
            assert.ok(it, `${t.pack}/${t.name} missing`);
            const price = prices[t.pack]?.[t.name]?.price ?? (it.system ?? it.data)?.price;
            assert.equal(price, e.price, `${t.name} price`);
        }
    }
});

test('the remote detonator is no shop item and the collar names it as its accessory', () => {
    const det = docs('gear').find((d) => d.name === 'Remote Detonator');
    assert.equal(det.flags['dark-heresy-2nd'].market.tradable, false);
    assert.equal(entries.find((e) => e.name === 'Explosive Collar').accessory, 'Remote Detonator');
});

test('applyIm: a new item gets the English fluff + rule and the IM source; an existing item keeps its description, price and source unchanged', () => {
    const e = entries.find((x) => x.name === 'Filtration Plugs');
    const n = IM.applyIm({ name: 'Filtration Plugs', system: {} }, e, true);
    assert.match(n.system.description, /Rule \(Imperium Maledictum, p\. 144\)/);
    assert.equal(n.system.source, 'Imperium Maledictum, p. 144');
    assert.equal(n.flags['dark-heresy-2nd'].im.profile, 'IM');
    const old = entries.find((x) => x.name === 'Chrono');
    const doc = { name: 'Chrono', system: { description: 'DH2 text', price: 20, source: 'DH2' } };
    IM.applyIm(doc, old, false);
    IM.applyIm(doc, old, false);
    assert.equal(doc.system.description, 'DH2 text', 'no German or IM text is added to the description of an existing item');
    assert.deepEqual([doc.system.price, doc.system.source], [20, 'DH2']);
    assert.equal(doc.flags['dark-heresy-2nd'].im.profile, 'DH2');
});

test('compendium descriptions are English: every new item has fluffEn and ruleEn and the built text has no German', () => {
    const german = /[äöüÄÖÜß]|\b(der|die|das|und|oder|nicht|wird|werden|mit|von|für|bei|zählt|kann|nur|eine|dem|den|zum|zur|wenn|Regel|Quellenlage|Alternativprofil)\b/;
    for (const e of entries.filter((x) => x.new)) {
        assert.ok(e.fluffEn && e.ruleEn, `${e.name}: fluffEn / ruleEn`);
        const text = IM.applyIm({ name: e.name, system: {} }, e, true).system.description;
        assert.doesNotMatch(text, german, e.name);
    }
});

test('creator: the spellings of the rulebook find ONE item each; slash names stay one position', () => {
    const wanted = { Backpack: 'backpack/slings', Slings: 'backpack/slings', Auspex: 'auspex/scanner', Autoquill: 'auto quill', 'Photo-Contacts': 'photo-visors/contacts', 'Gas Mask': 'respirator/gas mask', 'Vox Bead': 'micro-bead', 'Filtration Plugs': 'filtration plugs', Rebreather: 'rebreather' };
    for (const [from, to] of Object.entries(wanted)) assert.equal(normalizeName(from), to, from);
    assert.ok(EQUIPMENT_PACKS.includes('gear'));
    const names = new Set(entries.filter((e) => e.new).map((e) => e.name.toLowerCase()));
    for (const to of ['backpack/slings', 'photo-visors/contacts', 'respirator/gas mask', 'filtration plugs', 'rebreather']) assert.ok(names.has(to), to);
});

test('every entry has a status, a German name, fluff and a rule', () => {
    for (const e of entries) for (const k of ['status', 'nameDe', 'fluff', 'rule', 'page']) assert.ok(e[k], `${e.n} ${k}`);
});

test('DH2 p. 170: both compendium containers have explicit load and retrieval rules', () => {
    const bag = docs('gear').find((i) => i.name === 'Backpack/Slings');
    const vest = existing('tools').find((i) => i.name === 'Combat Vest');
    for (const [item, kind, capacity, exempt, retrieval] of [
        [bag, 'backpack', 30, true, 'full'],
        [vest, 'combatVest', 15, false, 'free'],
    ]) {
        const data = item.system ?? item.data;
        assert.equal(item.type, 'backpack');
        assert.equal(data.weight, 2);
        assert.equal(data.equipped, false);
        assert.deepEqual(data.container, { kind, capacity, exempt, retrieval });
    }
    IM.applyIm(bag, entries.find((e) => e.name === bag.name), true);
    assert.match(bag.system.description, /30 kg/);
    assert.equal(bag.system.price, 20);
    assert.equal(prices.tools[vest.name].price, 100);
});
