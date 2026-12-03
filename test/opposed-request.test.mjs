import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsPlayerRoll, canRollOpposed, claimRequest, requestView, timeoutAction, resultOf } from '../src/module/rules/opposed-request.mjs';

test('a button only for an active non-GM owner and the enabled option', () => {
    assert.equal(needsPlayerRoll({ enabled: true, owners: [{ active: true, isGM: false }] }), true);
    assert.equal(needsPlayerRoll({ enabled: false, owners: [{ active: true, isGM: false }] }), false);
    assert.equal(needsPlayerRoll({ enabled: true, owners: [{ active: false, isGM: false }, { active: true, isGM: true }] }), false);
    assert.equal(needsPlayerRoll({ enabled: true, owners: [] }), false);
});
test('who may roll', () => {
    assert.equal(canRollOpposed({ user: { id: 'a', isGM: true }, ownerIds: [] }), true);
    assert.equal(canRollOpposed({ user: { id: 'a' }, ownerIds: ['a'] }), true);
    assert.equal(canRollOpposed({ user: { id: 'b' }, ownerIds: ['a'] }), false);
});
test('claim only once', () => {
    const open = { state: 'open' };
    const c = claimRequest(open);
    assert.equal(c.state, 'rolling');
    assert.equal(claimRequest(c), null);
    assert.equal(claimRequest(null), null);
});
test('timeout action', () => {
    assert.equal(timeoutAction({ state: 'open' }), 'autoroll');
    assert.equal(timeoutAction({ state: 'rolling' }), 'wait');
    assert.equal(timeoutAction({ state: 'done' }), 'none');
});
test('view and result', () => {
    const check = { roll: { toJSON: () => ({}), total: 20 }, success: true, dos: 3, dof: 0, ruleDos: 2, ruleDof: 0 };
    const r = resultOf(check);
    const v = requestView({ state: 'done', label: 'Opposed WP', targetNumber: 33, result: r });
    assert.equal(v.done, true);
    assert.match(v.resultText, /20 vs 33 – 2 degrees of success/);
});

import { sideText } from '../src/module/rules/opposed-request.mjs';
test('side text', () => {
    assert.equal(sideText({ label: 'Test', roll: 65, target: 73, success: true, degrees: 1 }), 'Test 65 vs 73 – 1 degree of success');
    assert.equal(sideText({ label: 'WP', roll: 90, target: 33, success: false, degrees: 2 }), 'WP 90 vs 33 – failed by 2 degrees');
});
