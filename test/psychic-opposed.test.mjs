import { test } from 'node:test';
import assert from 'node:assert/strict';
import { psychicOpposedWinner as w } from '../src/module/rules/psychic-opposed.mjs';

const s = (success, degrees = 0, bonus = 3, roll = 40) => ({ success, degrees, bonus, roll });
test('only one succeeds', () => {
    assert.deepEqual(w(s(true, 1), s(false)), { winner: 'attacker', reason: 'only-success' });
    assert.deepEqual(w(s(false), s(true, 0)), { winner: 'defender', reason: 'only-success' });
});
test('both succeed: more degrees', () => {
    assert.equal(w(s(true, 3), s(true, 2)).winner, 'attacker');
    assert.equal(w(s(true, 1), s(true, 2)).winner, 'defender');
});
test('equal degrees: higher bonus, then lower roll', () => {
    assert.deepEqual(w(s(true, 2, 5), s(true, 2, 4)), { winner: 'attacker', reason: 'bonus' });
    assert.deepEqual(w(s(true, 2, 4), s(true, 2, 5)), { winner: 'defender', reason: 'bonus' });
    assert.deepEqual(w(s(true, 2, 4, 20), s(true, 2, 4, 30)), { winner: 'attacker', reason: 'roll' });
    assert.deepEqual(w(s(true, 2, 4, 30), s(true, 2, 4, 20)), { winner: 'defender', reason: 'roll' });
});
test('both fail or complete tie: no winner', () => {
    assert.deepEqual(w(s(false), s(false)), { winner: 'none', reason: 'both-failed' });
    assert.deepEqual(w(s(true, 1, 4, 20), s(true, 1, 4, 20)), { winner: 'none', reason: 'tie' });
});
