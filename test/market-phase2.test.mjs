import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { sourceItems } from './helpers/pack-ids.mjs';
import { STAGES, STAGE_MATRIX, PROFILE_ORDER, STAGE_COLOURS, LEGACY_TIER_STAGE, chanceOfStage, normalizeStage } from '../src/module/rules/market/stages.mjs';
import { MARKET_PROFILES } from '../src/module/rules/market/profiles.mjs';
import { buildEntry, classify, isBuyable, searchCatalog, accessOf } from '../src/module/rules/market/catalog.mjs';
import { TRADE_TAGS, SPECIALISATIONS } from '../src/module/rules/market/worlds.mjs';
import { applyModifier, clampSteps, normalizeModifier, migrateModifiers, resolveModifier, specialisationModifiers, SPEC_STEPS, UNIT_STAGE } from '../src/module/rules/market/modifiers.mjs';
import { evaluate, marketStatus } from '../src/module/rules/market/availability.mjs';
import { tradeStatus } from '../src/module/rules/market/location.mjs';
import { planCheck, rolledEntry, record, emptyAvailability, entryKey, lookup } from '../src/module/rules/market/availability-store.mjs';
import { canRetry, WEEK } from '../src/module/rules/market/retry.mjs';
import { gate } from '../src/module/rules/market/release.mjs';
import { rowView } from '../src/module/rules/market/row-view.mjs';
import { STATE_VERSION, SAMPLE_TEMPLATES, fromTemplate, validateLocation, adoptSpecialisations, newLocation } from '../src/module/rules/market/location-model.mjs';
import { sellOffer } from '../src/module/rules/market/pricing.mjs';
import { searchResult, pushAllowed } from '../src/module/rules/market/sale.mjs';
import { emptyStock, ensureStock, giveBackStock, stockEntry, takeStock, takeStockLines } from '../src/module/rules/market/stock.mjs';
import { planOrder } from '../src/module/rules/market/cart.mjs';
import { planUndoBuy } from '../src/module/rules/market/history.mjs';
import { migrateWorld, needsMigration, verifyMigration, backupBundle, restoreBundle } from '../src/module/rules/market/migration.mjs';
import { orderFlow } from '../src/module/actions/market-order-flow.mjs';
import { createExecutor } from '../src/module/actions/gm-executor-core.mjs';

const require = createRequire(import.meta.url);
const { injectMarket } = require('../scripts/market-list/inject-market.cjs');
const list = JSON.parse(fs.readFileSync('src/data/market-list.json', 'utf8'));
const chancesSheet = JSON.parse(fs.readFileSync('test/fixtures/marktchancen.json', 'utf8'));
const TRADE_PACKS = ['ammo', 'armour', 'consumables', 'cybernetics', 'tools', 'weapon-mods', 'weapons'];
const sources = sourceItems('src/packs', TRADE_PACKS);
const DAY = 86400;

/* ------------------------------------------------------------ the approved list and the compendia ------------------------------------------------------------ */

test('the approved list: 384 entries, 366 regular, 16 GM exclusive, 2 not tradable, the table of stages', () => {
    const all = Object.entries(list.items).flatMap(([pack, items]) => Object.entries(items).map(([id, e]) => ({ pack, id, ...e })));
    assert.equal(list.count, 384);
    assert.equal(all.length, 384);
    assert.equal(all.filter((e) => e.access === 'regular').length, 366);
    assert.equal(all.filter((e) => e.access === 'gm').length, 16);
    assert.equal(all.filter((e) => e.access === 'none').length, 2);
    const expected = { ubiquitous: [0, 0], abundant: [5, 0], plentiful: [16, 0], common: [32, 0], average: [30, 0], scarce: [61, 0], rare: [75, 0], veryRare: [92, 0], extremelyRare: [37, 5], nearUnique: [18, 11], unique: [0, 0] };
    for (const [stage, [regular, gm]] of Object.entries(expected)) {
        assert.equal(all.filter((e) => e.stage === stage && e.access === 'regular').length, regular, `${stage} regular`);
        assert.equal(all.filter((e) => e.stage === stage && e.access === 'gm').length, gm, `${stage} gm`);
    }
    assert.deepEqual(all.filter((e) => e.access === 'none').map((e) => e.name).sort(), ['Improvised', 'Unarmed']);
    for (const e of all) for (const t of e.tags) assert.ok(TRADE_TAGS.includes(t), `${e.name}: ${t}`);
});

test('every list entry is assigned by its stable id to exactly one item of the pack sources; names and DH2 stages agree; nothing is left over', () => {
    const byUuid = new Map(sources.map((s) => [s.uuid, s]));
    assert.equal(sources.length, 384, 'the seven trade compendia hold exactly 384 items');
    assert.equal(byUuid.size, 384, 'all ids are unique');
    const seen = new Set();
    for (const [pack, items] of Object.entries(list.items)) {
        for (const [id, e] of Object.entries(items)) {
            const s = byUuid.get(`Compendium.dark-heresy-2nd.${pack}.Item.${id}`);
            assert.ok(s, `${pack}/${id} ${e.name} has no item`);
            assert.equal(s.name, e.name);
            if (e.stage) assert.equal(normalizeStage(s.doc.system?.availability), e.stage, `${e.name}: the DH2 value of the item and the list differ`);
            seen.add(s.uuid);
        }
    }
    assert.equal(seen.size, sources.length, 'an item of the repository that the list does not know would be a difference report');
});

test('the chance sheet of the list: all 375 tradable items x 6 profiles from the matrix', () => {
    const byName = new Map();
    for (const e of Object.values(list.items).flatMap((i) => Object.values(i))) byName.set(e.name, [...(byName.get(e.name) ?? []), e]);
    const used = new Map();
    let checked = 0;
    for (const row of chancesSheet) {
        const n = used.get(row.name) ?? 0;
        used.set(row.name, n + 1);
        const e = byName.get(row.name)?.[n];
        assert.ok(e, row.name);
        if (e.access === 'none') {
            assert.deepEqual(row.chances, [null, null, null, null, null, null]);
            continue;
        }
        PROFILE_ORDER.forEach((profile, i) => assert.equal(chanceOfStage(profile, e.stage), row.chances[i], `${row.name} ${profile}`));
        checked += 6;
    }
    assert.equal(checked, 375 * 6);
});

