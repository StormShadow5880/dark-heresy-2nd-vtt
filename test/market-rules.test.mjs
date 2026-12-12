import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKET_PROFILES, TIERS, chanceFor, shiftTier } from '../src/module/rules/market/profiles.mjs';
import { LOCATION_KINDS, SPECIALISATIONS, WORLD_TYPES, TRADE_TAGS, worldType } from '../src/module/rules/market/worlds.mjs';
import { marketAreaOf, resolveProfile, tradeStatus } from '../src/module/rules/market/location.mjs';
import { resolveModifier, specialisationModifiers } from '../src/module/rules/market/modifiers.mjs';
import { CRAFTSMANSHIP, baseTierOf, canBuyStatus, variantKey, evaluate, marketStatus, needsRoll, rollSucceeds } from '../src/module/rules/market/availability.mjs';
import { STOCK_MODES, stockNeeds, stockQuantity, takeFromStock, returnToStock } from '../src/module/rules/market/stock.mjs';
import { DEALER_LEVELS, haggleDiscount, lostOutcome } from '../src/module/rules/market/haggle.mjs';
import { WEEK, canRetry, remainingParts, resolveVisit } from '../src/module/rules/market/retry.mjs';
import { buyPrice, buyerTierAfterPushes, canPush, sellOffer } from '../src/module/rules/market/pricing.mjs';

const DAY = 86400;

test('the six official profiles: all 24 combinations of profile and tier (core book p. 119)', () => {
    const expected = {
        primitive: [100, 15, 0, 0],
        feudal: [100, 30, 5, 0],
        agrarian: [100, 45, 15, 0],
        shrine: [100, 60, 25, 0],
        hive: [100, 75, 35, 0],
        forge: [100, 90, 45, 0],
    };
    assert.equal(Object.keys(MARKET_PROFILES).length, 6);
    for (const [profile, row] of Object.entries(expected)) TIERS.forEach((tier, i) => assert.equal(chanceFor(profile, tier), row[i], `${profile} ${tier}`));
    assert.equal(chanceFor('none', 'widespread'), null);
    assert.equal(chanceFor('nonsense', 'scarce'), null);
});

test('shifting a tier: the table of the order, exotic stays exotic', () => {
    assert.equal(shiftTier('widespread', -1), 'widespread');
    assert.equal(shiftTier('widespread', 1), 'scarce');
    assert.equal(shiftTier('scarce', -1), 'widespread');
    assert.equal(shiftTier('scarce', 1), 'rare');
    assert.equal(shiftTier('rare', -1), 'scarce');
    assert.equal(shiftTier('rare', 1), 'exotic');
    assert.equal(shiftTier('exotic', -1), 'exotic');
    assert.equal(shiftTier('exotic', 1), 'exotic');
    assert.equal(shiftTier('rare', -2), 'widespread');
    assert.equal(shiftTier('scarce', 2), 'exotic');
});

test('world types: every profile exists, the original tables stay as given', () => {
    const profiles = new Set([...Object.keys(MARKET_PROFILES), 'none', null]);
    for (const t of WORLD_TYPES) assert.ok(profiles.has(t.profile), t.key);
    assert.equal(new Set(WORLD_TYPES.map((t) => t.key)).size, WORLD_TYPES.length);
    assert.equal(worldType('mining').profile, 'agrarian');
    assert.equal(worldType('dead').profile, 'none');
    assert.equal(worldType('crypt').profile, 'none');
    assert.equal(worldType('custom').profile, null);
    assert.ok(['primitive', 'feudal', 'agrarian', 'shrine', 'hive', 'forge'].every((k) => worldType(k).origin === 'RAW'));
    assert.ok(WORLD_TYPES.filter((t) => t.origin === 'RAW').length === 6);
    assert.equal(LOCATION_KINDS.find((k) => k.key === 'spaceHulk').profile, 'none');
    assert.equal(LOCATION_KINDS.find((k) => k.key === 'station').needsReference, true);
    for (const spec of Object.values(SPECIALISATIONS)) for (const tag of [...spec.easier, ...spec.harder]) assert.ok(TRADE_TAGS.includes(tag), tag);
});

const krathos = { id: 'k', worldId: 'w-k', kind: 'planet', worldType: 'mining', marketProfile: 'agrarian', tradeEnabled: true, buyEnabled: true, sellEnabled: true };

