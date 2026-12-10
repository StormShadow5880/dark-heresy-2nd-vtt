import test from 'node:test';
import assert from 'node:assert/strict';
import { groupActions, movementOf } from '../src/module/rules/hud-actions.mjs';

test('actions are grouped by cost and sorted by name', () => {
    const g = groupActions([
        { value: 'Charge', cost: 2 },
        { value: 'Aim', cost: 1 },
        { value: 'Delay', cost: 0 },
        { value: 'All Out Attack', cost: 2 },
        { value: 'Other Half Action', cost: 1 },
    ]);
    assert.deepEqual(g.half.map((r) => r.name), ['Aim', 'Delay', 'Other Half Action']);
    assert.deepEqual(g.full.map((r) => r.name), ['All Out Attack', 'Charge']);
    assert.deepEqual(groupActions(), { half: [], full: [] });
});

test('movement keeps the four distances and never goes below 0', () => {
    assert.deepEqual(movementOf({ movement: { half: 3, full: 6, charge: 9, run: 18 } }), { half: 3, full: 6, charge: 9, run: 18 });
    assert.equal(movementOf({ movement: { half: -2, full: 'x' } }).half, 0);
    assert.equal(movementOf({}), null);
});
