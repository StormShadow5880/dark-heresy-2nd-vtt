import test from 'node:test';
import assert from 'node:assert/strict';
import { brutalChargeBonus, hasWarpWeapons, armourAgainstWarpWeapons } from '../src/module/rules/trait-damage.mjs';

test('Brutal Charge (3): +3 damage on a Charge only', () => {
    const traits = [{ name: 'Brutal Charge (3)' }];
    assert.equal(brutalChargeBonus({ action: 'Charge', traits }), 3);
    assert.equal(brutalChargeBonus({ action: 'Standard Attack', traits }), 0);
    assert.equal(brutalChargeBonus({ action: 'Charge', traits: [{ name: 'Brutal Charge', level: 2 }] }), 2);
    assert.equal(brutalChargeBonus({ action: 'Charge', traits: [] }), 0);
    assert.equal(brutalChargeBonus({ action: 'Charge', melee: false, traits }), 0);
});

test('Warp Weapons: physical armour ignored, warp-protected armour counts', () => {
    assert.equal(hasWarpWeapons([{ name: 'Warp Weapons' }]), true);
    assert.equal(hasWarpWeapons([{ name: 'Daemonic (2)' }]), false);
    assert.equal(armourAgainstWarpWeapons({ armour: 6, warpWeapon: true }), 0);
    assert.equal(armourAgainstWarpWeapons({ armour: 6, warpWeapon: true, warpProtected: true }), 6);
    assert.equal(armourAgainstWarpWeapons({ armour: 6, warpWeapon: false }), 6);
});
