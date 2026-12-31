import test from 'node:test';
import assert from 'node:assert/strict';
import { pushOffer, pushOutcome, pushUsedThisRound } from '../src/module/rules/push-limit.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = talentsOf([{ type: 'talent', name: 'Push the Limit' }]);
test('Push the Limit: offered on Operate tests once per round', () => {
    assert.equal(pushOffer({ talents: t, skillKey: 'operate' })[0].modifier, 20);
    assert.equal(pushOffer({ talents: t, skillKey: 'operate', used: true }).length, 0);
    assert.equal(pushOffer({ talents: t, skillKey: 'stealth' }).length, 0);
    assert.equal(pushOffer({ talents: talentsOf([]), skillKey: 'operate' }).length, 0);
    assert.equal(pushUsedThisRound({ used: { combatId: 'c', round: 2 }, combatId: 'c', round: 2 }), true);
    assert.equal(pushUsedThisRound({ used: { combatId: 'c', round: 2 }, combatId: 'c', round: 3 }), false);
    assert.equal(pushUsedThisRound({ used: null, combatId: 'c', round: 1 }), false);
});
test('Push the Limit: a failure by 4 or more degrees names the tables', () => {
    assert.equal(pushOutcome({ ticked: false, success: false, ruleDof: 6 }), null);
    assert.match(pushOutcome({ ticked: true, success: true }), /no consequence/);
    assert.match(pushOutcome({ ticked: true, success: false, ruleDof: 3 }), /no consequence/);
    assert.match(pushOutcome({ ticked: true, success: false, ruleDof: 4, d5: 3 }), /Table 732.*Table 718/);
});
