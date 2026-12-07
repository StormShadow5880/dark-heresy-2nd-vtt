import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildPriceIndex, priceUpdates } from '../src/module/rules/item-prices.mjs';

const index = buildPriceIndex([
    { name: 'Lasgun', type: 'weapon', price: 120 },
    { name: 'Knife', type: 'weapon', price: 50 },
    { name: 'Knife', type: 'weapon', price: 50 },
    { name: 'Odd', type: 'weapon', price: 10 },
    { name: 'Odd', type: 'weapon', price: 20 },
    { name: 'Improvised', type: 'weapon', price: 0 },
    { name: 'Flak Vest', type: 'armour', price: 300 },
]);

test('an item without a price gets the price of its compendium item (type and name, case does not matter)', () => {
    const rows = [{ id: 'a', name: 'lasgun', type: 'weapon', price: 0 }, { id: 'b', name: 'Flak Vest', type: 'armour', price: undefined }, { id: 'c', name: 'Knife', type: 'weapon' }];
    assert.deepEqual(priceUpdates(rows, index), [{ id: 'a', price: 120 }, { id: 'b', price: 300 }, { id: 'c', price: 50 }]);
});

test('a price that was set is never overwritten', () => {
    assert.deepEqual(priceUpdates([{ id: 'a', name: 'Lasgun', type: 'weapon', price: 77 }], index), []);
});

test('unknown names, other types, unpriced and ambiguous compendium names get nothing', () => {
    const rows = [
        { id: 'a', name: 'My Lasgun', type: 'weapon', price: 0 },
        { id: 'b', name: 'Lasgun', type: 'armour', price: 0 },
        { id: 'c', name: 'Improvised', type: 'weapon', price: 0 },
        { id: 'd', name: 'Odd', type: 'weapon', price: 0 },
    ];
    assert.deepEqual(priceUpdates(rows, index), []);
});

test('running it again changes nothing', () => {
    const rows = [{ id: 'a', name: 'Lasgun', type: 'weapon', price: 0 }];
    const first = priceUpdates(rows, index);
    const after = rows.map((r) => ({ ...r, price: first.find((u) => u.id === r.id)?.price ?? r.price }));
    assert.deepEqual(priceUpdates(after, index), []);
});
