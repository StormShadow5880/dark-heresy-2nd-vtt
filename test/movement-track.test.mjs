import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedMoveCost, maxMoveDistance, moveAllowed, moveCost, moveZone, planMove } from '../src/module/rules/movement-track.mjs';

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

test('zones: blue up to the half distance, then yellow, then red; a zone that cannot be paid for is red', () => {
    assert.equal(moveZone(3, limits), 'half');
    assert.equal(moveZone(4, limits), 'full');
    assert.equal(moveZone(7, limits), 'over');
    assert.equal(moveZone(4, limits, 1), 'over');
    assert.equal(moveZone(2, limits, 1), 'half');
    assert.equal(moveZone(1, limits, 0), 'over');
});

test('the rest of a paid Half Action stays free, the second one is only there when the account still has it', () => {
    assert.equal(allowedMoveCost({ track: null, open: false, remaining: 2 }), 2);
    assert.equal(allowedMoveCost({ track: null, open: false, remaining: 1 }), 1);
    assert.equal(allowedMoveCost({ track: { distance: 1, cost: 1 }, open: true, remaining: 1 }), 2);
    assert.equal(allowedMoveCost({ track: { distance: 1, cost: 1 }, open: true, remaining: 0 }), 1);
    assert.equal(allowedMoveCost({ track: { distance: 1, cost: 1 }, open: false, remaining: 0 }), 0);
    assert.equal(maxMoveDistance(2, limits), 6);
    assert.equal(maxMoveDistance(1, limits), 3);
    assert.equal(maxMoveDistance(0, limits), 0);
});

test('a movement beyond what the actions allow is refused (token goes back)', () => {
    // fresh turn, both actions: up to the full distance
    assert.ok(moveAllowed({ track: null, open: false, distance: 6, remaining: 2, limits }).allowed);
    assert.ok(!moveAllowed({ track: null, open: false, distance: 6.5, remaining: 2, limits }).allowed);
    // one action left: only the half distance
    assert.ok(moveAllowed({ track: null, open: false, distance: 3, remaining: 1, limits }).allowed);
    assert.ok(!moveAllowed({ track: null, open: false, distance: 4, remaining: 1, limits }).allowed);
    // 1 m already moved (one Half Action paid, one left): 5 m more reach the full distance, 5.5 do not
    const open = { distance: 1, cost: 1 };
    assert.ok(moveAllowed({ track: open, open: true, distance: 5, remaining: 1, limits }).allowed);
    assert.ok(!moveAllowed({ track: open, open: true, distance: 5.5, remaining: 1, limits }).allowed);
    // 1 m already moved, nothing left: only up to the half distance, 2 m more
    assert.ok(moveAllowed({ track: open, open: true, distance: 2, remaining: 0, limits }).allowed);
    assert.ok(!moveAllowed({ track: open, open: true, distance: 2.5, remaining: 0, limits }).allowed);
});
