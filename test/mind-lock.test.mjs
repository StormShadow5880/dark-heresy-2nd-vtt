import test from 'node:test';
import assert from 'node:assert/strict';
import { isMindLock, mindLockOutcome, mindLockTarget } from '../src/module/rules/mind-lock.mjs';

test('Mind Lock: Intelligence +20, a failure is Stunned for one round', () => {
    assert.equal(isMindLock(' Mind Lock '), true);
    assert.equal(isMindLock('Machine'), false);
    assert.equal(mindLockTarget(30), 50);
    assert.equal(mindLockTarget(undefined), 20);
    assert.deepEqual(mindLockOutcome({ success: false }), { stunned: true, rounds: 1 });
    assert.deepEqual(mindLockOutcome({ success: true }), { stunned: false, rounds: 0 });
});
