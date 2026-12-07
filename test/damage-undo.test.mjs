import test from 'node:test';
import assert from 'node:assert/strict';
import { canUndoRow, deltaOf, mayUndo, undoPatch, undoText } from '../src/module/rules/damage-undo.mjs';

const actor = (value, critical = 0, fatigue = 0, max = 12) => ({ wounds: { value, max, critical }, fatigue: { value: fatigue } });

test('the hit is given back relative to now: wounds up, critical and fatigue down', () => {
    const d = deltaOf({ damage: 6, critical: 2, fatigue: 1 });
    assert.deepEqual(undoPatch(actor(4, 3, 2), d), { 'system.wounds.value': 10, 'system.wounds.critical': 1, 'system.fatigue.value': 1 });
});

test('a healing that came in between stays: the wounds never exceed the maximum, nothing goes below 0', () => {
    const d = deltaOf({ damage: 6 });
    assert.equal(undoPatch(actor(9), d)['system.wounds.value'], 12);
    assert.equal(undoPatch(actor(4, 0, 0), deltaOf({ critical: 5, fatigue: 3 }))['system.wounds.critical'], 0);
    assert.equal(undoPatch(actor(4, 0, 0), deltaOf({ critical: 5, fatigue: 3 }))['system.fatigue.value'], 0);
});

test('a later independent hit is not overwritten (relative, not absolute)', () => {
    // 12 wounds, hit A takes 4 (8), hit B takes 3 (5): taking A back gives 9, not 12
    assert.equal(undoPatch(actor(5), deltaOf({ damage: 4 }))['system.wounds.value'], 9);
});

test('a row can be taken back once, only when applied and something was taken', () => {
    const row = { state: 'done', result: { damage: 3, critical: 0, fatigue: 0 } };
    assert.equal(canUndoRow(row), true);
    assert.equal(canUndoRow({ ...row, undone: { by: 'u' } }), false);
    assert.equal(canUndoRow({ ...row, state: 'open' }), false);
    assert.equal(canUndoRow({ state: 'done', result: null }), false);
    assert.equal(canUndoRow({ state: 'done', result: { damage: 0, critical: 0, fatigue: 0 } }), false);
});

test('text and permission', () => {
    assert.equal(undoText({ wounds: 6, critical: 1, fatigue: 1 }), '6 wounds, 1 critical damage, 1 Fatigue');
    assert.equal(mayUndo({ isGM: false, isOwner: false }), false);
    assert.equal(mayUndo({ isGM: false, isOwner: true }), true);
    assert.equal(mayUndo({ isGM: true, isOwner: false }), true);
});