const injected = () => sources.map((s) => {
    const doc = structuredClone(s.doc);
    injectMarket(doc, list.items[s.pack][s.id]);
    return { s, doc };
});

test('the build writes the market data into the items; items and their DH2 values stay as they are', () => {
    for (const { s, doc } of injected()) {
        const flag = doc.flags['dark-heresy-2nd'].market;
        const listed = list.items[s.pack][s.id];
        assert.deepEqual(flag.tags, listed.tags, s.name);
        assert.equal(flag.access, listed.access === 'gm' ? 'gm' : undefined, s.name);
        assert.equal(flag.tradable, listed.access === 'none' ? false : undefined, s.name);
        assert.equal(flag.availability, undefined, `${s.name}: the stage is written only when it differs from the DH2 value`);
        assert.equal(doc.system.availability, s.doc.system.availability);
        assert.equal(doc.system.price, s.doc.system.price);
    }
});

test('the build keeps manual assignments: a manual tag list, access or stage in the source wins; a second run changes nothing', () => {
    const listed = { name: 'X', stage: 'rare', access: 'gm', tags: ['tools'] };
    const doc = { name: 'X', system: { availability: 'Scarce' }, flags: { 'dark-heresy-2nd': { market: { tags: ['luxury'], access: 'regular', availability: 'abundant' } } } };
    injectMarket(doc, listed);
    assert.deepEqual(doc.flags['dark-heresy-2nd'].market, { tags: ['luxury'], access: 'regular', availability: 'abundant' });
    const empty = { name: 'Y', system: { availability: 'Rare' }, flags: { 'dark-heresy-2nd': { market: { tags: [] } } } };
    injectMarket(empty, { ...listed, tags: ['tools'] });
    assert.deepEqual(empty.flags['dark-heresy-2nd'].market.tags, [], 'a reviewed empty list is a manual assignment too');
    const fresh = { name: 'Z', system: { availability: 'Scarce' } };
    injectMarket(fresh, listed);
    const once = structuredClone(fresh);
    injectMarket(fresh, listed);
    assert.deepEqual(fresh, once);
    assert.equal(fresh.flags['dark-heresy-2nd'].market.availability, 'rare', 'differs from the DH2 value: written');
});

const entries = () => injected().map(({ s, doc }) => buildEntry({ uuid: s.uuid, name: s.name, type: doc.type, system: doc.system, flags: doc.flags }));

test('the catalogue: 366 regular, 16 GM exclusive, 2 not tradable; the two system entries are never listed and never buyable', () => {
    const all = entries();
    assert.equal(all.filter((e) => e.access === 'regular').length, 366);
    assert.equal(all.filter((e) => e.access === 'gm').length, 16);
    const none = all.filter((e) => e.access === 'none');
    assert.deepEqual(none.map((e) => e.name).sort(), ['Improvised', 'Unarmed']);
    assert.ok(none.every((e) => !isBuyable(e) && !e.tradable));
    const shown = searchCatalog(all, {}, { perPage: 1000 });
    assert.equal(shown.total, 382);
    assert.ok(!shown.rows.some((e) => ['Improvised', 'Unarmed'].includes(e.name)));
    assert.equal(searchCatalog(all, { text: 'unarmed' }).total, 0);
    // the distribution of the eleven stages as the order lists it
    const count = (stage, access) => all.filter((e) => e.baseTier === stage && e.access === access).length;
    assert.deepEqual(STAGES.map((st) => count(st, 'regular') + count(st, 'gm')), [0, 5, 16, 32, 30, 61, 75, 92, 42, 29, 0]);
    assert.ok(all.filter((e) => e.access !== 'none').every((e) => e.baseTier && isBuyable(e)));
    assert.equal(accessOf({ tradable: false }), 'none');
    assert.equal(accessOf({ access: 'gm' }), 'gm');
    assert.equal(accessOf(undefined), 'regular');
});

test('trade tags: the four decisions of the order, the list wins over the classifier, no substring hits', () => {
    const all = entries();
    const tagsOf = (name) => all.find((e) => e.name === name).tags.slice().sort();
    assert.deepEqual(tagsOf('De-Tox'), ['consumables', 'medicine']);
    assert.deepEqual(tagsOf('Tranq'), ['consumables', 'drugs']);
    assert.deepEqual(tagsOf('Desoleum Fungus'), ['consumables', 'drugs']);
    assert.deepEqual(tagsOf('Mould Suit'), ['clothing']);
    assert.ok(TRADE_TAGS.includes('drugs'));
    // priority: a stored list (also an empty one) is never replaced by the automatic one
    assert.deepEqual(classify({ type: 'weapon', name: 'Integration Cannon', itemTags: [] }), []);
    assert.deepEqual(classify({ type: 'tool', name: 'Ration Pack', itemTags: ['luxury'] }).map((t) => t.tag), ['luxury']);
    // only without any list: structure by type first, name rules at the start of a word only
    const auto = (type, name) => classify({ type, name }).map((t) => t.tag);
    assert.ok(!auto('weapon', 'Integration Cannon').includes('food'));
    assert.ok(!auto('cybernetic', 'Internal Reservoir').includes('industrialEquipment'));
    assert.ok(!auto('weapon', 'Photon Flash Grenade').includes('electronics'));
    assert.ok(!auto('weapon', 'Thunder Hammer').includes('simpleTools'));
    assert.ok(auto('consumable', 'Ration Pack').includes('food'));
    assert.ok(auto('drug', 'Lho-Sticks').includes('drugs'));
    assert.ok(all.filter((e) => e.access !== 'none').every((e) => !e.issues.includes('no-tags')), 'a reviewed item without tags is no gap in the report');
});

