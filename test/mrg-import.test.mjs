import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { setup } from './creator-helpers.mjs';
import { buildEntry, isBuyable } from '../src/module/rules/market/catalog.mjs';
import { MRG_NON_GOODS, applyProfile, profilesOf, tagsFromHint } from '../src/module/rules/market/mrg.mjs';
import { planService, serviceOf, worldFits } from '../src/module/rules/market/services.mjs';
import { curioIndex } from '../src/module/rules/market/curios.mjs';
import { START_SOLAR_ID, startSolarFor, startSolarTable } from '../src/module/rules/start-solar.mjs';
import { cleanRequest } from '../src/module/rules/market/guard.mjs';
import { TRADE_TAGS } from '../src/module/rules/market/worlds.mjs';

const { env } = setup();
const load = (name) => fs.readFileSync(`src/packs/${name}/mrg.yml`, 'utf8').split(/\r?\n---\r?\n/).map((x) => JSON.parse(x));
// the MRG goods live in the official compendia (one mrg.yml per pack); curios, services and the table keep their own packs
const GOODS_PACKS = ['weapons', 'armour', 'tools', 'consumables', 'cybernetics', 'ammo', 'weapon-mods', 'gear', 'armour-mods'];
const items = GOODS_PACKS.flatMap((p) => load(p).map((d) => ({ ...d, __pack: p })));
const curios = load('mrg-curios');
const services = load('mrg-services');
const tables = load('mrg-tables');
const mrg = (d) => d.flags['dark-heresy-2nd'].mrg;
const system = JSON.parse(fs.readFileSync('src/system.json', 'utf8'));

test('pack sources: counts, one entry in the manifest per pack, goods in the official compendia', () => {
    assert.deepEqual([items.length, curios.length, services.length, tables.length], [167, 100, 111, 1]);
    for (const name of ['mrg-curios', 'mrg-services', 'mrg-tables', 'gear', 'armour-mods', ...GOODS_PACKS]) assert.equal(system.packs.filter((p) => p.name === name).length, 1, name);
    assert.equal(system.packs.filter((p) => /^mrg-/.test(p.name)).length, 3);
    assert.ok(!fs.existsSync('src/packs/mrg-items'));
    // every good sits in the pack of its type
    const home = { weapon: 'weapons', armour: 'armour', tool: 'tools', consumable: 'consumables', drug: 'consumables', cybernetic: 'cybernetics', ammunition: 'ammo', weaponModification: 'weapon-mods', gear: 'gear', armourModification: 'armour-mods' };
    for (const d of items) assert.equal(d.__pack, home[d.type], d.name);
    assert.deepEqual(system.packs.filter((p) => ['gear', 'armour-mods'].includes(p.name)).map((p) => [p.label, p.type]), [['Gear', 'Item'], ['Armour Mods', 'Item']]);
});

test('IDs are unique over all packs, well formed and stable (snapshot)', () => {
    const all = [...items, ...curios, ...services, ...tables];
    const ids = all.map((d) => d._id);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(ids.every((id) => /^[a-zA-Z0-9]{16}$/.test(id)));
    const snapshot = createHash('sha256').update([...items, ...curios, ...services].map((d) => `${d._id}:${mrg(d).externalId}`).sort().join('\n')).digest('hex');
    assert.equal(snapshot, EXPECTED_ID_SNAPSHOT);
    // real build documents: id, name and type are present, so the pack build keeps the ids (it only makes ids where there is none)
    for (const d of [...items, ...curios, ...services]) assert.ok(d._id && d.name && d.type && d.system && d.flags['dark-heresy-2nd'].mrg.externalId);
});

