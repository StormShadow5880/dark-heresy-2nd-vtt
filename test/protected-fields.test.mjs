import test from 'node:test';
import assert from 'node:assert/strict';
import { isProtectedField, stripProtected } from '../src/module/rules/protected-fields.mjs';

test('experience and characteristic fields are protected, everything else is not', () => {
    for (const k of ['system.experience.total', 'system.experience.used', 'system.characteristics.strength.base', 'system.characteristics.influence.advance', 'system.characteristics.agility.modifier', 'system.characteristics.toughness.unnatural']) assert.equal(isProtectedField(k), true, k);
    for (const k of ['name', 'system.wounds.value', 'system.bio.age', 'system.characteristics.strength.total', 'system.experience', 'flags.x.xpLog']) assert.equal(isProtectedField(k), false, k);
});

test('stripProtected removes only the protected keys and reports them', () => {
    const flat = { name: 'A', 'system.experience.total': 9999, 'system.characteristics.strength.base': 99, 'system.wounds.value': 3 };
    assert.deepEqual(stripProtected(flat).sort(), ['system.characteristics.strength.base', 'system.experience.total']);
    assert.deepEqual(flat, { name: 'A', 'system.wounds.value': 3 });
});
