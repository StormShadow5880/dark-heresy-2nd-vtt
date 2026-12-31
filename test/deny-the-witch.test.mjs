import test from 'node:test';
import assert from 'node:assert/strict';
import { newTargetEntry, resolveRow, usesReaction } from '../src/module/rules/combat-resolution.mjs';

const target = (talents = []) => ({
    uuid: 'Actor.t', name: 'T', items: talents.map((name) => ({ type: 'talent', name })), characteristics: { willpower: { total: 45 }, agility: { total: 35, bonus: 3 } },
    skills: { dodge: { current: 50 } }, system: { wounds: { max: 10 } },
});
const hit = { damage: 8, penetration: 0, location: 'Body', damageType: 'Energy', totalDamage: 8, totalPenetration: 0 };
const ids = (e) => e.choices.map((c) => c.id);

test('Deny the Witch: offered only against a psychic attack and only with the talent', () => {
    assert.ok(ids(newTargetEntry({ target: target(['Deny the Witch']), hits: [hit], psychic: true })).includes('witch'));
    assert.ok(!ids(newTargetEntry({ target: target(['Deny the Witch']), hits: [hit], psychic: false })).includes('witch'));
    assert.ok(!ids(newTargetEntry({ target: target(), hits: [hit], psychic: true })).includes('witch'));
});

test('Deny the Witch: Willpower is the number, it costs a Reaction and works like the Dodge', () => {
    const e = newTargetEntry({ target: target(['Deny the Witch']), hits: [hit], psychic: true });
    assert.equal(e.choices.find((c) => c.id === 'witch').target, 45);
    assert.equal(usesReaction({ choice: 'witch' }), true);
    const out = resolveRow(e, 'witch', { success: true, ruleDos: 1, roll: { total: 20 } }, 45).outcome;
    assert.equal(out.prevented, 1);
    assert.equal(out.remaining.length, 0);
});