test('370 filled item descriptions: short, in the style of the DH2 entries; the full handbook text stays in the flag', () => {
    const docs = [...items, ...curios, ...services];
    assert.equal(docs.length, 378); // 370 package records + the 8 reconciliation entries
    for (const d of docs) {
        const text = d.system.description;
        assert.ok(text.length > 40 && text.length < 2000, `${d.name}: ${text.length}`);
        // no import block in the description any more: the management notes sit in the GM note
        assert.ok(!/House rules and import notes|----------/.test(text), d.name);
        assert.equal(typeof d.system.gmNote, 'string', d.name);
        if (!items.includes(d)) assert.ok(d.system.gmNote.length > 0, d.name);
        assert.ok(!/Table entry|Original entry|Context and group rules|Cognomens|Designations:/.test(text), d.name);
        assert.ok(mrg(d).handbook.sections.length && mrg(d).handbook.pages.length, d.name);
        assert.ok(d.system.source.startsWith('Macharian Requisition Guide'));
    }
    // the goods are short: no more than a few sentences plus the house note
    assert.ok(items.every((d) => d.system.description.length < 1200), 'goods text too long');
    // the GM note holds the trade lock; the description does not mention it
    assert.ok(items.some((d) => /Trade locked/.test(d.system.gmNote)));
    assert.ok(docs.every((d) => !/Trade locked|GM review before use/.test(d.system.description)));
});

test('English plain text: no HTML in the descriptions, no German labels, English pack labels', () => {
    const german = /[äöüÄÖÜß]|Hausregeln|Tabelleneintrag|Originaleintrag|Verfügbarkeit|Handel gesperrt|Kein Inventar|\bS\. \d/;
    for (const d of [...items, ...curios, ...services]) {
        assert.ok(!/<\/?[a-z][^>]*>/i.test(d.system.description), d.name);
        const own = d.system.description;
        assert.ok(!german.test(own.replace(/Imperium Maledictum/g, '')), d.name);
        assert.ok(!german.test(d.name) && !german.test(mrg(d).category ?? ''), d.name);
    }
    assert.deepEqual(system.packs.filter((p) => /^mrg-/.test(p.name)).map((p) => p.label), ['Macharius • Curios', 'Macharius • Services', 'Macharius • Tables']);
    assert.equal(tables[0].name, 'Macharius – Curios');
});

test('8 reconciliation cases: own locked entries named "(MRG)", the existing compendium entries are untouched', () => {
    const report = JSON.parse(fs.readFileSync('docs/mrg-import/abgleich.json', 'utf8'));
    assert.equal(report.length, 8);
    for (const r of report) {
        const d = items.find((x) => mrg(x).externalId === r.flags['dark-heresy-2nd'].mrg.externalId);
        assert.ok(d, r.name);
        assert.equal(d.name, `${r.name} (MRG)`);
        assert.equal(d.flags['dark-heresy-2nd'].market.tradable, false);
        assert.equal(mrg(d).action, 'hold');
        assert.ok(mrg(d).existingCandidate);
    }
    assert.equal(items.filter((d) => mrg(d).existingCandidate).length, 8);
});

