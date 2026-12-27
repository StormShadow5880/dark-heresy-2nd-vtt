import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../src/module/rules/quality-effects.mjs';
import * as C from '../src/module/rules/market/craftsmanship.mjs';
import { jamThreshold } from '../src/module/rules/weapon-trouble.mjs';

const melee = (q) => ({ type: 'weapon', system: { class: 'Melee', craftsmanship: q } });
const gun = (q) => ({ type: 'weapon', system: { class: 'Basic', craftsmanship: q } });
const armour = (q, max = 30) => ({ type: 'armour', system: { craftsmanship: q, maxAgility: max } });

test('central table: price factor, shift, requisition', () => {
    assert.deepEqual(C.QUALITIES.map((q) => [C.CRAFT[q].mul / C.CRAFT[q].div, C.CRAFT[q].shift, C.CRAFT[q].requisition]), [[0.5, -1, 10], [1, 0, 0], [2, 2, -20], [5, 3, -30]]);
    assert.deepEqual(['Poor', 'Common', 'Good', 'Best'].map((q) => C.priceAfterQuality(1000, q)), [500, 1000, 2000, 5000]);
    assert.equal(C.priceAfterQuality(501, 'Poor'), 251, 'odd amounts are rounded up');
    assert.equal(C.priceAfterQuality(501, 'Best'), 2505);
    assert.equal(C.qualityOf('nonsense'), 'common');
    assert.equal(C.qualityOf(undefined), 'common');
});

test('melee: WS -10 / 0 / +5 / +10, Best +1 damage, nothing for ranged', () => {
    assert.deepEqual(['Poor', 'Common', 'Good', 'Best'].map((q) => Q.weaponSkillModifier(melee(q))), [-10, 0, 5, 10]);
    assert.deepEqual(['Poor', 'Common', 'Good', 'Best'].map((q) => Q.damageBonus(melee(q))), [0, 0, 0, 1]);
    assert.equal(Q.weaponSkillModifier(gun('Best')), 0);
    assert.equal(Q.damageBonus(gun('Best')), 0);
});

test('ranged: Poor Unreliable, Good Reliable, Best never jams', () => {
    assert.deepEqual(Q.effectiveSpecials(['Spray'], gun('Poor')).names, ['Spray', 'Unreliable']);
    assert.deepEqual(Q.effectiveSpecials(['Unreliable'], gun('Poor')).names, ['Unreliable'], 'no second Unreliable');
    assert.deepEqual(Q.effectiveSpecials(['Reliable'], gun('Poor')).names, [], 'assumption: cancels Reliable');
    assert.deepEqual(Q.effectiveSpecials([], gun('Good')).names, ['Reliable']);
    assert.deepEqual(Q.effectiveSpecials(['Unreliable'], gun('Good')).names, [], 'removes Unreliable');
    assert.deepEqual(Q.effectiveSpecials(['Reliable'], gun('Good')).names, ['Reliable']);
    assert.equal(Q.effectiveSpecials([], gun('Best')).noTrouble, true);
    assert.equal(Q.effectiveSpecials([], gun('Good')).noTrouble, false);
    assert.deepEqual(Q.effectiveSpecials(['x'], melee('Poor')).names, ['x'], 'melee is not touched');
    // the jam threshold follows from the effective specials
    assert.equal(jamThreshold({ action: 'Single Shot', specials: Q.effectiveSpecials([], gun('Poor')).names }), 91);
    assert.equal(jamThreshold({ action: 'Single Shot', specials: Q.effectiveSpecials([], gun('Good')).names }), 100);
    assert.equal(jamThreshold({ action: 'Single Shot', specials: Q.effectiveSpecials([], gun('Common')).names }), 96);
});

test('armour: max Agility -10 / 0 / +10 / +10, Best +1 AP only on protected zones; base data is never changed', () => {
    assert.deepEqual(['Poor', 'Common', 'Good', 'Best'].map((q) => Q.maxAgility(armour(q))), [20, 30, 40, 40]);
    assert.equal(Q.maxAgility(armour('Best', 0)), null, 'no maximum in the data: no cap invented');
    assert.equal(Q.armourPointsBonus(armour('Best'), 4), 1);
    assert.equal(Q.armourPointsBonus(armour('Best'), 0), 0);
    assert.equal(Q.armourPointsBonus(armour('Good'), 4), 0);
    const a = armour('Best');
    for (let i = 0; i < 3; i++) { Q.maxAgility(a); Q.armourPointsBonus(a, 4); }
    assert.equal(a.system.maxAgility, 30, 'repeated calls do not accumulate');
});
