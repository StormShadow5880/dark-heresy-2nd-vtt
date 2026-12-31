import test from 'node:test';
import assert from 'node:assert/strict';
import { DIVINE_ALLY_NOTE, DIVINE_NOTE, divineNotes } from '../src/module/rules/divine-protection.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const has = talentsOf([{ type: 'talent', name: 'Divine Protection' }]);
test('Divine Protection: a note on Spray rows, a second one for a token on the attacker\'s side, nothing otherwise', () => {
    assert.deepEqual(divineNotes({ talents: has, spray: true }), [DIVINE_NOTE]);
    assert.deepEqual(divineNotes({ talents: has, spray: true, sameSide: true }), [DIVINE_NOTE, DIVINE_ALLY_NOTE]);
    assert.deepEqual(divineNotes({ talents: has, spray: false }), []);
    assert.deepEqual(divineNotes({ talents: talentsOf([]), spray: true }), []);
});
