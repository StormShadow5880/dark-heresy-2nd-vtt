import test from 'node:test';
import assert from 'node:assert/strict';
import { socialReach } from '../src/module/rules/halo-of-command.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

test('Halo of Command: reach of Social and Leadership skills is 10 or 100 times the Fellowship Bonus in metres', () => {
    assert.equal(socialReach(talentsOf([]), 4), 40);
    assert.equal(socialReach(talentsOf([{ type: 'talent', name: 'Halo of Command' }]), 4), 400);
    assert.equal(socialReach(talentsOf([]), undefined), 0);
});
