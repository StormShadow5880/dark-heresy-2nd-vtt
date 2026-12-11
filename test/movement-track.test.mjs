import test from 'node:test';
import assert from 'node:assert/strict';
import { moveCost, moveZone, planMove } from '../src/module/rules/movement-track.mjs';

const limits = { half: 3, full: 6 };

test('half distance costs one Half Action, further the second one', () => {
    assert.equal(moveCost(0, limits), 0);
    assert.equal(moveCost(2.9, limits), 1);
    assert.equal(moveCost(3, limits), 1);
    assert.equal(moveCost(3.1, limits), 2);
    assert.equal(moveCost(6, limits), 2);
    assert.equal(moveZone(7, limits), 'over');
    assert.equal(moveZone(5, limits), 'full');
});

test('a movement in several pieces is one movement; going further takes only the missing action', () => {
    const a = planMove({ track: null, open: false, distance: 2, limits });
    assert.deepEqual([a.charge, a.track.cost], [1, 1]);
    const b = planMove({ track: a.track, open: true, distance: 2, limits });
    assert.deepEqual([b.charge, b.track.cost, b.track.distance], [1, 2, 4]);
    const c = planMove({ track: b.track, open: true, distance: 1, limits });
    assert.equal(c.charge, 0);
    assert.ok(!c.over);
    assert.ok(planMove({ track: c.track, open: true, distance: 5, limits }).over);
});

test('after another action a new movement starts and is not added to the old one', () => {
    const old = { distance: 2, cost: 1 };
    const next = planMove({ track: old, open: false, distance: 2, limits });
    assert.deepEqual([next.charge, next.track.distance], [1, 2]);
});
