import test from 'node:test';
import assert from 'node:assert/strict';
import { standUpCost, standUpOffered } from '../src/module/rules/stand-up.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';
const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));
test('Stand Up: a Half Action, free with Leap Up, offered only while Prone', () => {
    assert.equal(standUpCost(t()), 1);
    assert.equal(standUpCost(t('Leap Up')), 0);
    assert.equal(standUpOffered({ prone: true }), true);
    assert.equal(standUpOffered({ prone: false }), false);
});