/* ------------------------------------------------------------ the eleven stages ------------------------------------------------------------ */

test('the matrix: 11 stages x 6 profiles, central and data driven; unique is always closed', () => {
    assert.equal(STAGES.length, 11);
    assert.equal(Object.keys(STAGE_MATRIX).length, 11);
    assert.deepEqual(STAGES.map((s) => STAGE_MATRIX[s].length), Array(11).fill(6));
    for (const profile of PROFILE_ORDER) assert.deepEqual(STAGES.map((s) => MARKET_PROFILES[profile][s]), STAGES.map((s) => chanceOfStage(profile, s)));
    assert.deepEqual(STAGE_MATRIX.nearUnique, [0, 0, 0, 0, 1, 5]);
    assert.ok(STAGE_MATRIX.unique.every((c) => c === 0));
    assert.deepEqual(Object.values(STAGE_COLOURS), ['#B8B8B8', '#D0D0D0', '#A4C58A', '#77B978', '#65B7AB', '#6FA7DF', '#AC85DA', '#CE79C8', '#E6A052', '#E8CA72', '#E56B6B']);
});

test('near unique: 1 % on a hive world, 5 % on a forge world, closed below; a roll is asked only between 1 and 99', () => {
    const ev = (profile) => evaluate({ baseTier: 'nearUnique', profile });
    assert.equal(ev('hive').chance, 1);
    assert.equal(ev('forge').chance, 5);
    for (const p of ['primitive', 'feudal', 'agrarian', 'shrine']) assert.equal(ev(p).chance, 0, p);
    assert.equal(planCheck({ evaluation: ev('hive'), entry: null, now: 1, visitId: 'v', routesOpen: true }).action, 'roll');
});

test('chance 0 % never rolls, chance 100 % is there without a roll; location -none- has no trade', () => {
    const closed = evaluate({ baseTier: 'rare', profile: 'primitive' });
    assert.equal(planCheck({ evaluation: closed, entry: null, now: 1, visitId: 'v', routesOpen: true }).action, 'blocked');
    const sure = evaluate({ baseTier: 'ubiquitous', profile: 'primitive' });
    assert.equal(planCheck({ evaluation: sure, entry: null, now: 1, visitId: 'v', routesOpen: true }).action, 'always');
    assert.equal(tradeStatus({ id: 'x', worldType: 'dead', tradeEnabled: true }).ok, false);
    assert.equal(tradeStatus({ id: 'x', marketProfile: 'none', worldType: 'hive', tradeEnabled: true }).ok, false);
    assert.equal(marketStatus({ trade: tradeStatus(null), evaluation: sure }), 'noLocation');
});

test('index limits: the sum of everything is made first, then the result is limited to 0..10', () => {
    const mod = (steps) => ({ mode: 'steps', steps, unit: UNIT_STAGE });
    assert.equal(clampSteps(99), 10);
    assert.equal(clampSteps(-99), -10);
    assert.equal(clampSteps(3.9), 3);
    assert.equal(clampSteps('x'), 0);
    for (const base of STAGES) for (const q of ['Poor', 'Common', 'Good', 'Best']) for (const steps of [-10, -4, 0, 4, 10]) {
        const e = evaluate({ baseTier: base, craftsmanship: q, profile: 'hive', modifier: mod(steps) });
        assert.ok(e.index >= 0 && e.index <= 10);
    }
    // not limited in between: Best (+4) and a local -4 on a rare item: 6 + 4 - 4 = 6, not 10 - 4
    assert.equal(evaluate({ baseTier: 'rare', craftsmanship: 'Best', profile: 'hive', modifier: mod(-4) }).index, 6);
    assert.equal(evaluate({ baseTier: 'ubiquitous', craftsmanship: 'Poor', profile: 'hive', modifier: mod(4) }).index, 3, '0 - 1 + 4');
    const high = evaluate({ baseTier: 'nearUnique', craftsmanship: 'Best', profile: 'hive', modifier: mod(10) });
    assert.deepEqual([high.index, high.calc.clamped, high.calc.raw], [10, true, 23]);
    assert.equal(evaluate({ baseTier: 'ubiquitous', craftsmanship: 'Poor', profile: 'hive', modifier: mod(-10) }).index, 0);
});

test('the calculation order: fixed stage, craftsmanship, local modifier, one limit; an original Unique stays SL only', () => {
    const fixed = { mode: 'fixedTier', tier: 'rare', unit: UNIT_STAGE };
    const e = evaluate({ baseTier: 'ubiquitous', craftsmanship: 'Good', profile: 'agrarian', modifier: fixed });
    assert.deepEqual([e.calc.baseIndex, e.calc.fixedIndex, e.calc.craftShift, e.index], [0, 6, 2, 8], 'the fixed stage replaces the base, quality is added on top');
    const unique = evaluate({ baseTier: 'unique', craftsmanship: 'Poor', profile: 'forge', modifier: { mode: 'steps', steps: -10, unit: UNIT_STAGE } });
    assert.deepEqual([unique.tier, unique.chance, unique.exotic, unique.calc.lockedUnique], ['unique', 0, true, true]);
    const trade = tradeStatus({ id: 'f', worldType: 'forge', tradeEnabled: true });
    assert.equal(marketStatus({ trade, evaluation: unique }), 'exotic', 'without a release of the GM: closed');
    assert.equal(marketStatus({ trade, evaluation: unique, released: true }), 'found');
    // a Unique that the GM fixed locally is a local decision of the market; the item data stays
    const local = evaluate({ baseTier: 'rare', craftsmanship: 'Poor', profile: 'forge', modifier: { mode: 'fixedTier', tier: 'unique', unit: UNIT_STAGE } });
    assert.deepEqual([local.tier, local.baseTier, local.chance], ['unique', 'rare', 0]);
    // an original Unique ignores a local fixed stage
    assert.equal(evaluate({ baseTier: 'unique', profile: 'forge', modifier: { mode: 'fixedTier', tier: 'common', unit: UNIT_STAGE } }).tier, 'unique');
});