test('trade status of locations: nothing is assumed', () => {
    assert.equal(tradeStatus(null).reason, 'no-location');
    assert.equal(tradeStatus(null).ok, false);
    assert.equal(tradeStatus({ ...krathos, tradeEnabled: false }).reason, 'trade-disabled');
    assert.equal(tradeStatus({ id: 'x', worldType: 'custom', tradeEnabled: true }).reason, 'custom-without-profile');
    assert.equal(tradeStatus({ id: 'x', worldType: 'dead', tradeEnabled: true }).reason, 'no-trade');
    assert.equal(tradeStatus({ id: 'x', tradeEnabled: true }).reason, 'no-world-type');
    assert.equal(tradeStatus(krathos).ok, true);
    // the manual profile wins over the world type; the world type only suggests
    assert.equal(resolveProfile({ ...krathos, marketProfile: undefined }).profile, 'agrarian'); // mining suggests agrarian
    assert.equal(resolveProfile({ ...krathos, marketProfile: 'forge' }).profile, 'forge');
    assert.equal(tradeStatus({ ...krathos, sellEnabled: false }).sell, false);
});

test('ships and stations take the profile of the reference world; a missing or deleted reference closes the trade', () => {
    const byId = (id) => (id === 'k' ? krathos : null);
    const station = { id: 's', kind: 'station', referenceId: 'k', tradeEnabled: true };
    assert.equal(resolveProfile(station, byId).profile, 'agrarian');
    assert.equal(resolveProfile({ ...station, referenceId: null }, byId).reason, 'no-reference');
    assert.equal(resolveProfile({ ...station, referenceId: 'gone' }, byId).reason, 'invalid-reference');
    assert.equal(tradeStatus({ id: 'h', kind: 'spaceHulk', tradeEnabled: true }).ok, false);
    assert.equal(resolveProfile({ id: 'w', kind: 'warship' }).profile, 'shrine');
    assert.equal(resolveProfile({ id: 'o', kind: 'otherVessel' }).reason, 'custom-without-profile');
    assert.equal(marketAreaOf({ worldId: 'w-k' }), 'w-k');
    assert.equal(marketAreaOf({ worldId: 'w-k', marketAreaId: 'area' }), 'area');
});

const loc = (level, key, mode, extra = {}) => ({ id: `${level}:${key}:${mode}`, scope: { level, key }, mode, ...extra });
const krathosMods = [loc('tag', 'tools', 'steps', { steps: -1 }), loc('tag', 'industrialEquipment', 'steps', { steps: -1 }), loc('tag', 'respiratoryProtection', 'steps', { steps: -1 }), loc('tag', 'luxury', 'steps', { steps: 1 })];

function krathosChance(baseTier, tags) {
    const { modifier } = resolveModifier(krathosMods, { uuid: 'i', tags });
    return evaluate({ baseTier, profile: 'agrarian', modifier });
}

test('Krathos IV: the expected results of the order', () => {
    assert.deepEqual([krathosChance('widespread', []).tier, krathosChance('widespread', []).chance], ['widespread', 100]);
    const knappTool = krathosChance('scarce', ['industrialEquipment']);
    assert.deepEqual([knappTool.tier, knappTool.chance], ['widespread', 100]);
    const rareTool = krathosChance('rare', ['industrialEquipment']);
    assert.deepEqual([rareTool.tier, rareTool.chance], ['scarce', 45]);
    const auspex = krathosChance('scarce', []);
    assert.deepEqual([auspex.tier, auspex.chance], ['scarce', 45]);
    const luxury = krathosChance('rare', ['luxury']);
    assert.deepEqual([luxury.tier, luxury.chance, luxury.exotic], ['exotic', 0, true]);
});

