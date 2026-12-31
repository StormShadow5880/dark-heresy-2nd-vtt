import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRangeNameAndBonus } from '../src/module/rules/range.mjs';

const melee = (distance) => { const rd = { weapon: { isMelee: true }, distance }; calculateRangeNameAndBonus(rd); return rd; };

test('melee: a target beyond reach gives a warning, within reach none', () => {
    assert.equal(melee(1).reachNote, '');
    assert.equal(melee(3).reachNote, '');
    assert.match(melee(8).reachNote, /8 m away/);
    assert.equal(melee(8).rangeBonus, 0);
});
