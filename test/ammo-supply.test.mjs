import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/module/rules/ammo-supply.mjs';

const stack = (o = {}) => ({ id: 's1', name: 'Standard Ammunition (Bolt Pistol)', system: { stack: true, stock: 24, capacity: 8, compat: { names: ['Bolt Pistol'] }, ...o } });
const weapon = { name: 'Bolt Pistol', type: 'Pistol', clipMax: 8, clipValue: 3 };

test('pack size: own pack, else the magazine size, else 10; a purchase adds whole packs', () => {
    assert.equal(A.packSize({ system: { pack: 30, capacity: 8 } }), 30);
    assert.equal(A.packSize({ system: { capacity: 8 } }), 8);
    assert.equal(A.packSize({ system: {} }), 10);
    assert.equal(A.roundsOfPurchase(stack(), 3), 24);
    assert.equal(A.roundsOfPurchase(stack(), 0), 8, 'at least one pack');
});

test('stack detection and merging by name (nested and old magazines never merge)', () => {
    const items = [{ id: 'm', name: 'Standard Ammunition (Bolt Pistol)', system: { rounds: -1 } }, { id: 'n', name: 'Standard Ammunition (Bolt Pistol)', nested: true, system: { stack: true } }, stack()];
    assert.equal(A.stackToMerge(items, 'Standard Ammunition (Bolt Pistol)').id, 's1');
    assert.equal(A.stackToMerge(items, 'Other'), null);
    assert.equal(A.isStack(items[0]), false);
});

test('a stack of loose rounds fits by compatibility, the magazine size of the source does not matter', () => {
    assert.equal(A.stackFits(weapon, stack()).ok, true);
    assert.equal(A.stackFits({ ...weapon, clipMax: 12 }, stack()).ok, true);
    assert.equal(A.stackFits({ ...weapon, name: 'Lasgun', type: 'Basic' }, stack()).ok, false);
    assert.equal(A.stackFits(weapon, { name: 'x', system: {} }).ok, true, 'no restriction stated');
});

test('refill takes only what fits and what the stock has; rounds are conserved', () => {
    let r = A.planRefill({ clipValue: 3, clipMax: 8, stock: 24 });
    assert.deepEqual([r.ok, r.take, r.clipAfter, r.stockAfter], [true, 5, 8, 19]);
    r = A.planRefill({ clipValue: 0, clipMax: 8, stock: 3 });
    assert.deepEqual([r.take, r.clipAfter, r.stockAfter], [3, 3, 0]);
    for (const [clip, stock] of [[0, 100], [7, 1], [2, 2], [5, 0]]) {
        const p = A.planRefill({ clipValue: clip, clipMax: 8, stock });
        assert.equal(p.clipAfter + p.stockAfter, Math.min(8, clip) + stock, 'rounds neither lost nor doubled');
    }
});

test('refill refuses a full clip, an empty stock and a weapon without magazine', () => {
    assert.match(A.planRefill({ clipValue: 8, clipMax: 8, stock: 5 }).error, /full/);
    assert.match(A.planRefill({ clipValue: 0, clipMax: 8, stock: 0 }).error, /empty/);
    assert.match(A.planRefill({ clipValue: 0, clipMax: 0, stock: 5 }).error, /magazines/);
});

test('returning the clip adds its rounds to the stock', () => {
    assert.deepEqual(A.planReturn({ clipValue: 5, stock: 10 }), { ok: true, back: 5, clipAfter: 0, stockAfter: 15 });
    assert.equal(A.planReturn({ clipValue: 0, stock: 10 }).ok, false);
});

test('supply view for the sheet', () => {
    assert.deepEqual(A.supplyView({ weapon, stack: stack() }), { name: 'Standard Ammunition (Bolt Pistol)', stock: 24, fits: true, reason: '' });
    assert.equal(A.supplyView({ weapon, stack: null }), null);
});
