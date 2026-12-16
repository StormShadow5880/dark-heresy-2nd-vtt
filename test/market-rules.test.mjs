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

test('the six profiles: all 66 combinations of stage and profile (the binding matrix of Dark Maledictum)', () => {
    const expected = {
        ubiquitous: [100, 100, 100, 100, 100, 100],
        abundant: [90, 95, 100, 100, 100, 100],
        plentiful: [75, 85, 95, 100, 100, 100],
        common: [60, 75, 90, 95, 100, 100],
        average: [40, 55, 75, 85, 95, 100],
        scarce: [15, 30, 45, 60, 75, 90],
        rare: [0, 5, 15, 25, 35, 45],
        veryRare: [0, 0, 5, 10, 20, 30],
        extremelyRare: [0, 0, 0, 5, 10, 15],
        nearUnique: [0, 0, 0, 0, 1, 5],
        unique: [0, 0, 0, 0, 0, 0],
    };
    const profiles = ['primitive', 'feudal', 'agrarian', 'shrine', 'hive', 'forge'];
    assert.equal(Object.keys(MARKET_PROFILES).length, 6);
    assert.deepEqual(TIERS, Object.keys(expected));
    let n = 0;
    for (const [tier, row] of Object.entries(expected)) profiles.forEach((profile, i) => (assert.equal(chanceFor(profile, tier), row[i], `${profile} ${tier}`), n++));
    assert.equal(n, 66);
    assert.equal(chanceFor('none', 'ubiquitous'), null);
    assert.equal(chanceFor('nonsense', 'scarce'), null);
    assert.equal(chanceFor('hive', 'widespread'), 100); // an old tier key still reads as its stage
});

