import test from 'node:test';
import assert from 'node:assert/strict';
import { sellOffer } from '../src/module/rules/market/pricing.mjs';

const base = { listPrice: 100, craftsmanship: 'Common', factorPercent: 100 };

test('intact sale price is unchanged', () => {
    assert.equal(sellOffer(base).unit, 50);
});
test('damaged = 30 %, destroyed = 5 % of the regular price, rounded up once', () => {
    assert.equal(sellOffer({ ...base, condition: 'damaged' }).unit, 15);
    assert.equal(sellOffer({ ...base, condition: 'destroyed' }).unit, 3);
});
test('condition factor comes after the location factor and counts once', () => {
    const o = sellOffer({ ...base, factorPercent: 50, condition: 'damaged' });
    assert.equal(o.unit, 8); // 50 * 0.5 = 25 -> 25 * 0.3 = 7.5 -> 8
    assert.equal(o.regular, 8);
});
test('unknown condition counts as intact; a tiny item stays sellable', () => {
    assert.equal(sellOffer({ ...base, condition: 'weird' }).unit, 50);
    assert.equal(sellOffer({ ...base, listPrice: 2, condition: 'destroyed' }).unit, 1);
});
