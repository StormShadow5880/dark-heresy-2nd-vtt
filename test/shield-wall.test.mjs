import test from 'node:test';
import assert from 'node:assert/strict';
import { isShield, shieldWallOffer, shieldWallUsed } from '../src/module/rules/shield-wall.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = talentsOf([{ type: 'talent', name: 'Shield Wall' }]);
test('Shield Wall: only a failed Parry with a shield, once per round, with the talent', () => {
    assert.equal(isShield('Power Shield'), true);
    assert.equal(isShield('Sword'), false);
    assert.equal(shieldWallOffer({ talents: t, choice: 'parry', weaponName: 'Shield' }), true);
    assert.equal(shieldWallOffer({ talents: t, choice: 'parry', weaponName: 'Shield', success: true }), false);
    assert.equal(shieldWallOffer({ talents: t, choice: 'dodge', weaponName: 'Shield' }), false);
    assert.equal(shieldWallOffer({ talents: t, choice: 'parry', weaponName: 'Sword' }), false);
    assert.equal(shieldWallOffer({ talents: t, choice: 'parry', weaponName: 'Shield', used: true }), false);
    assert.equal(shieldWallOffer({ talents: talentsOf([]), choice: 'parry', weaponName: 'Shield' }), false);
    assert.equal(shieldWallUsed({ used: { combatId: 'c', round: 3 }, combatId: 'c', round: 3 }), true);
    assert.equal(shieldWallUsed({ used: { combatId: 'c', round: 3 }, combatId: 'c', round: 4 }), false);
});
