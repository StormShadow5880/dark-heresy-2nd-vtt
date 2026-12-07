import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stunOutcome, STUN_HIT } from '../src/module/rules/stun.mjs';
import { newTargetEntry, resultStory } from '../src/module/rules/combat-resolution.mjs';

test('stun roll against head armour: equal or higher stuns for the difference', () => {
    assert.deepEqual([stunOutcome({ total: 9, defence: 6 }).stunned, stunOutcome({ total: 9, defence: 6 }).rounds], [true, 3]);
    assert.equal(stunOutcome({ total: 6, defence: 6 }).stunned, true);
    assert.equal(stunOutcome({ total: 5, defence: 6 }).stunned, false);
    assert.equal(stunOutcome({ total: 5, defence: undefined }).stunned, false);
});

test('a stun card row carries the stun and tells "struck" with the stun result when not turned away', () => {
    const target = { uuid: 'Actor.a', name: 'Foe', items: [], system: {}, skills: {}, characteristics: {} };
    const row = newTargetEntry({ target, hits: [STUN_HIT], melee: true, stun: { bonus: 4 } });
    assert.equal(row.stun.bonus, 4);
    const done = { ...row, state: 'done', outcome: { missed: false, prevented: 0 }, stun: { ...row.stun, ...stunOutcome({ total: 9, defence: 6 }) } };
    const story = resultStory(done, { degrees: 1 });
    assert.equal(story.verdict, 'hit');
    assert.match(story.notices[0].text, /stunned for 3/);
});