test('modifiers: the most specific one wins, a tie with different settings is a conflict, nothing is applied twice', () => {
    const mods = [loc('location', null, 'steps', { steps: -1 }), loc('category', 'tools', 'steps', { steps: 1 }), loc('item', 'u1', 'always')];
    assert.equal(resolveModifier(mods, { uuid: 'u1', category: 'tools' }).modifier.mode, 'always');
    const second = resolveModifier(mods, { uuid: 'u2', category: 'tools' });
    assert.deepEqual([second.modifier.mode, second.modifier.steps, second.conflict], ['steps', 1, false]); // category beats the whole location
    const tie = resolveModifier([loc('tag', 'a', 'steps', { steps: -1 }), loc('tag', 'b', 'steps', { steps: 1 })], { uuid: 'u', tags: ['a', 'b'] });
    assert.equal(tie.conflict, true);
    assert.equal(tie.modifier.steps, 1); // the stricter one until the GM settles it
    assert.equal(resolveModifier(mods, { uuid: 'zz', category: 'other' }).modifier.steps, -1);
    // the templates of a world type count least (8), a GM modifier of the location beats them
    const spec = specialisationModifiers(SPECIALISATIONS.mining);
    assert.equal(spec.length, 4);
    const mixed = [...spec, loc('tag', 'luxury', 'steps', { steps: -1 })];
    assert.equal(resolveModifier(mixed, { uuid: 'u', tags: ['luxury'] }).modifier.steps, -1);
    // a mining world with the agrarian profile gets the mining templates only
    assert.ok(spec.every((m) => ['tools', 'respiratoryProtection', 'industrialEquipment', 'luxury'].includes(m.scope.key)));
    assert.equal(resolveModifier([loc('character', 'c1', 'unavailable')], { uuid: 'u' }, { id: 'c2' }).modifier, null);
    assert.equal(resolveModifier([loc('authorization', 'house', 'always')], { uuid: 'u' }, { authorizations: ['house'] }).modifier.mode, 'always');
});

test('availability: exotic stays exotic, flaws make it easier, limits and fixed values', () => {
    assert.equal(evaluate({ baseTier: 'exotic', profile: 'forge', modifier: loc('tag', 't', 'steps', { steps: -1 }) }).tier, 'exotic');
    assert.equal(evaluate({ baseTier: 'exotic', profile: 'forge' }).chance, 0);
    assert.equal(evaluate({ baseTier: 'scarce', craftsmanship: 'Poor', profile: 'agrarian' }).tier, 'widespread');
    assert.equal(evaluate({ baseTier: 'exotic', craftsmanship: 'Poor', profile: 'agrarian' }).tier, 'exotic');
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'fixedChance', { chance: 80 }) }).chance, 80);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'fixedTier', { tier: 'widespread' }) }).chance, 100);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'always') }).always, true);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'unavailable') }).blocked, true);
    assert.equal(evaluate({ baseTier: null, profile: 'agrarian' }).ok, false);
    assert.equal(baseTierOf('Very Rare'), 'rare');
    assert.equal(baseTierOf('Near Unique'), 'exotic');
    assert.equal(baseTierOf(''), null);
    assert.equal(baseTierOf('whatever', 'scarce'), 'scarce');
});

test('the roll: 45 % succeeds up to 45, 0 % and 100 % need no roll', () => {
    assert.equal(rollSucceeds(45, 45), true);
    assert.equal(rollSucceeds(46, 45), false);
    assert.equal(rollSucceeds(1, 1), true);
    assert.deepEqual([0, 1, 45, 99, 100].map(needsRoll), [false, true, true, true, false]);
});

test('market status table', () => {
    const trade = tradeStatus(krathos);
    const ev = (extra) => evaluate({ baseTier: 'scarce', profile: 'agrarian', ...extra });
    assert.equal(marketStatus({ trade: tradeStatus(null), evaluation: ev() }), 'noLocation');
    assert.equal(marketStatus({ trade: tradeStatus({ ...krathos, tradeEnabled: false }), evaluation: ev() }), 'tradeDisabled');
    assert.equal(marketStatus({ trade, evaluation: null }), 'missingData');
    assert.equal(marketStatus({ trade, evaluation: ev() }), 'unchecked');
    assert.equal(marketStatus({ trade, evaluation: ev(), entry: { success: true } }), 'found');
    assert.equal(marketStatus({ trade, evaluation: ev(), entry: { success: false }, retry: { allowed: false } }), 'outOfStock');
    assert.equal(marketStatus({ trade, evaluation: ev(), entry: { success: false }, retry: { allowed: true } }), 'retryPossible');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'widespread', profile: 'agrarian' }) }), 'always');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'exotic', profile: 'agrarian' }) }), 'exotic');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'exotic', profile: 'agrarian' }), released: true }), 'found');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'rare', profile: 'primitive' }) }), 'unavailable'); // 0 %
    assert.equal(marketStatus({ trade, evaluation: ev({ modifier: loc('item', 'i', 'authorization') }) }), 'authorization');
    assert.equal(marketStatus({ trade, evaluation: ev({ modifier: loc('item', 'i', 'authorization') }), authorised: true }), 'unchecked');
    assert.ok(canBuyStatus('found') && canBuyStatus('always'));
    assert.ok(!['unchecked', 'outOfStock', 'exotic', 'unavailable'].some(canBuyStatus));
});

