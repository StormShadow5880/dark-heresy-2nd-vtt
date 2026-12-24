import test from 'node:test';
import assert from 'node:assert/strict';
import { additionalHits, meleeCap } from '../src/module/rules/multi-hit.mjs';

test('Swift Attack: one additional hit per two degrees, Lightning Attack one per degree', () => {
    assert.deepEqual([1, 2, 3, 5, 8].map((d) => additionalHits('Swift Attack', d)), [0, 0, 1, 2, 3]);
    assert.deepEqual([1, 2, 3, 5, 8].map((d) => additionalHits('Lightning Attack', d)), [0, 1, 2, 4, 7]);
    assert.equal(additionalHits('Standard Attack', 9), 0);
    assert.equal(additionalHits('Swift Attack', 0), 0);
});

test('melee cap: the total hits never exceed the Weapon Skill Bonus (the table: 7 hits at WS bonus 4)', () => {
    const lightning = meleeCap('Lightning Attack', additionalHits('Lightning Attack', 7), 4); // 6 additional = 7 hits
    assert.deepEqual(lightning, { additional: 3, capped: true, max: 4 });
    assert.deepEqual(meleeCap('Swift Attack', 6, 4), { additional: 3, capped: true, max: 4 });
    assert.deepEqual(meleeCap('Swift Attack', 3, 4), { additional: 3, capped: false, max: 4 }, 'exactly at the cap');
    assert.equal(meleeCap('Swift Attack', 2, 4).capped, false);
});

test('cap edge cases: bonus 0 / 1 gives a single hit, unknown bonus and other actions are not capped', () => {
    assert.equal(meleeCap('Swift Attack', 3, 0).additional, 0);
    assert.equal(meleeCap('Lightning Attack', 3, 1).additional, 0);
    assert.deepEqual(meleeCap('Swift Attack', 3, undefined), { additional: 3, capped: false, max: null });
    assert.deepEqual(meleeCap('Full Auto Burst', 5, 4), { additional: 5, capped: false, max: null });
});