test('shifting a stage: single stages, limited to ubiquitous .. unique', () => {
    assert.equal(shiftTier('ubiquitous', -1), 'ubiquitous');
    assert.equal(shiftTier('ubiquitous', 1), 'abundant');
    assert.equal(shiftTier('scarce', -2), 'common');
    assert.equal(shiftTier('scarce', 2), 'veryRare');
    assert.equal(shiftTier('rare', 3), 'nearUnique');
    assert.equal(shiftTier('rare', 4), 'unique');
    assert.equal(shiftTier('unique', 1), 'unique');
    assert.equal(shiftTier('unique', -2), 'extremelyRare'); // a pure shift has no lock; the lock lives in evaluate()
    assert.equal(shiftTier('rare', -10), 'ubiquitous');
    assert.equal(shiftTier('nonsense', 1), null);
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
const krathosMods = [loc('tag', 'tools', 'steps', { steps: -2, unit: 'stage' }), loc('tag', 'industrialEquipment', 'steps', { steps: -2, unit: 'stage' }), loc('tag', 'respiratoryProtection', 'steps', { steps: -2, unit: 'stage' }), loc('tag', 'luxury', 'steps', { steps: 2, unit: 'stage' })];

function krathosChance(baseTier, tags) {
    const { modifier } = resolveModifier(krathosMods, { uuid: 'i', tags });
    return evaluate({ baseTier, profile: 'agrarian', modifier });
}

test('Krathos IV: the expected results of the order (modifiers in single stages)', () => {
    const r = (base, tags) => {
        const e = krathosChance(base, tags);
        return [e.tier, e.chance];
    };
    assert.deepEqual(r('ubiquitous', []), ['ubiquitous', 100]);
    assert.deepEqual(r('scarce', ['industrialEquipment']), ['common', 90]); // two stages easier
    assert.deepEqual(r('rare', ['industrialEquipment']), ['average', 75]);
    assert.deepEqual(r('scarce', []), ['scarce', 45]);
    assert.deepEqual(r('rare', ['luxury']), ['extremelyRare', 0]);
    assert.deepEqual(r('veryRare', ['luxury']), ['nearUnique', 0]);
});

test('modifiers: the most specific one wins, a tie with different settings is a conflict, nothing is applied twice', () => {
    const mods = [loc('location', null, 'steps', { steps: -2, unit: 'stage' }), loc('category', 'tools', 'steps', { steps: 2, unit: 'stage' }), loc('item', 'u1', 'always')];
    assert.equal(resolveModifier(mods, { uuid: 'u1', category: 'tools' }).modifier.mode, 'always');
    const second = resolveModifier(mods, { uuid: 'u2', category: 'tools' });
    assert.deepEqual([second.modifier.mode, second.modifier.steps, second.conflict], ['steps', 2, false]); // category beats the whole location
    const tie = resolveModifier([loc('tag', 'a', 'steps', { steps: -2, unit: 'stage' }), loc('tag', 'b', 'steps', { steps: 2, unit: 'stage' })], { uuid: 'u', tags: ['a', 'b'] });
    assert.equal(tie.conflict, true);
    assert.equal(tie.modifier.steps, 2); // the stricter one until the GM settles it
    assert.equal(resolveModifier(mods, { uuid: 'zz', category: 'other' }).modifier.steps, -2);
    // the templates of a world type count least (8), a GM modifier of the location beats them
    const spec = specialisationModifiers(SPECIALISATIONS.mining);
    assert.equal(spec.length, 4);
    const mixed = [...spec, loc('tag', 'luxury', 'steps', { steps: -3, unit: 'stage' })];
    assert.equal(resolveModifier(mixed, { uuid: 'u', tags: ['luxury'] }).modifier.steps, -3);
    // a mining world with the agrarian profile gets the mining templates only
    assert.ok(spec.every((m) => ['tools', 'respiratoryProtection', 'industrialEquipment', 'luxury'].includes(m.scope.key)));
    assert.equal(resolveModifier([loc('character', 'c1', 'unavailable')], { uuid: 'u' }, { id: 'c2' }).modifier, null);
    assert.equal(resolveModifier([loc('authorization', 'house', 'always')], { uuid: 'u' }, { authorizations: ['house'] }).modifier.mode, 'always');
});

test('availability: unique stays unique, flaws make it easier, limits and fixed values', () => {
    assert.equal(evaluate({ baseTier: 'unique', profile: 'forge', modifier: loc('tag', 't', 'steps', { steps: -4, unit: 'stage' }) }).tier, 'unique'); // locked
    assert.equal(evaluate({ baseTier: 'unique', profile: 'forge' }).chance, 0);
    assert.equal(evaluate({ baseTier: 'unique', craftsmanship: 'Poor', profile: 'forge' }).exotic, true);
    assert.equal(evaluate({ baseTier: 'scarce', craftsmanship: 'Poor', profile: 'agrarian' }).tier, 'average');
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'fixedChance', { chance: 80 }) }).chance, 80);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'fixedTier', { tier: 'ubiquitous', unit: 'stage' }) }).chance, 100);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'always') }).always, true);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: loc('item', 'i', 'unavailable') }).blocked, true);
    assert.equal(evaluate({ baseTier: null, profile: 'agrarian' }).ok, false);
    assert.equal(baseTierOf('Very Rare'), 'veryRare');
    assert.equal(baseTierOf('Near Unique'), 'nearUnique');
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
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'ubiquitous', profile: 'agrarian' }) }), 'always');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'unique', profile: 'agrarian' }) }), 'exotic');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'unique', profile: 'agrarian' }), released: true }), 'found');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'rare', profile: 'primitive' }) }), 'unavailable'); // 0 %
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'scarce', profile: 'agrarian', access: 'none' }) }), 'notTradable');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'scarce', profile: 'agrarian', access: 'gm' }) }), 'approval');
    assert.equal(marketStatus({ trade, evaluation: evaluate({ baseTier: 'scarce', profile: 'agrarian', access: 'gm', accessGranted: true }) }), 'unchecked'); // the roll still has to happen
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