test('retry: one week of in-game time, open routes, new visit, a clock set back is no second chance', () => {
    const attempt = { attemptedAt: 1000, visitId: 'v1' };
    const base = { attempt, visitId: 'v1', routesOpen: true };
    assert.equal(canRetry({ ...base, now: 1000 + 6 * DAY }).allowed, false);
    assert.equal(canRetry({ ...base, now: 1000 + 6 * DAY + 23 * 3600 + 59 * 60 }).allowed, false);
    assert.equal(canRetry({ ...base, now: 1000 + WEEK }).allowed, true);
    assert.equal(canRetry({ ...base, now: 1000 + WEEK, routesOpen: false }).reason, 'routes-closed');
    assert.equal(canRetry({ ...base, now: 1000 + 9 * DAY, routesOpen: true }).allowed, true); // routes opened after the week
    assert.equal(canRetry({ ...base, now: 1000 + WEEK - 1 }).remaining, 1);
    assert.equal(canRetry({ ...base, now: 500 }).allowed, false); // the clock was set back
    assert.equal(canRetry({ ...base, now: 500 }).remaining, WEEK + 500);
    assert.equal(canRetry({ ...base, visitId: 'v2', now: 1001 }).allowed, true); // new planet
    assert.deepEqual(remainingParts(4 * DAY + 6 * 3600 + 15 * 60), { days: 4, hours: 6, minutes: 15 });
    assert.deepEqual(remainingParts(1), { days: 0, hours: 0, minutes: 1 });
});

test('visits: only another world (or an explicit trip) starts a new market visit', () => {
    const same = { lastWorldId: 'a', lastVisitId: 'v1', newId: 'v2' };
    assert.equal(resolveVisit({ ...same, nextWorldId: 'a' }).isNew, false); // another city, a rename, an edit
    assert.equal(resolveVisit({ ...same, nextWorldId: null }).isNew, false); // -none-
    assert.equal(resolveVisit({ lastWorldId: 'a', lastVisitId: 'v1', nextWorldId: 'a', newId: 'v3' }).visitId, 'v1'); // and back from -none-
    assert.deepEqual(resolveVisit({ ...same, nextWorldId: 'b' }), { visitId: 'v2', worldId: 'b', isNew: true });
    assert.equal(resolveVisit({ ...same, nextWorldId: 'a', explicitTravel: true }).isNew, true);
    assert.equal(resolveVisit({ lastWorldId: null, lastVisitId: null, nextWorldId: 'a', newId: 'v1' }).isNew, true); // the first one
});

test('buying: list price, factor rounded up per piece, quantity; bad data is refused', () => {
    assert.deepEqual(buyPrice({ listPrice: 100, factorPercent: 125, qty: 3 }), { ok: true, unit: 125, total: 375 });
    assert.equal(buyPrice({ listPrice: 101, factorPercent: 110 }).unit, 112); // 111.1 rounded up
    assert.equal(buyPrice({ listPrice: 1000, qty: 1 }).total, 1000);
    assert.equal(buyPrice({ listPrice: 101, craftsmanship: 'Poor' }).unit, 51); // flaw: half, rounded up
    assert.equal(buyPrice({ listPrice: 0 }).reason, 'price');
    assert.equal(buyPrice({ listPrice: -5 }).reason, 'price');
    assert.equal(buyPrice({ listPrice: 10.5 }).reason, 'price');
    assert.equal(buyPrice({ listPrice: NaN }).reason, 'price');
    assert.equal(buyPrice({ listPrice: 10, qty: 0 }).reason, 'qty');
    assert.equal(buyPrice({ listPrice: 10, qty: -1 }).reason, 'qty');
    assert.equal(buyPrice({ listPrice: 10, qty: 1.5 }).reason, 'qty');
    assert.equal(buyPrice({ listPrice: 10, factorPercent: 0 }).reason, 'factor');
    assert.equal(buyPrice({ listPrice: 0, free: true }).total, 0);
});

test('selling: half of the list price rounded up, a push halves again and makes the buyer easier', () => {
    assert.equal(sellOffer({ listPrice: 500 }).unit, 250);
    assert.equal(sellOffer({ listPrice: 101 }).unit, 51);
    const first = sellOffer({ listPrice: 500, itemTier: 'scarce' });
    assert.equal(first.buyerTier, 'scarce');
    const pushed = sellOffer({ listPrice: 500, itemTier: 'scarce', pushes: 1 });
    assert.deepEqual([pushed.unit, pushed.buyerTier], [125, 'widespread']);
    assert.equal(sellOffer({ listPrice: 500, factorPercent: 80 }).unit, 200);
    assert.equal(sellOffer({ listPrice: 500, factorPercent: 125 }).regular, 313); // the sell factor applies to selling (the buy factor of a world is a separate field)
    assert.equal(sellOffer({ listPrice: 0 }).ok, false);
});

