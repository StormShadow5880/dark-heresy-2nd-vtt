import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { stunDefence, stunOutcome, STUN_HIT } from '../src/module/rules/stun.mjs';
import { newTargetEntry, resultStory } from '../src/module/rules/combat-resolution.mjs';

installI18n();

test('stun roll against head armour: equal or higher stuns for the difference', () => {
    assert.deepEqual([stunOutcome({ total: 9, defence: 6 }).stunned, stunOutcome({ total: 9, defence: 6 }).rounds], [true, 3]);
    const tie = stunOutcome({ total: 6, defence: 6 });
    assert.deepEqual([tie.stunned, tie.rounds, tie.fatigue, tie.tie], [false, 0, 1, true]);
    assert.match(tie.text, /Tie: 1 Fatigue; calculated stun duration 0 rounds/);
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

test('the stun comparison value is built from its parts: Toughness Bonus once, head armour, the larger trait, other armour points', () => {
    const head = { toughnessBonus: 3, value: 4, traitBonus: 2, total: 9 };
    const d = stunDefence(head);
    assert.equal(d.defence, 9);
    assert.match(d.parts, /Toughness Bonus 3 \+ head armour 4 \+ Machine \/ Natural Armour 2/);
    // cybernetic armour points on the head are the rest of the total
    assert.equal(stunDefence({ ...head, total: 11 }).defence, 11);
    assert.match(stunDefence({ ...head, total: 11 }).parts, /other armour points 2/);
    // no trait, no worn armour: only the Toughness Bonus
    assert.equal(stunDefence({ toughnessBonus: 3, value: 0, traitBonus: 0, total: 3 }).defence, 3);
    assert.equal(stunDefence(undefined).defence, undefined);
});

test('a stun tie text comes from the translation, in German too', () => {
    assert.match(stunOutcome({ total: 7, defence: 7 }).text, /Tie: 1 Fatigue/);
    installI18n('de');
    assert.match(stunOutcome({ total: 7, defence: 7 }).text, /Gleichstand: 1 Erschöpfung; berechnete Betäubungsdauer 0 Runden/);
    installI18n('en');
});