test('selling: half of the list price rounded up, a push halves again and makes the buyer two stages easier (variant B)', () => {
    assert.equal(sellOffer({ listPrice: 500 }).unit, 250);
    assert.equal(sellOffer({ listPrice: 101 }).unit, 51);
    const first = sellOffer({ listPrice: 500, itemTier: 'scarce' });
    assert.equal(first.buyerTier, 'scarce');
    const pushed = sellOffer({ listPrice: 500, itemTier: 'scarce', pushes: 1 });
    assert.deepEqual([pushed.unit, pushed.buyerTier], [125, 'common']);
    assert.equal(sellOffer({ listPrice: 500, factorPercent: 80 }).unit, 200);
    assert.equal(sellOffer({ listPrice: 500, factorPercent: 125 }).regular, 313); // the sell factor applies to selling (the buy factor of a world is a separate field)
    assert.equal(sellOffer({ listPrice: 0 }).ok, false);
});

test('DH2 availability -> stage (all 11 stages, one to one); explicit and native stages come first', () => {
    const expected = { Ubiquitous: 'ubiquitous', Abundant: 'abundant', Plentiful: 'plentiful', Common: 'common', Average: 'average', Scarce: 'scarce', Rare: 'rare', 'Very Rare': 'veryRare', 'Extremely Rare': 'extremelyRare', 'Near Unique': 'nearUnique', Unique: 'unique' };
    for (const [text, tier] of Object.entries(expected)) assert.equal(baseTierOf(text), tier, text);
    assert.equal(baseTierOf('Scarce', 'rare'), 'rare'); // explicit Manufactorum stage
    assert.equal(baseTierOf('Scarce', null, 'unique'), 'unique'); // native stage
    assert.equal(baseTierOf('Scarce', 'rare', 'unique'), 'rare'); // explicit beats native
    assert.equal(baseTierOf('Scarce', 'exotic'), 'unique'); // an old tier key written on an item reads as its stage
    assert.equal(baseTierOf('Mythic'), null); // unknown: cannot be bought
    assert.equal(baseTierOf(undefined), null);
});