test('no double bonus: overlapping trade tags give one modifier, the craftsmanship is no modifier', () => {
    const mods = [
        { id: 'a', scope: { level: 'tag', key: 'tools' }, mode: 'steps', steps: -2, unit: UNIT_STAGE },
        { id: 'b', scope: { level: 'tag', key: 'simpleTools' }, mode: 'steps', steps: -2, unit: UNIT_STAGE },
    ];
    const r = resolveModifier(mods, { uuid: 'u', tags: ['tools', 'simpleTools'] });
    assert.equal(evaluate({ baseTier: 'rare', craftsmanship: 'Good', profile: 'hive', modifier: r.modifier }).index, 6, '6 + 2 (Good) - 2 (one modifier)');
});

/* ------------------------------------------------------------ SL exclusive and not tradable ------------------------------------------------------------ */

const hive = tradeStatus({ id: 'h', worldType: 'hive', tradeEnabled: true });

test('SL exclusive: the rarity stays, a roll alone never opens it, the release opens the access but the roll still has to succeed', () => {
    const closed = evaluate({ baseTier: 'extremelyRare', profile: 'hive', access: 'gm' });
    assert.equal(closed.tier, 'extremelyRare');
    assert.equal(marketStatus({ trade: hive, evaluation: closed }), 'approval');
    assert.equal(marketStatus({ trade: hive, evaluation: closed, entry: { success: true } }), 'approval', 'even a stored success does not open it');
    assert.equal(planCheck({ evaluation: closed, entry: null, now: 1, visitId: 'v', routesOpen: true }).action, 'roll', 'the planner is not the gate: the services refuse before (availability-service runCheck)');
    const desc = { uuid: 'u', category: 'armour', access: 'gm' };
    const g = gate({ location: { releasedItems: [{ id: 'r', key: 'u', actorId: null, once: false }] }, desc, modifier: null, actorId: 'a' });
    assert.deepEqual([g.released, g.accessGranted, g.rollRequired], [true, true, true]);
    const open = evaluate({ baseTier: 'extremelyRare', profile: 'hive', access: 'gm', accessGranted: g.accessGranted });
    assert.equal(marketStatus({ trade: hive, evaluation: open, released: g.released && !g.rollRequired }), 'unchecked', 'released, but the roll is still due');
    assert.equal(marketStatus({ trade: hive, evaluation: open, entry: { success: true } }), 'found');
    assert.equal(marketStatus({ trade: hive, evaluation: open, entry: { success: false }, retry: { allowed: false } }), 'outOfStock');
    // a normal item: the release is the purchase
    const plain = gate({ location: { releasedItems: [{ id: 'r', key: 'u', actorId: null, once: false }] }, desc: { uuid: 'u', category: 'armour' }, modifier: null, actorId: 'a' });
    assert.equal(plain.rollRequired, undefined);
});

test('SL exclusive in the row of a player: the seal is shown, a stored result proves the access', () => {
    const entry = buildEntry({ uuid: 'u1', name: 'Rosarius', type: 'forceField', system: { price: 1000, availability: 'Extremely Rare', craftsmanship: 'Common' } }, { market: { access: 'gm', tags: [] } });
    const ctx = { trade: hive, stored: emptyAvailability(), areaId: 'a', visitId: 'v', now: 1, routesOpen: true, hidden: true };
    assert.equal(rowView(entry, ctx).status, 'approval');
    const stored = record(emptyAvailability(), 'a', entryKey('u1', 'standard'), { success: true, visitId: 'v', attemptedAt: 1 });
    assert.equal(rowView(entry, { ...ctx, stored }).status, 'found');
    assert.equal(rowView(entry, { ...ctx, stored: record(emptyAvailability(), 'a', entryKey('u1', 'standard'), { success: false, visitId: 'v', attemptedAt: 1 }) }).status, 'outOfStock');
});

test('not tradable (Improvised, Unarmed): flag market.tradable=false, no purchase, no sale, no manipulated request', () => {
    const e = buildEntry({ uuid: 'u2', name: 'Unarmed', type: 'weapon', system: { price: 50, availability: '', craftsmanship: 'Common' } }, { market: { tradable: false, tags: [] } });
    assert.equal(e.access, 'none');
    assert.equal(isBuyable(e), false);
    const ev = evaluate({ baseTier: 'common', profile: 'hive', access: 'none' });
    assert.equal(ev.notTradable, true);
    assert.equal(marketStatus({ trade: hive, evaluation: ev, released: true }), 'notTradable', 'not even a release opens it');
    // the order the executor plans for a manipulated request: the line has the status notTradable and the whole order is refused
    const plan = planOrder({ lines: [{ key: 'u2', name: 'Unarmed', qty: 1, status: 'notTradable', unit: 50 }], balance: 1000 });
    assert.deepEqual([plan.ok, plan.reason], [false, 'status']);
    // the sale
    const sale = searchResult({ base: { id: 's', actorId: 'a', itemId: 'i', key: 'k', name: 'N', qty: 1, listPrice: 50, craftsmanship: 'Common', tier: 'common' }, evaluation: ev, profile: 'hive', pushes: 0, factorPercent: 100, roll: 1, now: 1, visitId: 'v', by: 'u' });
    assert.equal(sale.status, 'failed');
});

/* ------------------------------------------------------------ migration ------------------------------------------------------------ */