test('DH2 availability -> tier (house rule, all 11 stages); explicit and native tiers come first', () => {
    const expected = { Ubiquitous: 'widespread', Abundant: 'widespread', Plentiful: 'widespread', Common: 'widespread', Average: 'widespread', Scarce: 'scarce', Rare: 'rare', 'Very Rare': 'rare', 'Extremely Rare': 'exotic', 'Near Unique': 'exotic', Unique: 'exotic' };
    for (const [text, tier] of Object.entries(expected)) assert.equal(baseTierOf(text), tier, text);
    assert.equal(baseTierOf('Scarce', 'rare'), 'rare'); // explicit Manufactorum tier
    assert.equal(baseTierOf('Scarce', null, 'exotic'), 'exotic'); // native IM tier
    assert.equal(baseTierOf('Scarce', 'rare', 'exotic'), 'rare'); // explicit beats native
    assert.equal(baseTierOf('Mythic'), null); // unknown: cannot be bought
    assert.equal(baseTierOf(undefined), null);
});

test('craftsmanship: the full availability matrix of the table', () => {
    const matrix = {
        widespread: ['widespread', 'widespread', 'scarce', 'rare'],
        scarce: ['widespread', 'scarce', 'rare', 'exotic'],
        rare: ['scarce', 'rare', 'exotic', 'exotic'],
        exotic: ['exotic', 'exotic', 'exotic', 'exotic'],
    };
    for (const [base, row] of Object.entries(matrix)) ['Poor', 'Common', 'Good', 'Best'].forEach((q, i) => assert.equal(evaluate({ baseTier: base, craftsmanship: q, profile: 'hive' }).tier, row[i], `${base} ${q}`));
    // the example: 500 Solar, scarce, hive world
    const rows = ['Poor', 'Common', 'Good', 'Best'].map((q) => {
        const e = evaluate({ baseTier: 'scarce', craftsmanship: q, profile: 'hive' });
        return [buyPrice({ listPrice: 500, craftsmanship: q }).unit, e.tier, e.chance];
    });
    assert.deepEqual(rows, [[250, 'widespread', 100], [500, 'scarce', 75], [1000, 'rare', 35], [2000, 'exotic', 0]]);
    assert.equal(buyPrice({ listPrice: 501, craftsmanship: 'Poor' }).unit, 251);
    assert.deepEqual(Object.keys(CRAFTSMANSHIP), ['poor', 'common', 'good', 'best']);
});

test('variants: a real quality difference is its own variant, cosmetics are not', () => {
    assert.equal(variantKey('Common'), 'standard');
    assert.equal(variantKey(undefined), 'standard');
    assert.equal(variantKey('Good'), 'good');
    assert.equal(variantKey('Best'), 'best');
    assert.equal(variantKey('Poor'), 'poor');
});

test('selling: the worked example of the table (list 501, sell factor 80 %)', () => {
    const table = { Poor: [251, 126, 63, 51], Common: [501, 251, 126, 101], Good: [1002, 501, 251, 201], Best: [2004, 1002, 501, 401] };
    for (const [q, [adjusted, regular, pushed, final]] of Object.entries(table)) {
        const { listAfterCraft } = { listAfterCraft: (p) => buyPrice({ listPrice: p, craftsmanship: q }).unit };
        assert.equal(listAfterCraft(501), adjusted, `${q} adjusted`);
        assert.equal(sellOffer({ listPrice: 501, craftsmanship: q }).unit, regular, `${q} regular`);
        assert.equal(sellOffer({ listPrice: 501, craftsmanship: q, pushes: 1 }).unit, pushed, `${q} pushed`);
        assert.equal(sellOffer({ listPrice: 501, craftsmanship: q, pushes: 1, factorPercent: 80 }).unit, final, `${q} factor`);
    }
    assert.equal(sellOffer({ listPrice: 501, craftsmanship: 'Poor' }).unit, 126);
    assert.equal(sellOffer({ listPrice: 500, craftsmanship: 'Good' }).regular, 500);
});

