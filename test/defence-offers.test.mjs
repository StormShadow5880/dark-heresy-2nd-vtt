import test from 'node:test';
import assert from 'node:assert/strict';
import { sturdyDefence, hardTargetActive, hardTargetModifier, hardTargetRecord, isHardTargetAction, stepAsideReactions } from '../src/module/rules/defence-offers.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';
import { readReaction, reactionsLeft, useReaction, addExtraReaction } from '../src/module/rules/reactions.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));

test('Sturdy: +20 only against Grapple, Knock Down and Takedown, never a general bonus', () => {
    const traits = new Set(['sturdy']);
    assert.equal(sturdyDefence({ traits, action: 'Grapple' }).value, 20);
    assert.equal(sturdyDefence({ traits, action: 'Knock Down' }).value, 20);
    assert.equal(sturdyDefence({ traits, action: 'Standard Attack', takedown: true }).value, 20);
    assert.equal(sturdyDefence({ traits, action: 'Standard Attack' }).value, 0);
    assert.equal(sturdyDefence({ traits: new Set(), action: 'Grapple' }).value, 0);
});

test('Hard Target: -20 for ranged attacks only, from the Run or Charge until the next own turn', () => {
    assert.equal(isHardTargetAction('Charge'), true);
    assert.equal(isHardTargetAction('Standard Attack'), false);
    const record = hardTargetRecord({ round: 3, turnIndex: 2 });
    assert.equal(hardTargetActive({ record, round: 3, turn: 4 }), true, 'same round, after the own turn');
    assert.equal(hardTargetActive({ record, round: 4, turn: 1 }), true, 'next round, before the own turn');
    assert.equal(hardTargetActive({ record, round: 4, turn: 2 }), false, 'the own turn has begun');
    assert.equal(hardTargetActive({ record: null, round: 3, turn: 0 }), false);
    const talents = t('Hard Target');
    assert.equal(hardTargetModifier({ talents, ranged: true, active: true }), -20);
    assert.equal(hardTargetModifier({ talents, melee: true, active: true }), 0);
    assert.equal(hardTargetModifier({ talents, ranged: true, active: false }), 0);
    assert.equal(hardTargetModifier({ talents: [], ranged: true, active: true }), 0);
});

test('Step Aside: a second Reaction in the round, never a third, never twice for one attack', () => {
    assert.equal(stepAsideReactions(t('Step Aside')), 1);
    assert.equal(stepAsideReactions(t('Dodge')), 0);
    let state = addExtraReaction(readReaction(null, 1), stepAsideReactions(t('Step Aside')));
    assert.equal(reactionsLeft(state), 2);
    let r = useReaction(state, 'attack1');
    assert.equal(r.status, 'used');
    assert.equal(useReaction(r.state, 'attack1').status, 'already');
    r = useReaction(r.state, 'attack2');
    assert.equal(r.status, 'used');
    assert.equal(useReaction(r.state, 'attack3').status, 'none-left');
});
