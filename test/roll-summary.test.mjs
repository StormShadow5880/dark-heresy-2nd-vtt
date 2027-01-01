import test from 'node:test';
import assert from 'node:assert/strict';
import { attackModifiers, resultSummary, signed, summariseModifiers } from '../src/module/rules/roll-summary.mjs';

test('signed shows + and a real minus, 0 as +0', () => {
    assert.equal(signed(10), '+10');
    assert.equal(signed(-20), '−20');
    assert.equal(signed(0), '+0');
});

test('the result line lists only real modifiers and the target', () => {
    const s = summariseModifiers(50, { bonus: 10, focus: 0, power: '', difficulty: -10, modifier: '5' });
    assert.deepEqual(s.lines.map((l) => l.text), ['+10', '−10', '+5']);
    assert.equal(s.target, 55);
    assert.equal(s.text, '50 +10 Rating Bonus −10 Difficulty +5 Modifier = 55');
});

test('the sum is limited to +-60 like the roll itself', () => {
    const hi = summariseModifiers(30, { a: 50, b: 30 });
    assert.deepEqual([hi.sum, hi.applied, hi.capped, hi.target], [80, 60, true, 90]);
    const lo = summariseModifiers(30, { a: -50, b: -30 });
    assert.deepEqual([lo.applied, lo.target], [-60, -30]);
});

test('no modifiers: just the base; junk values are ignored', () => {
    assert.equal(summariseModifiers(40, {}).text, '40 = 40');
    assert.equal(summariseModifiers(40, { x: 'abc', y: null }).target, 40);
});

import { reducePenalty } from '../src/module/rules/weapon-mod-model.mjs';

test('Laspistol at 1m: the card and the roll count labels with spaces, then cap once', () => {
    const data = { action: 'Standard Attack', modifiers: { aim: '10', attack: 10, 'target stunned': 20 }, rangeBonus: 30 };
    const mods = attackModifiers(data);
    const { sum, applied } = summariseModifiers(27, mods);
    const result = resultSummary(27, mods, reducePenalty(applied, []));
    assert.deepEqual([sum, applied, result.target, result.lines.length], [70, 60, 87, 4]);
    assert.deepEqual(attackModifiers({ ...data, action: 'Suppressing Fire - Semi' }), { attack: -20 });
    assert.equal(summariseModifiers(27, attackModifiers({ ...data, action: 'Suppressing Fire - Full' })).target, 7);
    assert.deepEqual(data.modifiers, { aim: '10', attack: 10, 'target stunned': 20 });
});

test('named bonuses, range and real penalty reduction stay distinct', () => {
    const mods = attackModifiers({ action: 'Standard Attack', rangeBonus: -30,
        modifiers: { attack: 10, 'two-weapon': -20 }, specialModifiers: { 'Twin-Linked': 20 },
        weaponModifiers: { 'Custom Grip': 5 } });
    const sum = summariseModifiers(42, mods).applied;
    assert.equal(sum, -15);
    const total = reducePenalty(sum, [{ op: 'penalty-reduce', value: 10 }]);
    assert.equal(resultSummary(42, mods, total).target, 37);
});
