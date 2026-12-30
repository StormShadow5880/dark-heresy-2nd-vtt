import test from 'node:test';
import assert from 'node:assert/strict';
import { penitentBonus, penitentPlan, rolledDoubles } from '../src/module/rules/penitent.mjs';

test('Penitent Psyker: +10 for each level of Fatigue', () => {
    assert.equal(penitentBonus(0), 0);
    assert.equal(penitentBonus(3), 30);
    assert.equal(penitentBonus(-2), 0);
});
test('Penitent Psyker: doubles are 11 to 99', () => {
    assert.equal(rolledDoubles(44), true);
    assert.equal(rolledDoubles(45), false);
    assert.equal(rolledDoubles(100), false);
    assert.equal(rolledDoubles(1), false);
});
test('Penitent Psyker: the limit is Toughness Bonus + Willpower Bonus; past it a warning, never a cap', () => {
    const ok = penitentPlan({ levels: 2, value: 3, max: 9, toughnessBonus: 4 });
    assert.equal(ok.after, 5);
    assert.equal(ok.danger, false);
    const limit = penitentPlan({ levels: 6, value: 3, max: 9, toughnessBonus: 4 });
    assert.equal(limit.after, 9);
    assert.equal(limit.danger, false);
    const over = penitentPlan({ levels: 7, value: 3, max: 9, toughnessBonus: 4 });
    assert.equal(over.danger, true);
    assert.equal(over.bonus, 70);
    assert.match(over.text, /collapse/);
    assert.match(penitentPlan({ levels: 20, value: 0, max: 9, toughnessBonus: 4 }).text, /kill/);
});
