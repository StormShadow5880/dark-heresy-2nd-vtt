import test from 'node:test';
import assert from 'node:assert/strict';
import { taintedBonus, taintedOffered, taintedPhenomena, taintedPoints } from '../src/module/rules/tainted-psyker.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const has = talentsOf([{ type: 'talent', name: 'Tainted Psyker' }]);
test('Tainted Psyker: points up to the Psy Rating, +10 on the test, +5 on the Phenomena roll', () => {
    assert.equal(taintedOffered({ talents: has }), true);
    assert.equal(taintedPoints({ talents: has, points: 9, psyRating: 4 }), 4);
    assert.equal(taintedPoints({ talents: has, points: -2, psyRating: 4 }), 0);
    assert.equal(taintedPoints({ talents: talentsOf([]), points: 3, psyRating: 4 }), 0);
    assert.equal(taintedBonus(3), 30);
    assert.equal(taintedPhenomena(3), 15);
});
