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

import { evaluateRepair } from '../src/module/rules/loot/condition.mjs';
import { degreesOfFailure } from '../src/module/rules/degrees.mjs';

const dmg = (craftsmanship = 'Common') => ({ system: { craftsmanship }, flags: { 'dark-heresy-2nd': { condition: { version: 1, state: 'damaged' } } } });
const ev = (item, total, target) => evaluateRepair({ item, total, target, degreesOfFailure });

test('repair: success makes the item intact', () => {
    assert.equal(ev(dmg(), 40, 50).outcome, 'intact');
});
test('repair: failure by 1-3 degrees stays damaged, 4 or more destroys', () => {
    assert.equal(ev(dmg(), 62, 50).outcome, 'damaged');
    assert.equal(ev(dmg(), 80, 50).outcome, 'damaged'); // 3 degrees
    assert.equal(ev(dmg(), 91, 50).outcome, 'destroyed'); // 4 degrees
});
test('repair: destroyed and intact items are refused, forged rolls are rejected', () => {
    const gone = { system: {}, flags: { 'dark-heresy-2nd': { condition: { version: 1, state: 'destroyed' } } } };
    assert.equal(ev(gone, 10, 90).ok, false);
    assert.equal(ev({ system: {} }, 10, 90).ok, false);
    assert.equal(ev(dmg(), 250, 90).ok, false);
});
