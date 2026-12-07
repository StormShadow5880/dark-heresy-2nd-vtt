import test from 'node:test';
import assert from 'node:assert/strict';
import { applyStunned, stunnedBonus } from '../src/module/rules/stunned-bonus.mjs';

const total = (base, mods) => base + Object.values(mods).reduce((a, b) => a + b, 0);

test('BS 40, Standard Attack +10, stunned target: target number 70', () => {
    const mods = { attack: 10, difficulty: 0, aim: 0, modifier: 0 };
    const r = applyStunned(mods, { conditionIds: ['burning', 'stunned'], attackChar: 'BS' });
    assert.deepEqual([r.value, r.source], [20, 'auto']);
    assert.equal(total(40, mods), 70);
});

test('no stun: no bonus; the key is removed again when the target changes', () => {
    const mods = { attack: 10 };
    applyStunned(mods, { conditionIds: ['stunned'], attackChar: 'WS' });
    assert.equal(mods['target stunned'], 20);
    applyStunned(mods, { conditionIds: ['burning'], attackChar: 'WS' }); // another target, not stunned
    assert.equal(mods['target stunned'], undefined);
    assert.equal(total(40, mods), 50);
});

test('several Stunned effects count once; detected and manual switch never add up', () => {
    const mods = {};
    applyStunned(mods, { conditionIds: ['stunned', 'stunned', 'stunned'], manual: true, attackChar: 'WS' });
    assert.equal(mods['target stunned'], 20);
    assert.equal(stunnedBonus({ conditionIds: ['stunned'], manual: true, attackChar: 'WS' }).source, 'auto');
});

test('without a target the manual switch works', () => {
    assert.deepEqual(stunnedBonus({ conditionIds: [], manual: true, attackChar: 'BS' }), { value: 20, source: 'manual', detected: false });
    assert.equal(stunnedBonus({ conditionIds: [], manual: false, attackChar: 'BS' }).value, 0);
});

test('only Weapon Skill and Ballistic Skill attacks (not Knock Down with Strength, not psychic tests)', () => {
    assert.equal(stunnedBonus({ conditionIds: ['stunned'], attackChar: 'S' }).value, 0);
    assert.equal(stunnedBonus({ conditionIds: ['stunned'], attackChar: 'WP' }).value, 0);
});

test('a name or text alone is not a Stunned condition: only the stable id counts', () => {
    assert.equal(stunnedBonus({ conditionIds: ['Stunned', 'stun', 'unconscious'], attackChar: 'WS' }).value, 0);
});
