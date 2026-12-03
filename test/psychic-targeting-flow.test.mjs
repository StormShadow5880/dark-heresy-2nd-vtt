import { test } from 'node:test';
import assert from 'node:assert/strict';
import { automatedAttack, groupHitsByTarget, withinSpread } from '../src/module/rules/combat-resolution.mjs';
import { targetingOf } from '../src/module/rules/psychic-targeting.mjs';

const power = (attackType, subtype = 'Attack') => ({ type: 'psychicPower', system: { attackType, subtype } });

test('the targeting kind agrees with what the attack automation does with the power', () => {
    const bolt = power('Psychic Bolt');
    assert.equal(targetingOf(bolt).kind, 'single');
    assert.deepEqual([automatedAttack(bolt).spread, automatedAttack(bolt).blast], [undefined, undefined], 'a bolt has one target and a dodge');
    assert.equal(targetingOf(power('Psychic Barrage')).kind, 'barrage');
    assert.equal(automatedAttack(power('Psychic Barrage')).spread, true);
    assert.equal(targetingOf(power('Psychic Storm')).kind, 'storm');
    assert.equal(automatedAttack(power('Psychic Storm')).spread, true);
    assert.equal(targetingOf(power('Psychic Blast')).kind, 'blast');
    assert.equal(automatedAttack(power('Psychic Blast')).blast, true);
});
test('barrage: the first hit strikes the starting target, the others only targets near it', () => {
    const groups = groupHitsByTarget([{ n: 1 }, { n: 2 }, { n: 3 }], ['A', 'B', 'A']);
    assert.deepEqual(groups.map((g) => [g.targetId, g.hits.length]), [['A', 2], ['B', 1]]);
    assert.equal(withinSpread(2), true);
    assert.equal(withinSpread(3), false);
});
