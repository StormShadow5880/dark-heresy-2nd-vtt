import test from 'node:test';
import assert from 'node:assert/strict';
import { forceBonus, forceFocusOutcome, isForceWeapon, specialName } from '../src/module/rules/force-weapon.mjs';

test('Force: bonus equals the base psy rating, Energy, only with a psy rating', () => {
    assert.deepEqual(forceBonus({ isForce: true, psyRating: 3 }), { damage: 3, penetration: 3, damageType: 'Energy' });
    assert.equal(forceBonus({ isForce: true, psyRating: 0 }), null);
    assert.equal(forceBonus({ isForce: false, psyRating: 3 }), null);
    assert.equal(isForceWeapon({ hasQuality: true }), true);
    assert.equal(isForceWeapon({ type: 'Force' }), true);
    assert.equal(isForceWeapon({ type: 'Las' }), false);
});
test('Force: the opposed Willpower test gives one d10 per net degree on a win', () => {
    const win = forceFocusOutcome({ psyker: { success: true, ruleDos: 3, bonus: 4, roll: 20 }, target: { success: true, ruleDos: 1, bonus: 3, roll: 30 } });
    assert.deepEqual(win, { outcome: 'win', dice: 2 });
    assert.deepEqual(forceFocusOutcome({ psyker: { success: false }, target: { success: true, ruleDos: 1 } }), { outcome: 'lose', dice: 0 });
    assert.equal(forceFocusOutcome({ psyker: { success: false }, target: { success: false } }).outcome, 'gm');
});
test('Attack special names: hyphenated keys map to the compendium names', () => {
    assert.equal(specialName('power-field'), 'Power Field');
    assert.equal(specialName('razor-sharp'), 'Razor Sharp');
    assert.equal(specialName('twin-linked'), 'Twin-Linked');
    assert.equal(specialName('force'), 'Force');
});