test('modifier migration: steps are doubled once, the marker makes it idempotent, the craftsmanship is not touched', () => {
    const old = [{ id: 'a', mode: 'steps', steps: -2 }, { id: 'b', mode: 'steps', steps: -1 }, { id: 'c', mode: 'steps', steps: 0 }, { id: 'd', mode: 'steps', steps: 1 }, { id: 'e', mode: 'steps', steps: 2 }];
    const frozen = structuredClone(old);
    const r = migrateModifiers(old);
    assert.deepEqual(old, frozen, 'the input is not changed');
    assert.deepEqual(r.modifiers.map((m) => m.steps), [-4, -2, 0, 2, 4]);
    assert.ok(r.modifiers.every((m) => m.unit === UNIT_STAGE));
    assert.equal(r.changed, 5);
    const again = migrateModifiers(r.modifiers);
    assert.deepEqual(again.modifiers, r.modifiers);
    assert.equal(again.changed, 0);
    // reading a stored old modifier gives the same value as the migration (the world works before it is migrated)
    assert.deepEqual(old.map((m) => applyModifier(m).steps), [-4, -2, 0, 2, 4]);
    assert.deepEqual(r.modifiers.map((m) => applyModifier(m).steps), [-4, -2, 0, 2, 4], 'and a migrated one is read the same way, not doubled again');
    assert.deepEqual(applyModifier({ mode: 'steps', steps: -3, unit: UNIT_STAGE }).steps, -3, 'a new modifier of the GM is in single stages');
    // other modes stay
    assert.deepEqual(normalizeModifier({ mode: 'unavailable', id: 'x' }), { mode: 'unavailable', id: 'x' });
    assert.deepEqual(normalizeModifier({ mode: 'fixedChance', chance: 40 }), { mode: 'fixedChance', chance: 40 });
});

test('fixedTier migration: the four old tiers; the probabilities stay what they were', () => {
    const table = { widespread: ['ubiquitous', 0], scarce: ['scarce', 5], rare: ['rare', 6], exotic: ['unique', 10] };
    assert.deepEqual(LEGACY_TIER_STAGE, { widespread: 'ubiquitous', scarce: 'scarce', rare: 'rare', exotic: 'unique' });
    // the old chances of the four tiers per profile
    const oldChance = { primitive: [100, 15, 0, 0], feudal: [100, 30, 5, 0], agrarian: [100, 45, 15, 0], shrine: [100, 60, 25, 0], hive: [100, 75, 35, 0], forge: [100, 90, 45, 0] };
    ['widespread', 'scarce', 'rare', 'exotic'].forEach((tier, i) => {
        const [stage, index] = table[tier];
        const m = normalizeModifier({ id: 'f', mode: 'fixedTier', tier });
        assert.deepEqual([m.tier, m.unit, m.legacyTier], [stage, UNIT_STAGE, tier]);
        assert.equal(STAGES.indexOf(m.tier), index);
        for (const profile of PROFILE_ORDER) assert.equal(evaluate({ baseTier: 'common', profile, modifier: m }).chance, oldChance[profile][i], `${tier} ${profile}`);
    });
    // idempotent, and a new key is kept
    const once = normalizeModifier({ mode: 'fixedTier', tier: 'exotic' });
    assert.deepEqual(normalizeModifier(once), once);
    assert.equal(normalizeModifier({ mode: 'fixedTier', tier: 'veryRare', unit: UNIT_STAGE }).tier, 'veryRare');
    // a migrated Unique is a local decision: the item data stays
    const e = evaluate({ baseTier: 'common', profile: 'forge', modifier: once });
    assert.deepEqual([e.tier, e.baseTier, e.exotic], ['unique', 'common', true]);
});

test('world specialisations: the standard configurations give two stages, and every sample template is in single stages', () => {
    assert.equal(SPEC_STEPS, 2);
    for (const spec of Object.values(SPECIALISATIONS)) {
        const mods = specialisationModifiers(spec);
        assert.ok(mods.filter((m) => m.id.startsWith('spec:easier')).every((m) => m.steps === -2 && m.unit === UNIT_STAGE));
        assert.ok(mods.filter((m) => m.id.startsWith('spec:harder')).every((m) => m.steps === 2 && m.unit === UNIT_STAGE));
    }
    const mining = adoptSpecialisations(newLocation('m', { worldType: 'mining' }));
    assert.equal(mining.modifiers.length, 4);
    assert.ok(mining.modifiers.every((m) => Math.abs(m.steps) === 2));
    for (const tpl of Object.values(SAMPLE_TEMPLATES)) for (const m of tpl.modifiers) if (m.mode === 'steps') assert.equal(m.unit, UNIT_STAGE);
    assert.equal(STATE_VERSION, 2);
    assert.deepEqual(validateLocation(fromTemplate(SAMPLE_TEMPLATES.krathos, 'k')), []);
});

const oldWorld = () => ({
    state: {
        version: 1, activeId: 'a', visit: { worldId: 'w', visitId: 'v1' },
        locations: {
            a: { id: 'a', worldId: 'w', modifiers: [{ id: 'm1', mode: 'steps', steps: -1, scope: { level: 'tag', key: 'tools' } }, { id: 'm2', mode: 'fixedTier', tier: 'exotic', scope: { level: 'item', key: 'u1' } }, { id: 'm3', mode: 'unavailable', scope: { level: 'item', key: 'u2' } }, { id: 'm4', mode: 'fixedChance', chance: 30, scope: { level: 'item', key: 'u3' } }], releasedItems: [{ id: 'r', key: 'u9', actorId: null, once: true }], authorizations: ['house'], blockedItems: ['u5'], blockedCategories: ['weapon'], gmNotes: 'secret', tradeEnabled: true, marketProfile: 'hive' },
            b: { id: 'b', worldId: 'w2', modifiers: [{ id: 'm5', mode: 'steps', steps: 2, unit: 'stage' }, { id: 'm6', mode: 'fixedTier', tier: 'scarce' }, { id: 'm7', mode: 'fixedTier', tier: 'bogus' }] },
        },
    },
    availability: { areas: { w: { 'u1|standard': { success: false, roll: 80, chance: 45, tier: 'scarce', visitId: 'v1', attemptedAt: 5000, by: 'gm' }, 'u2|good': { success: true, roll: 3, chance: 75, tier: 'widespread', visitId: 'v1', attemptedAt: 5100, by: 'gm' } } } },
    sales: { records: { s1: { id: 's1', status: 'failed', tier: 'exotic', pushes: 1, unit: null, visitId: 'v1', attemptedAt: 6000 } } },
});

