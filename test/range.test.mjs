import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
installFoundryStubs();
const { calculateRangeNameAndBonus } = await import('../src/module/rules/range.mjs');

const name = (distance, maxRange = 100) => {
    const rd = { distance, maxRange, weapon: { isMelee: false } };
    calculateRangeNameAndBonus(rd);
    return [rd.rangeName, rd.rangeBonus];
};

test('Point Blank is 2 metres or less, not only exactly 2', () => {
    assert.deepEqual(name(1), ['Point Blank', 30]);
    assert.deepEqual(name(1.5), ['Point Blank', 30]);
    assert.deepEqual(name(2), ['Point Blank', 30]);
    assert.deepEqual(name(3), ['Short Range', 10]);
    assert.deepEqual(name(0), ['Self', 0]);
});
