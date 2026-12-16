import test from 'node:test';
import assert from 'node:assert/strict';
import { buyerChance, checkSale, dropRecord, emptySales, planSearch, pushAllowed, recordFor, searchResult, setRecord, stale } from '../src/module/rules/market/sale.mjs';
import { evaluate } from '../src/module/rules/market/availability.mjs';
import { WEEK } from '../src/module/rules/market/retry.mjs';

const ev = (baseTier, profile = 'agrarian', modifier = null, access = 'regular') => evaluate({ baseTier, craftsmanship: 'Common', profile, modifier, access });
const base = { id: 's1', actorId: 'a', itemId: 'i', key: 'k', name: 'N', qty: 1, listPrice: 1000, craftsmanship: 'Common', tier: 'rare' };

test('buyer chance: stage of the item, every push makes it two stages easier', () => {
    assert.equal(buyerChance({ evaluation: ev('rare'), profile: 'agrarian', pushes: 0 }), 15);
    assert.equal(buyerChance({ evaluation: ev('rare'), profile: 'agrarian', pushes: 1 }), 75); // two stages easier: average
    assert.equal(buyerChance({ evaluation: ev('rare'), profile: 'agrarian', pushes: 2 }), 95); // plentiful
    assert.equal(buyerChance({ evaluation: ev('rare'), profile: 'agrarian', pushes: 3 }), 100); // ubiquitous
    assert.equal(buyerChance({ evaluation: ev('unique'), profile: 'agrarian', pushes: 0 }), 0);
    assert.equal(buyerChance({ evaluation: ev('unique'), profile: 'agrarian', pushes: 1 }), 0); // extremely rare
    assert.equal(buyerChance({ evaluation: ev('unique'), profile: 'agrarian', pushes: 2 }), 15); // rare
    assert.equal(buyerChance({ evaluation: ev('unique'), profile: 'agrarian', pushes: 3 }), 75); // average
    assert.equal(buyerChance({ evaluation: { ok: true, always: true, tier: 'rare' }, profile: 'agrarian' }), 100);
    assert.equal(buyerChance({ evaluation: { ok: true, blocked: true }, profile: 'agrarian' }), null);
    assert.equal(buyerChance({ evaluation: null, profile: 'agrarian' }), null);
});

test('checks before a sale', () => {
    const item = { listPrice: 100, owned: 3, equipped: false };
    assert.equal(checkSale({ item, evaluation: ev('rare'), qty: 2 }).ok, true);
    assert.equal(checkSale({ item: { ...item, listPrice: 0 }, evaluation: ev('rare'), qty: 1 }).reason, 'price');
    assert.equal(checkSale({ item, evaluation: null, qty: 1 }).reason, 'tier');
    assert.equal(checkSale({ item: { ...item, equipped: true }, evaluation: ev('rare'), qty: 1 }).reason, 'equipped');
    assert.equal(checkSale({ item, evaluation: ev('rare'), qty: 4 }).reason, 'stock');
    assert.equal(checkSale({ item, evaluation: ev('rare'), qty: 0 }).reason, 'qty');
    assert.equal(checkSale({ item, evaluation: { ok: true, blocked: true }, qty: 1 }).reason, 'blocked');
    assert.equal(checkSale({ item, evaluation: ev('rare', 'agrarian', null, 'none'), qty: 1 }).reason, 'notTradable');
    assert.equal(checkSale({ item, evaluation: ev('rare', 'agrarian', null, 'gm'), qty: 1 }).reason, 'access');
});

const step = (pushes, roll, evaluation = ev('rare')) => searchResult({ base, evaluation, profile: 'agrarian', pushes, factorPercent: 100, roll, now: 10, visitId: 'v1', by: 'u' });

test('search: found gives the offer, failed gives none; pushes halve the offer', () => {
    const win = step(0, 15);
    assert.deepEqual([win.status, win.unit, win.regular], ['found', 500, 500]);
    const lose = step(0, 16);
    assert.deepEqual([lose.status, lose.unit], ['failed', null]);
    assert.ok(pushAllowed(lose));
    const p1 = step(1, 40);
    assert.deepEqual([p1.status, p1.unit, p1.regular, p1.buyerTier], ['found', 250, 500, 'average']);
    const p2 = step(2, 95);
    assert.deepEqual([p2.status, p2.unit, p2.chance], ['found', 125, 95]);
    assert.equal(pushAllowed({ ...lose, pushes: 2 }), true); // plentiful: one more push can still improve the buyer
    assert.equal(pushAllowed({ ...lose, pushes: 3 }), false); // the buyer is ubiquitous already
    assert.equal(pushAllowed(win), false); // only after a failure
    assert.equal(pushAllowed(null), false);
});

test('a failed search blocks a new one until a week or a new visit', () => {
    const failed = { status: 'failed', attemptedAt: 100, visitId: 'v1' };
    assert.equal(planSearch({ previous: null, now: 1, visitId: 'v1', routesOpen: true }).allowed, true);
    assert.equal(planSearch({ previous: { ...failed, status: 'found' }, now: 1, visitId: 'v1', routesOpen: true }).allowed, true);
    assert.equal(planSearch({ previous: failed, now: 200, visitId: 'v1', routesOpen: true }).allowed, false);
    assert.equal(planSearch({ previous: failed, now: 200, visitId: 'v2', routesOpen: true }).allowed, true);
    assert.equal(planSearch({ previous: failed, now: 100 + WEEK, visitId: 'v1', routesOpen: true }).allowed, true);
    assert.equal(planSearch({ previous: failed, now: 100 + WEEK, visitId: 'v1', routesOpen: false }).allowed, false);
});

test('records', () => {
    let s = setRecord(emptySales(), { ...base, attemptedAt: 1, visitId: 'v1' });
    s = setRecord(s, { ...base, id: 's2', attemptedAt: 5, visitId: 'v1' });
    assert.equal(recordFor(s, 'a', 'k').id, 's2');
    assert.equal(recordFor(s, 'b', 'k'), null);
    assert.equal(Object.keys(dropRecord(s, 's2').records).length, 1);
    assert.equal(stale({ visitId: 'v1' }, 'v2'), true);
});