test('craftsmanship: price factor and availability index of the table (all 44 combinations of stage and quality)', () => {
    const shift = { Poor: -1, Common: 0, Good: 2, Best: 4 };
    const stages = ['ubiquitous', 'abundant', 'plentiful', 'common', 'average', 'scarce', 'rare', 'veryRare', 'extremelyRare', 'nearUnique', 'unique'];
    let n = 0;
    for (const [i, base] of stages.entries()) {
        for (const q of Object.keys(shift)) {
            const e = evaluate({ baseTier: base, craftsmanship: q, profile: 'hive' });
            const want = base === 'unique' ? 10 : Math.min(10, Math.max(0, i + shift[q]));
            assert.equal(e.index, want, `${base} ${q}`);
            assert.equal(e.tier, stages[want]);
            n++;
        }
    }
    assert.equal(n, 44);
    // the example: 500 Solar, scarce, hive world
    const rows = ['Poor', 'Common', 'Good', 'Best'].map((q) => {
        const e = evaluate({ baseTier: 'scarce', craftsmanship: q, profile: 'hive' });
        return [buyPrice({ listPrice: 500, craftsmanship: q }).unit, e.tier, e.chance];
    });
    assert.deepEqual(rows, [[250, 'average', 95], [500, 'scarce', 75], [1000, 'veryRare', 20], [2000, 'nearUnique', 1]]);
    assert.equal(buyPrice({ listPrice: 501, craftsmanship: 'Poor' }).unit, 251);
    assert.deepEqual(Object.keys(CRAFTSMANSHIP), ['poor', 'common', 'good', 'best']);
    assert.deepEqual(Object.values(CRAFTSMANSHIP).map((c) => c.shift), [-1, 0, 2, 4]);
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

test('pushing the price: two stages per halving, never below ubiquitous, only after a failed search and only while it changes something', () => {
    assert.equal(buyerTierAfterPushes('unique', 1), 'extremelyRare');
    assert.equal(buyerTierAfterPushes('rare', 1), 'average');
    assert.equal(buyerTierAfterPushes('rare', 2), 'plentiful');
    assert.equal(buyerTierAfterPushes('rare', 3), 'ubiquitous');
    assert.equal(buyerTierAfterPushes('scarce', 1), 'common');
    assert.equal(buyerTierAfterPushes('abundant', 1), 'ubiquitous'); // Math.max(0, 1 - 2)
    assert.equal(buyerTierAfterPushes('ubiquitous', 3), 'ubiquitous');
    assert.equal(canPush({ buyerSearchFailed: true, buyerTier: 'scarce' }), true);
    assert.equal(canPush({ buyerSearchFailed: false, buyerTier: 'scarce' }), false);
    assert.equal(canPush({ buyerSearchFailed: true, buyerTier: 'ubiquitous' }), false);
});

test('trade tags: two overlapping tags never give a double bonus', () => {
    const both = resolveModifier([loc('tag', 'tools', 'steps', { steps: -2, unit: 'stage' }), loc('tag', 'simpleTools', 'steps', { steps: -2, unit: 'stage' })], { uuid: 'u', tags: ['tools', 'simpleTools'] });
    assert.equal(both.conflict, false);
    assert.equal(evaluate({ baseTier: 'rare', profile: 'agrarian', modifier: both.modifier }).tier, 'average'); // two stages, not four
    assert.ok(TRADE_TAGS.includes('industrialEquipment') && TRADE_TAGS.includes('massProducedGoods') && TRADE_TAGS.includes('drugs') && TRADE_TAGS.length === 27);
});

test('stock quantities: the tables of the GM (agrarian world, roll 7)', () => {
    const q = (tier, extra = {}) => stockQuantity({ profile: 'agrarian', tier, roll: 7, ...extra });
    assert.equal(q('ubiquitous').unlimited, true);
    assert.equal(q('abundant').unlimited, true);
    assert.equal(q('plentiful').quantity, 28);
    assert.equal(q('common').quantity, 21);
    assert.equal(q('average').quantity, 14);
    assert.equal(q('scarce').quantity, 7);
    assert.equal(q('rare').quantity, 4);
    assert.equal(q('veryRare').quantity, 4);
    assert.equal(q('extremelyRare').reason, 'unavailable'); // 0 % on an agrarian world: closed
    assert.equal(stockQuantity({ profile: 'shrine', tier: 'extremelyRare', roll: 7 }).quantity, 1); // exactly one, whatever the base
    assert.equal(q('nearUnique').reason, 'unavailable')
    assert.equal(q('unique').reason, 'release');
    assert.equal(stockQuantity({ profile: 'agrarian', tier: 'scarce' }).reason, 'needs-roll');
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'plentiful' }).quantity, 4);
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'scarce' }).quantity, 1);
    assert.equal(stockQuantity({ profile: 'primitive', tier: 'rare' }).ok, false); // 0 %
    assert.equal(stockQuantity({ profile: 'feudal', tier: 'rare' }).quantity, 1);
    assert.equal(stockQuantity({ profile: 'hive', tier: 'scarce' }).reason, 'needs-gm');
    assert.equal(stockQuantity({ profile: 'hive', tier: 'common', gmQuantity: 5 }).quantity, 15);
    assert.equal(stockQuantity({ profile: 'forge', tier: 'rare', gmQuantity: 5 }).quantity, 3);
    assert.equal(stockQuantity({ profile: 'forge', tier: 'veryRare', gmQuantity: 5 }).quantity, 3);
    assert.equal(stockQuantity({ profile: 'forge', tier: 'nearUnique', gmQuantity: 5 }).quantity, 1); // 5 % on a forge world
    assert.equal(stockNeeds('agrarian', 'scarce'), 'd10');
    assert.equal(stockNeeds('agrarian', 'abundant'), 'none');
    assert.equal(stockNeeds('agrarian', 'extremelyRare'), 'none');
    assert.equal(stockNeeds('feudal', 'scarce'), 'none');
    assert.equal(stockNeeds('hive', 'scarce'), 'gm');
    assert.equal(stockNeeds('shrine', 'unique'), 'release');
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