test('no duplicate names with the existing compendia and none inside the package', () => {
    const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const existing = new Set();
    for (const folder of fs.readdirSync('src/packs').filter((f) => !f.startsWith('mrg-'))) {
        for (const file of fs.readdirSync(`src/packs/${folder}`)) for (const m of fs.readFileSync(`src/packs/${folder}/${file}`, 'utf8').matchAll(/^name: (.+)$/gm)) existing.add(norm(m[1].replace(/^['"]|['"]$/g, '')));
    }
    const own = items.map((d) => norm(d.name));
    assert.equal(new Set(own).size, own.length);
    assert.deepEqual(own.filter((n) => existing.has(n)), []);
});

test('Manufactorum: 72 tradable goods, every one with price and a known stage; hold records stay locked', () => {
    const entries = items.map((d) => ({ d, e: buildEntry({ uuid: d._id, name: d.name, type: d.type, system: d.system, flags: d.flags }, { market: d.flags['dark-heresy-2nd'].market }) }));
    const tradable = entries.filter(({ d }) => d.flags['dark-heresy-2nd'].market.tradable);
    assert.equal(tradable.length, 72);
    for (const { d, e } of tradable) {
        assert.equal(mrg(d).action, 'stage');
        assert.ok(isBuyable(e), d.name);
        assert.ok(e.baseTier, d.name);
        assert.equal(mrg(d).priceType, 'fixed');
    }
    for (const { d, e } of entries.filter(({ d }) => !d.flags['dark-heresy-2nd'].market.tradable)) {
        assert.equal(e.access, 'none');
        assert.ok(!isBuyable(e), d.name);
    }
    // an unknown price is never free: items without a price are not buyable, whatever their flags say
    assert.ok(entries.filter(({ d }) => !(d.system.price > 0)).every(({ e }) => !isBuyable(e)));
    // the availability text of the data is read by the eleven stages (Scarce, Rare, Common)
    assert.deepEqual([...new Set(tradable.map(({ e }) => e.baseTier))].sort(), ['common', 'rare', 'scarce']);
});

test('trade tags: only hints that mean a trade tag are mapped, all mapped tags are known', () => {
    assert.deepEqual(tagsFromHint('augmentation'), ['augmentation', 'highTechnology']);
    assert.equal(tagsFromHint('ranged'), null);
    assert.equal(tagsFromHint('knowledge'), null);
    for (const hint of new Set(items.map((d) => mrg(d).tagHint))) for (const t of tagsFromHint(hint) ?? []) assert.ok(TRADE_TAGS.includes(t));
    assert.deepEqual(MRG_NON_GOODS, ['mrg-curios', 'mrg-services']);
});

test('purchase ids: one purchase per record, three weapons with two profiles each', () => {
    const ids = items.map((d) => mrg(d).purchaseId).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
    const choice = items.filter((d) => profilesOf(d).choice);
    assert.deepEqual(choice.map((d) => d.name).sort(), ['Death World Combat Blade', 'Deluge Fluid Cannon', 'Seismic Cannon']);
    for (const d of choice) {
        const p = profilesOf(d);
        assert.equal(p.profiles.length, 2, d.name);
        // the primary profile equals the stored values
        const primary = p.profiles.find((x) => x.id === p.primary);
        assert.equal(primary.damage, d.system.damage);
        const applied = applyProfile(JSON.parse(JSON.stringify(d)), d, p.profiles.find((x) => x.id !== p.primary).id);
        assert.notEqual(applied.system.damage, d.system.damage);
        // price, magazine and quantity stay: one item, no refill, no second purchase
        assert.deepEqual([applied.system.price, applied.system.clip, applied.system.quantity], [d.system.price, d.system.clip, d.system.quantity]);
        assert.equal(applied.flags['dark-heresy-2nd'].mrg.externalId, mrg(d).externalId);
    }
    assert.equal(applyProfile({ system: {} }, choice[0], 'does-not-exist'), null);
    const blade = items.find((d) => d.name === 'Death World Combat Blade');
    assert.equal(applyProfile(JSON.parse(JSON.stringify(blade)), blade, 'two-handed').system.damage, '1d10+1');
});

test('Honour Guard: rear armour 3 instead of 6, listed once; no IM bonus is applied on top', () => {
    const a = items.find((d) => d.name === 'Macharian Honour Guard Armour');
    assert.equal(mrg(a).rearAP, 3);
    assert.deepEqual(Object.values(a.system.armourPoints), [6, 6, 6, 6, 6, 6]);
    for (const w of items.filter((d) => d.type === 'weapon')) assert.ok(!('strengthBonus' in w.system) && typeof w.system.damage === 'string', w.name);
});

test('services: 111 transactions - 93 fixed, 10 quote, 8 blocked; none in the inventory', () => {
    const list = services.map((d) => serviceOf(d));
    assert.ok(list.every(Boolean));
    const by = (m) => list.filter((s) => s.mode === m);
    assert.deepEqual([by('fixed').length, by('quote').length, by('blocked').length], [93, 10, 8]);
    assert.ok(services.every((d) => mrg(d).inventory === false && d.flags['dark-heresy-2nd'].market.tradable === false));
    assert.ok(by('fixed').every((s) => Number.isSafeInteger(s.price) && s.price > 0));
    assert.ok(by('quote').every((s) => s.price === null));
});

test('service booking rules: fixed charged, quote only by the GM, blocked never, world binding, no free goods', () => {
    const base = { tradeOk: true, buyEnabled: true, balance: 100000 };
    const fixed = serviceOf(services.find((d) => mrg(d).priceMode === 'fixed' && !mrg(d).world));
    assert.deepEqual(planService(fixed, { ...base, worldType: null }), { ok: true, price: fixed.price });
    assert.equal(planService(fixed, { ...base, balance: fixed.price - 1 }).reason, 'funds');
    assert.equal(planService(fixed, { ...base, tradeOk: false }).reason, 'no-trade');
    assert.equal(planService(fixed, { ...base, buyEnabled: false }).reason, 'trade-off');
    const quote = serviceOf(services.find((d) => mrg(d).priceMode === 'quote'));
    assert.equal(planService(quote, { ...base, isGM: false, quote: 100 }).reason, 'gm-only');
    assert.equal(planService(quote, { ...base, isGM: true }).reason, 'quote');
    assert.equal(planService(quote, { ...base, isGM: true, quote: 0 }).reason, 'quote');
    assert.equal(planService(quote, { ...base, isGM: true, quote: 12.5 }).reason, 'quote');
    assert.deepEqual(planService(quote, { ...base, isGM: true, quote: 250 }), { ok: true, price: 250 });
    for (const d of services.filter((x) => mrg(x).priceMode === 'blocked')) assert.equal(planService(serviceOf(d), { ...base, isGM: true, quote: 5 }).reason, 'blocked');
    const world = serviceOf(services.find((d) => mrg(d).world === 'Hive World' && mrg(d).priceMode === 'fixed'));
    assert.ok(worldFits(world, 'hive') && !worldFits(world, 'forge') && !worldFits(world, null));
    assert.equal(planService(world, { ...base, worldType: 'forge' }).reason, 'world');
    assert.equal(planService({ ...fixed, price: null }, base).reason, 'price');
    assert.equal(planService(null, base).reason, 'invalid');
});

test('28 treatment pairs: test and typical outcome are kept apart from the DM rules', () => {
    const med = services.filter((d) => mrg(d).category === 'Medicae');
    assert.equal(med.length, 28);
    for (const d of med) assert.ok(mrg(d).testIM && mrg(d).outcomeIM, d.name);
});

test('service flow: charged exactly once, also for a repeat', async () => {
    const { serviceFlow } = await import('../src/module/actions/market-service-flow.mjs');
    let account = { balance: 1000, log: [] };
    const warnings = [];
    const mk = (orderId) => ({ orderId, actorName: 'A', userName: 'U', at: 1, service: { id: 'S1', name: 'Test service' }, plan: { price: 300 }, readAccount: () => account, writeAccount: async (a) => { await Promise.resolve(); account = a; }, warn: (t) => warnings.push(t), tell: async () => {} });
    const a = await serviceFlow(mk('order-1'));
    const b = await serviceFlow(mk('order-1'));
    assert.deepEqual([a.status, b.status], ['done', 'duplicate']);
    assert.equal(account.balance, 700);
    assert.equal((await serviceFlow(mk('order-1'))).status, 'duplicate');
    assert.equal(account.balance, 700);
    assert.equal((await serviceFlow({ ...mk('order-2'), plan: { price: 701 } })).status, 'refused');
    assert.equal(account.balance, 700);
    assert.equal(account.log.length, 1);
});

test('request form: a service request and a profile are accepted, a bad quote is not', () => {
    const base = { userId: 'u1', opId: 'op1', stamp: { locationId: 'l', visitId: 'v' } };
    assert.ok(cleanRequest({ ...base, type: 'market-service', actorId: 'a', orderId: 'o', serviceKey: 'Compendium.x.Item.y', quote: null }));
    assert.equal(cleanRequest({ ...base, type: 'market-service', actorId: 'a', orderId: 'o', serviceKey: 'k', quote: -5 }), null);
    assert.equal(cleanRequest({ ...base, type: 'market-service', actorId: 'a', orderId: 'o', serviceKey: 'k', quote: 1.5 }), null);
    const order = cleanRequest({ ...base, type: 'market-order', actorId: 'a', orderId: 'o', lines: [{ key: 'k', name: 'n', qty: 1, profile: 'two-handed' }, { key: 'k2', name: 'n', qty: 2 }] });
    assert.equal(order.lines[0].profile, 'two-handed');
    assert.ok(!('profile' in order.lines[1]));
});

test('curios: 100 entries on the D100 table, 01-100 without gap, no trade', () => {
    assert.ok(curioIndex(curios));
    assert.equal(curioIndex(curios.slice(1)), null);
    assert.equal(curioIndex([...curios.slice(1), curios[1]]), null);
    const table = tables[0];
    assert.equal(table.formula, '1d100');
    assert.equal(table.results.length, 100);
    table.results.forEach((r, i) => assert.deepEqual(r.range, [i + 1, i + 1]));
    const byNumber = new Map(curios.map((d) => [mrg(d).d100, d.name]));
    for (const r of table.results) assert.equal(r.text, byNumber.get(r.range[0]));
    assert.ok(curios.every((d) => d.flags['dark-heresy-2nd'].market.tradable === false && !(d.system.price > 0)));
});

test('starting Solar: eight roles, once, replaced, never added, unknown roles to the GM', () => {
    const table = startSolarTable(JSON.parse(fs.readFileSync('src/data/mrg-start-solar.json', 'utf8')));
    assert.equal(table.size, 8);
    assert.deepEqual([...table.values()].map((r) => [r.role, r.startSolar]), [['Assassin', 300], ['Chirurgeon', 500], ['Desperado', 400], ['Hierophant', 400], ['Mystic', 100], ['Sage', 500], ['Seeker', 200], ['Warrior', 300]]);
    assert.equal(startSolarFor('Sage', table).amount, 500);
    assert.equal(startSolarFor('sage ', table).amount, 500);
    assert.equal(startSolarFor('Warrior', table, 120).amount, 180);
    assert.equal(startSolarFor('Warrior', table, 9999).amount, 0);
    assert.equal(startSolarFor('Fanatic', table).reason, 'unknown-role');
    assert.equal(startSolarFor('', table).reason, 'no-role');
    assert.equal(startSolarFor('Sage', null).reason, 'no-table');
    assert.equal(startSolarTable({ collection: 'startSolar', records: [{ role: 'A', startSolar: 1, policy: 'add' }] }), null);
    assert.equal(startSolarTable({ collection: 'startSolar', records: [{ role: 'A', startSolar: -1, policy: 'onceReplace' }] }), null);
});

test('starting Solar at the end of the creation: written once into the new character, only for known roles', async () => {
    const data = await import('../src/module/creator/data.mjs');
    const ch = await import('../src/module/creator/character.mjs');
    const dr = await import('../src/module/creator/draft.mjs');
    const fin = await import('../src/module/creator/finalize.mjs');
    const table = startSolarTable(JSON.parse(fs.readFileSync('src/data/mrg-start-solar.json', 'utf8')));
    const draftFor = (role) => {
        const d = ch.newDraft();
        dr.setHomeWorld(d, 'homeworld.feral-world');
        dr.setBackground(d, 'background.imperial-guard');
        dr.setRole(d, role);
        for (const k of data.CHARACTERISTIC_KEYS) dr.setCharacteristicRoll(d, k, [5, 6]);
        Object.assign(d.choices, { 'bg-apt': 'Fieldcraft', 'bg-skill-4': '0', 'role-talent': '0', 'eq-eq-1': '0' });
        d.fate.roll = 1;
        d.divination.roll = 60;
        d.biography = { name: 'Test', gender: 'M', age: '30', appearance: 'x', personality: 'x', history: 'x' };
        return d;
    };
    const resolve = async () => null;
    const known = await fin.buildCharacterData(draftFor('role.warrior'), { ...env, startSolar: table }, resolve);
    assert.equal(known.data.system.solar, 300);
    assert.equal(known.startSolar, 300);
    assert.equal(known.data.flags['dark-heresy-2nd'].solarLog.length, 1);
    assert.equal(known.data.flags['dark-heresy-2nd'].solarLog[0].id, START_SOLAR_ID);
    // a repeated build of the same draft gives the same account (replace, never add)
    const again = await fin.buildCharacterData(draftFor('role.warrior'), { ...env, startSolar: table }, resolve);
    assert.equal(again.data.system.solar, 300);
    // spent Solar of the creator are deducted
    assert.equal((await fin.buildCharacterData(draftFor('role.warrior'), { ...env, startSolar: table, creatorSpentSolar: 50 }, resolve)).data.system.solar, 250);
    // without a table in the env nothing changes at all (old callers)
    const none = await fin.buildCharacterData(draftFor('role.warrior'), env, resolve);
    assert.equal(none.data.system.solar, 0);
    assert.equal(none.startSolar, null);
    // table could not be loaded: the GM is told
    const broken = await fin.buildCharacterData(draftFor('role.warrior'), { ...env, startSolar: null }, resolve);
    assert.equal(broken.data.system.solar, 0);
    assert.match(broken.data.system.bio.notes, /Starting Solar/);
});

const EXPECTED_ID_SNAPSHOT = '73814c748c21826fdcfd1bd9e6d03b644711195f66d588e603a9305aa17acb9e';

test('compendium folder: every pack of the system sits in exactly one folder of the manifest', () => {
    const folders = system.packFolders;
    assert.equal(folders.length, 1);
    assert.equal(folders[0].name, 'Dark Maledictum');
    const inFolders = folders.flatMap((f) => [...(f.packs ?? []), ...(f.folders ?? []).flatMap((g) => g.packs ?? [])]);
    assert.deepEqual([...inFolders].sort(), system.packs.map((p) => p.name).sort());
    assert.equal(new Set(inFolders).size, inFolders.length);
});

test('preview images: the MRG goods carry the standard image of their pack; every set image exists', () => {
    const standard = { weapons: 'pistols/pistols_09.png', armour: 'armor/armor_s09.png', ammo: 'ammo/ammo_06.PNG', 'weapon-mods': 'ammo/ammo_13.png', consumables: 'talents/green/g_13.PNG', cybernetics: 'talents/blue/b_35.png', tools: 'talents/red/gr_08.png' };
    for (const d of items.filter((x) => standard[x.__pack])) assert.equal(d.img, `systems/dark-heresy-2nd/icons/${d.__pack === 'weapons' || d.__pack === 'armour' || d.__pack === 'ammo' || d.__pack === 'weapon-mods' ? 'items/' : ''}${standard[d.__pack]}`, d.name);
    for (const d of [...items, ...curios, ...services, ...tables]) if (d.img) assert.ok(fs.existsSync(`src/${d.img.replace('systems/dark-heresy-2nd/', '')}`), `${d.name}: ${d.img}`);
    const own = { gear: 'gear', 'armour-mods': 'armour-mods' };
    for (const d of items.filter((x) => own[x.__pack])) assert.equal(d.img, `systems/dark-heresy-2nd/icons/compendium/${own[d.__pack]}.png`, d.name);
    assert.ok(curios.every((d) => d.img === 'systems/dark-heresy-2nd/icons/compendium/curios.png'));
    assert.ok(services.every((d) => d.img === 'systems/dark-heresy-2nd/icons/compendium/services.png'));
    assert.equal(tables[0].img, 'systems/dark-heresy-2nd/icons/compendium/tables.png');
});