test('world migration: counts, no change to results and retry windows, releases and notes untouched, idempotent', () => {
    const before = oldWorld();
    const frozen = structuredClone(before);
    const { data, report } = migrateWorld(before);
    assert.deepEqual(before, frozen, 'dry run: nothing is written into the input');
    assert.equal(report.modifiers.stepsMigrated, 1);
    assert.equal(report.modifiers.fixedTierMigrated, 2);
    assert.deepEqual(report.modifiers.fixedTierByTier, { exotic: 1, scarce: 1 });
    assert.equal(report.modifiers.alreadyMigrated, 1);
    assert.deepEqual(report.modifiers.unknownFixedTier, [{ locationId: 'b', modifierId: 'm7', tier: 'bogus' }]);
    assert.equal(report.locations.changed, 2);
    assert.deepEqual([report.availability.entries, report.availability.relabelled, report.availability.resultsKept], [2, 1, 2]);
    assert.equal(report.untouched.activeRetryWindows, 1);
    assert.deepEqual([report.untouched.releases, report.untouched.authorizations, report.untouched.blockedItems, report.untouched.blockedCategories], [1, 1, 1, 1]);
    assert.equal(report.sales.relabelled, 1);
    assert.deepEqual(verifyMigration(before, data), []);
    // the failed result and its retry window are exactly as before: no free retry
    const was = before.availability.areas.w['u1|standard'];
    const now = data.availability.areas.w['u1|standard'];
    for (const f of ['success', 'roll', 'chance', 'visitId', 'attemptedAt', 'by']) assert.equal(now[f], was[f], f);
    assert.equal(now.tier, 'scarce');
    assert.equal(data.availability.areas.w['u2|good'].tier, 'ubiquitous');
    assert.equal(data.availability.areas.w['u2|good'].legacyTier, 'widespread');
    assert.equal(canRetry({ attempt: now, now: 5000 + 3 * DAY, visitId: 'v1', routesOpen: true }).allowed, false);
    assert.equal(canRetry({ attempt: now, now: 5000 + WEEK, visitId: 'v1', routesOpen: true }).allowed, true, 'seven days of in-game time, as before');
    const a = data.state.locations.a;
    assert.deepEqual(a.modifiers.map((m) => [m.mode, m.steps ?? m.tier ?? m.chance]), [['steps', -2], ['fixedTier', 'unique'], ['unavailable', undefined], ['fixedChance', 30]]);
    assert.deepEqual([a.releasedItems, a.authorizations, a.blockedItems, a.gmNotes], before.state.locations.a.releasedItems.length ? [before.state.locations.a.releasedItems, ['house'], ['u5'], 'secret'] : []);
    assert.equal(data.state.version, 2);
    // idempotent
    const second = migrateWorld(data);
    assert.equal(needsMigration(second.report), false);
    assert.equal(needsMigration(report), true);
    assert.deepEqual(second.data.state.locations, data.state.locations);
    // an empty world needs nothing
    assert.equal(needsMigration(migrateWorld({ state: { locations: {} }, availability: { areas: {} }, sales: { records: {} } }).report), false);
});

test('backup and restore: the bundle holds exactly the data before, a restore gives it back; a wrong bundle is refused', () => {
    const before = oldWorld();
    const bundle = backupBundle(before, { at: 1 });
    const { data } = migrateWorld(before);
    assert.notDeepEqual(data.state, before.state);
    assert.deepEqual(restoreBundle(bundle), before);
    assert.equal(restoreBundle({ schema: 'other', data: {} }), null);
    assert.equal(restoreBundle(null), null);
    const copy = restoreBundle(bundle);
    copy.state.locations.a.modifiers.length = 0;
    assert.equal(bundle.data.state.locations.a.modifiers.length, 4, 'the bundle is independent');
});

test('the migration finds a broken result: a changed field is reported', () => {
    const before = oldWorld();
    const data = structuredClone(migrateWorld(before).data);
    data.availability.areas.w['u1|standard'].attemptedAt = 99999;
    assert.ok(verifyMigration(before, data).some((p) => p.includes('attemptedAt')));
});

/* ------------------------------------------------------------ selling ------------------------------------------------------------ */

test('selling, variant B: 50 % of the price rounded up; every push halves again and gives the buyer two stages; no useless push', () => {
    assert.equal(sellOffer({ listPrice: 101, craftsmanship: 'Common' }).unit, 51);
    assert.equal(sellOffer({ listPrice: 101, craftsmanship: 'Good' }).regular, 101, 'quality-adjusted list price 202, half');
    const chain = [0, 1, 2, 3].map((p) => sellOffer({ listPrice: 1000, itemTier: 'veryRare', pushes: p }));
    assert.deepEqual(chain.map((o) => o.unit), [500, 250, 125, 63]);
    assert.deepEqual(chain.map((o) => o.buyerTier), ['veryRare', 'scarce', 'common', 'abundant']); // 7 -> 5 -> 3 -> 1
    assert.equal(sellOffer({ listPrice: 1000, factorPercent: 80 }).unit, 400, 'the location factor once');
    const failed = { status: 'failed', tier: 'rare', pushes: 0 };
    assert.equal(pushAllowed(failed), true);
    assert.equal(pushAllowed({ ...failed, pushes: 3 }), false, 'the buyer is ubiquitous: a further halving offers nothing');
    assert.equal(pushAllowed({ ...failed, status: 'found' }), false, 'only after a failed search');
});

/* ------------------------------------------------------------ the stock ------------------------------------------------------------ */