test('pushing the price: the buyer ladder goes through exotic, a push is only offered after a failed search', () => {
    assert.equal(buyerTierAfterPushes('exotic', 1), 'rare');
    assert.equal(buyerTierAfterPushes('exotic', 2), 'scarce');
    assert.equal(buyerTierAfterPushes('rare', 1), 'scarce');
    assert.equal(buyerTierAfterPushes('rare', 2), 'widespread');
    assert.equal(buyerTierAfterPushes('scarce', 1), 'widespread');
    assert.equal(buyerTierAfterPushes('widespread', 3), 'widespread');
    assert.equal(canPush({ buyerSearchFailed: true, buyerTier: 'scarce' }), true);
    assert.equal(canPush({ buyerSearchFailed: false, buyerTier: 'scarce' }), false);
    assert.equal(canPush({ buyerSearchFailed: true, buyerTier: 'widespread' }), false);
});

test('trade tags: two overlapping tags never give a double bonus', () => {
    const both = resolveModifier([loc('tag', 'tools', 'steps', { steps: -1 }), loc('tag', 'simpleTools', 'steps', { steps: -1 })], { uuid: 'u', tags: ['tools', 'simpleTools'] });
    assert.equal(both.conflict, false);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: both.modifier }).tier, 'scarce'); // one step, not two
    assert.ok(TRADE_TAGS.includes('industrialEquipment') && TRADE_TAGS.includes('massProducedGoods') && TRADE_TAGS.length === 26);
});

test('stock quantities (p. 120): agrarian world, roll 7', () => {
    const q = (tier, extra = {}) => stockQuantity({ profile: 'agrarian', tier, roll: 7, ...extra });
    assert.equal(q('widespread').quantity, 14);
    assert.equal(q('scarce').quantity, 7);
    assert.equal(q('rare').quantity, 4);
    assert.equal(q('exotic').reason, 'release');
    assert.equal(stockQuantity({ profile: 'agrarian', tier: 'scarce' }).reason, 'needs-roll');
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'widespread' }).quantity, 2);
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'scarce' }).quantity, 1);
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'rare' }).ok, false);
    assert.equal(stockQuantity({ profile: 'feudal', tier: 'rare' }).quantity, 1);
    assert.equal(stockQuantity({ profile: 'hive', tier: 'scarce' }).reason, 'needs-gm');
    assert.equal(stockQuantity({ profile: 'hive', tier: 'widespread', gmQuantity: 5 }).quantity, 10);
    assert.equal(stockQuantity({ profile: 'forge', tier: 'rare', gmQuantity: 5 }).quantity, 3);
    assert.equal(stockNeeds('agrarian', 'scarce'), 'd10');
    assert.equal(stockNeeds('feudal', 'scarce'), 'none');
    assert.equal(stockNeeds('hive', 'scarce'), 'gm');
    assert.equal(stockNeeds('shrine', 'exotic'), 'release');
    assert.deepEqual(STOCK_MODES, ['simple', 'rules', 'custom']);
});

test('stock: taking, never below zero, empty stays empty, give back, unlimited in the simple mode', () => {
    assert.deepEqual(takeFromStock(7, 3), { ok: true, stock: 4 });
    assert.equal(takeFromStock(2, 3).reason, 'stock');
    assert.deepEqual(takeFromStock(0, 1), { ok: false, reason: 'stock', stock: 0 });
    assert.equal(takeFromStock(5, 0).reason, 'qty');
    assert.deepEqual(takeFromStock(null, 99), { ok: true, stock: null });
    assert.equal(returnToStock(4, 3), 7);
    assert.equal(returnToStock(null, 3), null);
});

test('haggling: 5 % per degree, at most 20 %; the lost test is never random on its own', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 7].map(haggleDiscount), [0, 5, 10, 15, 20, 20, 20]);
    assert.equal(haggleDiscount(-2), 0);
    assert.equal(buyPrice({ listPrice: 1000, discountPercent: haggleDiscount(3) }).unit, 850);
    assert.equal(buyPrice({ listPrice: 1000, discountPercent: haggleDiscount(7) }).unit, 800);
    assert.deepEqual(lostOutcome({}), { surchargePercent: 0, refused: false });
    assert.deepEqual(lostOutcome({ mode: 'surcharge', surcharge: 25 }), { surchargePercent: 10, refused: false });
    assert.equal(lostOutcome({ mode: 'refuse' }).refused, true);
    assert.equal(buyPrice({ listPrice: 100, surchargePercent: 10 }).unit, 110);
    assert.deepEqual(Object.values(DEALER_LEVELS), [25, 35, 45, 55, 65]);
    assert.equal(sellOffer({ listPrice: 500, haggleBonusPercent: 10 }).unit, 275);
});
