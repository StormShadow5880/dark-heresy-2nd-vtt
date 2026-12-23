import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/module/rules/warp-conduit.mjs';
import { pushStatus } from '../src/module/rules/psychic-push.mjs';
import { phenomenaTriggered } from '../src/module/rules/psychic-targeting.mjs';

test('talent and Fate Point are needed', () => {
    assert.equal(C.hasTalent(['Strong Minded', ' warp conduit ']), true);
    assert.equal(C.canUse({ hasTalent: false, fate: 3 }).ok, false);
    assert.equal(C.canUse({ hasTalent: true, fate: 0 }).ok, false);
    assert.equal(C.canUse({ hasTalent: true, fate: 1 }).ok, true);
});

test('effective rating = chosen + d5; only 1..5 counts; the push and the Phenomena follow the effective rating', () => {
    assert.equal(C.effectiveRating(3, 4), 7);
    assert.equal(C.effectiveRating(3, 0), 3);
    assert.equal(C.effectiveRating(3, 6), 3);
    // free 3: chosen 3 is no push, with the d5 (2) the effective 5 pushes by 2 and the Phenomena come
    assert.equal(pushStatus({ pr: 3, available: 3, baseRating: 3, psyClass: 'Bound' }).pushing, false);
    const eff = C.effectiveRating(3, 2);
    assert.equal(pushStatus({ pr: eff, available: 3, baseRating: 3, psyClass: 'Bound' }).extra, 2);
    assert.equal(phenomenaTriggered({ available: 3, pr: 3, rollTotal: 41 }), false);
    assert.equal(phenomenaTriggered({ available: 3, pr: eff, rollTotal: 41 }), true);
    assert.equal(C.phenomenaModifier(true), 30);
    assert.equal(C.phenomenaModifier(false), 0);
});

test('the d5 adds no test difficulty: the penalty comes from the chosen rating only', () => {
    assert.equal(C.ratingBonus({ available: 4, used: 6 }), -20, 'chosen 6 pushes by 2');
    assert.equal(C.ratingBonus({ available: 4, used: 11, d5: 5 }), -20, 'the d5 (5) is not counted');
    assert.equal(C.ratingBonus({ available: 4, used: 7, d5: 3 }), 0, 'chosen 4 = free rating');
    assert.equal(C.ratingBonus({ available: 4, used: 2 }), 20, 'a lower rating still gives the bonus');
});
