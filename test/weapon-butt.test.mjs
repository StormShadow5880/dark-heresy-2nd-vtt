import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
installFoundryStubs();
const wb = await import('../src/module/rules/weapon-butt.mjs');
const { talentsOf } = await import('../src/module/rules/talent-query.mjs');
const { weaponParryModifier } = await import('../src/module/rules/opposed-melee.mjs');
const ct = await import('../src/module/rules/combat-talents.mjs');

const talents = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));
const weapon = (cls) => ({ type: 'weapon', system: { class: cls } });

test('Weapon Butt: only Basic weapons get the profile', () => {
    assert.equal(wb.canWeaponButt(weapon('Basic')), true);
    for (const c of ['Pistol', 'Heavy', 'Melee', 'Thrown', '']) assert.equal(wb.canWeaponButt(weapon(c)), false, c);
    assert.equal(wb.canWeaponButt({ type: 'gear', system: { class: 'Basic' } }), false);
});

test('Weapon Butt: the profile of the table', () => {
    const p = wb.BUTT_PROFILE;
    assert.deepEqual([p.class, p.type, p.damage, p.damageType, p.penetration, p.attackBonus], ['Melee', 'Low-Tech', '1d10-2', 'Impact', 0, 0]);
    assert.ok(!/strength|\+/i.test(p.damage), 'the Strength Bonus is added by the damage rules, exactly once, never written into the formula');
    assert.deepEqual(p.specials.map((s) => [s.name, s.level ?? null]), [['Primitive', 7], ['Unbalanced', null]]);
    assert.ok(!p.specials.some((s) => /scatter|ammo/i.test(s.name)), 'nothing of the shotgun is carried over');
});

test('Weapon Butt: Weapon Training (Low-Tech) or the general -20; ranged training does not count', () => {
    assert.deepEqual(wb.buttTraining(talents('Weapon Training (Low-Tech)')), { trained: true, malus: 0 });
    assert.deepEqual(wb.buttTraining(talents('Weapon Training (Las, Low-Tech)')), { trained: true, malus: 0 });
    assert.deepEqual(wb.buttTraining(talents()), { trained: false, malus: -20 });
    assert.deepEqual(wb.buttTraining(talents('Weapon Training (Solid Projectile)')), { trained: false, malus: -20 }, 'the training of the shotgun does not replace it');
});

test('Weapon Butt: ids and the sheet id', () => {
    assert.equal(wb.buttItemId('abcdefghijklmnop').length, 16);
    assert.notEqual(wb.buttItemId('abcdefghijklmnop'), 'abcdefghijklmnop');
    assert.equal(wb.buttSourceId('butt:abc'), 'abc');
    assert.equal(wb.buttSourceId('abc'), null);
});

test('Weapon Butt: Unbalanced -10 when parrying with the profile, no Lightning Attack, Swift Attack stays possible', () => {
    const names = wb.BUTT_PROFILE.specials.map((s) => s.name);
    assert.equal(weaponParryModifier(names).modifier, -10);
    const t = talents('Swift Attack', 'Lightning Attack');
    assert.equal(ct.actionAvailability('Lightning Attack', { talents: t, specials: names, gating: true }).ok, false);
    assert.equal(ct.actionAvailability('Swift Attack', { talents: t, specials: names, gating: true }).ok, true);
    assert.equal(ct.actionAvailability('Standard Attack', { talents: t, specials: names, gating: true }).ok, true);
});
