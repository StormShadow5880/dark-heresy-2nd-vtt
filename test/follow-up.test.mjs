import test from 'node:test';
import assert from 'node:assert/strict';
import { makeFollowUp, readFollowUps, claimFromList, counterOffer, devastatingOffer, carryOver, doubleTapRecord, doubleTapModifier } from '../src/module/rules/follow-up.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));

test('Counter Attack: only after a successful Parry, never after a Dodge, once per turn', () => {
    const talents = t('Counter Attack');
    assert.equal(counterOffer({ talents, choice: 'parry', success: true, key: '2:1' }).ok, true);
    assert.equal(counterOffer({ talents, choice: 'dodge', success: true, key: '2:1' }).ok, false);
    assert.equal(counterOffer({ talents, choice: 'parry', success: false, key: '2:1' }).ok, false);
    assert.equal(counterOffer({ talents, choice: 'parry', success: true, usedKeys: ['2:1'], key: '2:1' }).ok, false);
    assert.equal(counterOffer({ talents, choice: 'parry', success: true, usedKeys: ['2:1'], key: '3:0' }).ok, true);
    assert.equal(counterOffer({ talents: [], choice: 'parry', success: true, key: '2:1' }).ok, false);
});

test('the counter is a free Standard Attack at -20 with the stored weapon on the stored enemy', () => {
    const f = makeFollowUp({ kind: 'counter', weaponId: 'w1', targetUuid: 'Actor.a', targetName: 'Ork', key: '2:1' });
    assert.deepEqual([f.action, f.penalty, f.weaponId, f.targetUuid], ['Standard Attack', -20, 'w1', 'Actor.a']);
    assert.equal(makeFollowUp({ kind: 'counter', weaponId: 'w1', key: '2:1' }), null, 'no target, no follow-up');
});

test('a follow-up expires with its turn and is claimed once', () => {
    const f = makeFollowUp({ kind: 'counter', weaponId: 'w1', targetUuid: 'A', key: '2:1' });
    assert.equal(readFollowUps([f], '2:1').length, 1);
    assert.equal(readFollowUps([f], '3:0').length, 0);
    const first = claimFromList([f], f.id, '2:1');
    assert.equal(first.claimed.id, f.id);
    assert.deepEqual(first.rest, []);
    assert.equal(claimFromList(first.rest, f.id, '2:1').claimed, null, 'a second claim finds nothing');
});

test('Devastating Assault: after an All Out Attack that hit, never after a miss, never a third', () => {
    const base = { talents: t('Devastating Assault'), action: 'All Out Attack', melee: true, success: true };
    assert.equal(devastatingOffer(base).ok, true);
    assert.equal(devastatingOffer({ ...base, success: false }).ok, false);
    assert.equal(devastatingOffer({ ...base, isFollowUp: true }).ok, false);
    assert.equal(devastatingOffer({ ...base, action: 'Standard Attack' }).ok, false);
    const f = makeFollowUp({ kind: 'devastating', weaponId: 'w', targetUuid: 'T', key: '1:0', manual: carryOver({ difficulty: -10, modifier: 5, aim: 0, other: 3 }) });
    assert.deepEqual([f.action, f.penalty, f.manual], ['All Out Attack', 0, { difficulty: -10, modifier: 5, aim: 0 }]);
});

test('Double Tap: +20 on the second attack only when the first hit the same target with a Standard Attack', () => {
    const talents = t('Double Tap');
    const rec = doubleTapRecord({ talents, ranged: true, action: 'Standard Attack', success: true, targetUuid: 'A' });
    assert.deepEqual(rec, { targetUuid: 'A' });
    assert.equal(doubleTapModifier({ record: rec, ranged: true, targetUuid: 'A' }), 20);
    assert.equal(doubleTapModifier({ record: rec, ranged: true, targetUuid: 'B' }), 0, 'another target');
    assert.equal(doubleTapRecord({ talents, ranged: true, action: 'Standard Attack', success: false, targetUuid: 'A' }), null, 'a miss gives nothing');
    assert.equal(doubleTapRecord({ talents, ranged: true, action: 'Semi-Auto Burst', success: true, targetUuid: 'A' }), null, 'no burst shot');
    assert.equal(doubleTapRecord({ talents: [], ranged: true, action: 'Standard Attack', success: true, targetUuid: 'A' }), null);
});