test('stock: determined once per visit, shared, reduced by a purchase, never below zero, restored by an undo', () => {
    let state = emptyStock();
    const base = { mode: 'rules', profile: 'agrarian', tier: 'scarce', areaId: 'w', key: 'u1|standard', visitId: 'v1' };
    let rolls = 0;
    const first = ensureStock({ ...base, state, roll: () => (rolls++, 7) });
    assert.equal(first.entry.remaining, 7);
    state = first.state;
    const second = ensureStock({ ...base, state, roll: () => (rolls++, 2) });
    assert.equal(rolls, 1, 'a second ask does not roll again');
    assert.equal(second.entry.remaining, 7);
    const take = takeStock(state, { areaId: 'w', key: base.key, visitId: 'v1', qty: 3 });
    assert.equal(take.ok, true);
    assert.equal(stockEntry(take.state, 'w', base.key, 'v1').remaining, 4);
    assert.equal(takeStock(take.state, { areaId: 'w', key: base.key, visitId: 'v1', qty: 5 }).reason, 'stock');
    const empty = takeStock(take.state, { areaId: 'w', key: base.key, visitId: 'v1', qty: 4 });
    assert.equal(stockEntry(empty.state, 'w', base.key, 'v1').remaining, 0);
    assert.equal(ensureStock({ ...base, state: empty.state, roll: () => 10 }).entry.remaining, 0, 'an empty stock is not refilled by a new look');
    // undo gives back, never above the determined total
    const undone = giveBackStock(empty.state, { areaId: 'w', key: base.key, visitId: 'v1', qty: 3 });
    assert.equal(stockEntry(undone, 'w', base.key, 'v1').remaining, 3);
    assert.equal(stockEntry(giveBackStock(undone, { areaId: 'w', key: base.key, visitId: 'v1', qty: 99 }), 'w', base.key, 'v1').remaining, 7);
    // another visit determines anew
    assert.equal(stockEntry(state, 'w', base.key, 'v2'), null);
    assert.equal(ensureStock({ ...base, state, visitId: 'v2', roll: () => 3 }).entry.remaining, 3);
});

test('stock: unlimited stages, exactly one, release only, GM base, simple and custom mode', () => {
    const ens = (o) => ensureStock({ state: emptyStock(), areaId: 'w', key: 'k', visitId: 'v', roll: () => 5, ...o });
    assert.equal(ens({ mode: 'rules', profile: 'hive', tier: 'abundant' }).entry.remaining, null, 'unlimited');
    assert.equal(ens({ mode: 'rules', profile: 'hive', tier: 'extremelyRare' }).entry.remaining, 1);
    assert.equal(ens({ mode: 'rules', profile: 'forge', tier: 'nearUnique' }).entry.remaining, 1);
    assert.equal(ens({ mode: 'rules', profile: 'forge', tier: 'unique' }).block, 'release');
    assert.equal(ens({ mode: 'rules', profile: 'hive', tier: 'common' }).block, 'needs-gm');
    assert.equal(ens({ mode: 'rules', profile: 'hive', tier: 'common', gmBase: 6 }).entry.remaining, 18);
    assert.equal(ens({ mode: 'rules', profile: 'feudal', tier: 'plentiful' }).entry.remaining, 4);
    assert.equal(ens({ mode: 'simple', profile: 'agrarian', tier: 'rare' }).entry.remaining, null, 'simple: unlimited');
    assert.equal(ens({ mode: 'custom', profile: 'agrarian', tier: 'rare', custom: { rare: 2 } }).entry.remaining, 2);
    assert.equal(ens({ mode: 'custom', profile: 'agrarian', tier: 'scarce', custom: { rare: 2 } }).entry.remaining, null);
});

test('an order against a stock: all lines of one variant together, all or none', () => {
    const line = (o) => ({ key: 'u1', name: 'X', qty: 1, status: 'found', unit: 10, stockKey: 'u1|standard', stock: 3, ...o });
    assert.equal(planOrder({ lines: [line({ qty: 3 })], balance: 100 }).ok, true);
    assert.equal(planOrder({ lines: [line({ qty: 4 })], balance: 1000 }).reason, 'stock');
    assert.equal(planOrder({ lines: [line({ qty: 2 }), line({ qty: 2 })], balance: 1000 }).reason, 'stock', 'two lines of the same variant add up');
    assert.equal(planOrder({ lines: [line({ qty: 5, stock: null })], balance: 1000 }).ok, true, 'unlimited');
    assert.equal(planOrder({ lines: [line({ stock: undefined, stockBlock: 'needs-gm' })], balance: 1000 }).reason, 'stock-config');
    const state = ensureStock({ state: emptyStock(), mode: 'rules', profile: 'primitive', tier: 'scarce', areaId: 'w', key: 'a|standard', visitId: 'v' }).state;
    const lines = [{ areaId: 'w', key: 'a|standard', visitId: 'v', qty: 1 }, { areaId: 'w', key: 'a|standard', visitId: 'v', qty: 1 }];
    assert.equal(takeStockLines(state, lines).ok, false, 'the second piece is not there: nothing is taken');
    assert.equal(stockEntry(state, 'w', 'a|standard', 'v').remaining, 1);
});

/* ------------------------------------------------------------ booking, undo, several clients ------------------------------------------------------------ */

function fakeOrderEnv({ stock = 5, fail = false } = {}) {
    const bank = { balance: 1000, log: [], stock };
    const env = {
        orderId: 'o1', actorName: 'A', userName: 'U', at: 1,
        lines: [{ key: 'u1', name: 'Item', qty: 2, status: 'found', unit: 50, stockKey: 'u1|standard', stock }],
        readAccount: () => ({ balance: bank.balance, log: bank.log }),
        writeAccount: async (a) => { await Promise.resolve(); bank.balance = a.balance; bank.log = a.log; },
        warn: () => {}, tell: async () => {},
        addItems: async () => { await Promise.resolve(); if (fail) throw new Error('boom'); return [{ id: 'i1', name: 'Item' }]; },
        reserveStock: async (lines) => { if (bank.stock < lines[0].qty) return false; bank.stock -= lines[0].qty; return true; },
        releaseStock: async (lines) => { bank.stock += lines[0].qty; },
    };
    return { env, bank };
}

test('an order: Solar and stock are booked together; a failure gives both back; the same order twice books once', async () => {
    const ok = fakeOrderEnv();
    const r = await orderFlow(ok.env);
    assert.equal(r.status, 'done');
    assert.deepEqual([ok.bank.balance, ok.bank.stock], [900, 3]);
    const failing = fakeOrderEnv({ fail: true });
    const bad = await orderFlow(failing.env);
    assert.equal(bad.status, 'failed');
    assert.deepEqual([failing.bank.balance, failing.bank.stock], [1000, 5], 'money and stock are back');
    // the same order id twice, one after the other (the intake queue runs requests in turn)
    const race = fakeOrderEnv();
    const a = await orderFlow(race.env);
    const b = await orderFlow(race.env);
    assert.deepEqual([a.status, b.status], ['done', 'duplicate']);
    assert.deepEqual([race.bank.balance, race.bank.stock], [900, 3]);
    // and again later with the same id: the log of the account knows it
    assert.equal((await orderFlow(race.env)).status, 'duplicate');
    assert.equal(race.bank.stock, 3);
    // the stock is gone: the order is refused before any money moves
    const gone = fakeOrderEnv({ stock: 1 });
    gone.env.lines[0].stock = 5; // the client-side view was old; the reservation decides
    const refused = await orderFlow(gone.env);
    assert.deepEqual([refused.status, refused.reason], ['refused', 'stock']);
    assert.equal(gone.bank.balance, 1000);
});

test('undo of a purchase: money, items and stock come back', () => {
    const entry = { id: 'o1', kind: 'buy', undoneAt: null, total: 100, created: [{ id: 'i1', name: 'Item', qty: 2 }], stock: [{ areaId: 'w', key: 'u1|standard', visitId: 'v', qty: 2 }] };
    const plan = planUndoBuy({ entry, items: new Map([['i1', 2]]) });
    assert.deepEqual([plan.ok, plan.refund, plan.ops[0].destroy], [true, 100, true]);
    let state = ensureStock({ state: emptyStock(), mode: 'rules', profile: 'agrarian', tier: 'scarce', areaId: 'w', key: 'u1|standard', visitId: 'v', roll: () => 6 }).state;
    state = takeStock(state, entry.stock[0]).state;
    assert.equal(stockEntry(state, 'w', 'u1|standard', 'v').remaining, 4);
    for (const s of entry.stock) state = giveBackStock(state, s);
    assert.equal(stockEntry(state, 'w', 'u1|standard', 'v').remaining, 6);
    assert.equal(planUndoBuy({ entry: { ...entry, undoneAt: 5 }, items: new Map([['i1', 2]]) }).reason, 'undone');
});

function world() {
    const w = { time: 1000, ledger: {}, clients: [] };
    w.make = (clientId, userId) => {
        const env = {
            clientId, userId, isGM: () => true, now: () => w.time,
            emit: (m) => { for (const c of w.clients) if (c.env !== env && c.online) c.core.handle(m), c.core.acknowledge(m); },
            ledger: { read: () => w.ledger, write: async (l) => { w.ledger = l; } },
            wait: async (ms) => { w.time += ms; }, warn: () => {},
        };
        const core = createExecutor(env, { resendMs: 10, resends: 2 });
        const c = { env, core, online: true };
        w.clients.push(c);
        return c;
    };
    return w;
}

test('several GM clients: one order is booked once; one availability roll per item, however many players ask', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    const b = w.make('c2', 'gm2');
    a.core.start(); b.core.start();
    const o = fakeOrderEnv();
    const run = (c) => c.core.runOnce({ id: 'o1', kind: 'market-order' }, () => orderFlow(o.env));
    await Promise.all([run(a), run(b), run(a)]);
    assert.deepEqual([o.bank.balance, o.bank.stock], [900, 3], 'no double booking');
    // six players ask for the same check at once (each with its own operation id); the executor works one after the other
    let queue = Promise.resolve();
    let state = emptyAvailability();
    let rolls = 0;
    const ev = evaluate({ baseTier: 'scarce', profile: 'hive' });
    const ask = (id) => (queue = queue.then(() => {
        const plan = planCheck({ evaluation: ev, entry: lookup(state, 'w', 'k'), now: 1, visitId: 'v', routesOpen: true });
        if (plan.action === 'roll') {
            rolls++;
            state = record(state, 'w', 'k', rolledEntry({ roll: 99, chance: plan.chance, tier: ev.tier, visitId: 'v', now: 1, by: id }));
        }
        return plan.action;
    }));
    const results = await Promise.all(['p1', 'p2', 'p3', 'p4', 'p5', 'p6'].map(ask));
    assert.equal(rolls, 1);
    assert.deepEqual(results, ['roll', 'wait', 'wait', 'wait', 'wait', 'wait']);
});

test('the retry window is seven days of in-game time; it ends with the visit or the week', () => {
    assert.equal(WEEK, 7 * DAY);
    const attempt = { attemptedAt: 100, visitId: 'v1' };
    assert.equal(canRetry({ attempt, now: 100 + WEEK - 1, visitId: 'v1', routesOpen: true }).allowed, false);
    assert.equal(canRetry({ attempt, now: 100 + WEEK, visitId: 'v1', routesOpen: true }).allowed, true);
    assert.equal(canRetry({ attempt, now: 101, visitId: 'v2', routesOpen: true }).allowed, true);
});

test('the language files: all eleven stages in English and German, as the order gives them', () => {
    const de = JSON.parse(fs.readFileSync('src/lang/de.json', 'utf8')).DH2.Market.Tier;
    const en = JSON.parse(fs.readFileSync('src/lang/en.json', 'utf8')).DH2.Market.Tier;
    assert.deepEqual(Object.keys(de), STAGES);
    assert.deepEqual(Object.keys(en), STAGES);
    assert.deepEqual(Object.values(de), ['Allgegenwärtig', 'Reichlich', 'Weit verbreitet', 'Gebräuchlich', 'Durchschnittlich', 'Knapp', 'Selten', 'Sehr selten', 'Extrem selten', 'Nahezu einzigartig', 'Einzigartig']);
    assert.deepEqual(Object.values(en), ['Ubiquitous', 'Abundant', 'Plentiful', 'Common', 'Average', 'Scarce', 'Rare', 'Very Rare', 'Extremely Rare', 'Near Unique', 'Unique']);
});
