import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import * as R from '../src/module/rules/weapon-mod-rules.mjs';

const mods = yaml.loadAll(readFileSync(new URL('../src/packs/weapon-mods/weapon-mods.yml', import.meta.url), 'utf8')).filter(Boolean);
const weapons = yaml.loadAll(readFileSync(new URL('../src/packs/weapons/weapons.yml', import.meta.url), 'utf8')).filter(Boolean).map((d) => ({ name: d.name, ...(d.system ?? d.data) }));
const lasgun = { class: 'Basic', type: 'Las', rateOfFire: { single: 1, burst: 3, full: 6 }, special: {} };
const pistol = { class: 'Pistol', type: 'Solid Projectile', rateOfFire: { single: 1, burst: 0, full: 0 }, special: {} };
const sword = { class: 'Melee', type: 'Power', special: {} };

test('every modification of the compendium has a compatibility rule', () => {
    for (const m of mods) assert.notEqual(R.isCompatible(m.name, lasgun), undefined, m.name);
    const missing = mods.filter((m) => !(m.name.toLowerCase() in R.COMPATIBILITY)).map((m) => m.name);
    assert.deepEqual(missing, []);
});

test('compatibility follows the text of each modification (spot checks over real weapons)', () => {
    assert.equal(R.isCompatible('Mono', sword), true);
    assert.equal(R.isCompatible('Mono', lasgun), false);
    assert.equal(R.isCompatible('Red-Dot Laser Sight', lasgun), true);
    assert.equal(R.isCompatible('Red-Dot Laser Sight', pistol), false, 'Basic class only');
    assert.equal(R.isCompatible('Silencer', pistol), true);
    assert.equal(R.isCompatible('Silencer', lasgun), false);
    assert.equal(R.isCompatible('Fluid Action', pistol), false, 'no burst');
    assert.equal(R.isCompatible('Fluid Action', lasgun), true);
    assert.equal(R.isCompatible('Exterminator', pistol), false);
    assert.equal(R.isCompatible('Exterminator', { class: 'Thrown', type: 'Grenades/Missiles' }), false);
    assert.equal(R.isCompatible('Custom Grip', sword), true);
    assert.equal(R.isCompatible('Suspensors', { class: 'Heavy', type: 'Bolt', special: {} }), true);
    assert.equal(R.isCompatible('Nonsense', lasgun), null);
    // every rule can be evaluated for every weapon of the compendium without an error
    for (const w of weapons) for (const m of mods) assert.equal(typeof R.isCompatible(m.name, w), 'boolean', `${m.name} / ${w.name}`);
});

test('slots: 4 at most, one sight, no duplicates, compatible; Warpleech and Silencer exclude each other', () => {
    const mod = (name) => ({ name, type: 'weaponModification' });
    const fit = (name, installed) => R.checkFit({ weapon: lasgun, mod: mod(name), installed });
    assert.equal(fit('Custom Grip', []).ok, true);
    assert.equal(fit('Custom Grip', ['Custom Grip']).ok, false);
    assert.equal(fit('Custom Grip', ['A', 'B', 'C', 'D']).ok, false);
    assert.equal(fit('Custom Grip', ['A', 'B', 'C']).ok, true);
    assert.match(fit('Telescopic Sight', ['Red-Dot Laser Sight']).reason, /at most 1 sight/);
    assert.equal(fit('Custom Grip', ['Red-Dot Laser Sight']).ok, true);
    assert.equal(fit('Mono', []).ok, false);
    assert.equal(R.checkFit({ weapon: lasgun, mod: { name: 'Lasgun', type: 'weapon' } }).ok, false);
    assert.equal(R.checkFit({ weapon: lasgun, mod: mod('Mystery Part') }).unknownCompat, true);
    assert.deepEqual(R.slots(['Custom Grip', 'Red-Dot Laser Sight']), { used: 2, max: 4, sights: 1, maxSights: 1 });
    assert.equal(R.checkFit({ weapon: { ...pistol }, mod: mod('Warpleech Canister'), installed: ['Silencer'] }).ok, false);
    assert.equal(R.checkFit({ weapon: { ...pistol }, mod: mod('Warpleech Canister'), installed: [] }).ok, true);
    assert.equal(R.checkFit({ weapon: { ...pistol }, mod: mod('Silencer'), installed: ['Warpleech Canister'] }).ok, false, 'both directions');
});

test('self fitting: success, 1 degree of failure, 2 or more, Reliable', () => {
    assert.deepEqual(R.selfFit({ success: true }), { fitted: true, destroyed: false, weapon: null, text: 'Fitted.' });
    const one = R.selfFit({ success: false, ruleDof: 1 });
    assert.deepEqual([one.fitted, one.destroyed, one.weapon], [false, true, null]);
    const two = R.selfFit({ success: false, ruleDof: 2 });
    assert.deepEqual([two.destroyed, two.weapon], [true, 'unreliable']);
    assert.equal(R.selfFit({ success: false, ruleDof: 4, weaponSpecial: { unreliable: true } }).weapon, null, 'already unreliable');
    assert.equal(R.selfFit({ success: false, ruleDof: 2, weaponSpecial: { reliable: true } }).weapon, 'loseReliable', 'Reliable is lost instead of Unreliable');
    assert.deepEqual(R.applyWeaponDamage({ reliable: true, tearing: true }, 'loseReliable'), { reliable: false, tearing: true });
    assert.deepEqual(R.applyWeaponDamage({ tearing: true }, 'unreliable'), { tearing: true, unreliable: true });
    assert.deepEqual(R.applyWeaponDamage({ tearing: true }, null), { tearing: true });
});

test('removing yourself: success keeps the parts, failure destroys them', () => {
    assert.deepEqual(R.selfRemove({ success: true }).returned, true);
    assert.deepEqual([R.selfRemove({ success: false }).returned, R.selfRemove({ success: false }).destroyed], [false, true]);
});

test('the test modifier is the availability modifier of the modification only; the chance is clamped (01 succeeds, 100 fails)', () => {
    assert.equal(R.testModifier('Average'), 0);
    assert.equal(R.testModifier('Scarce'), -10);
    assert.equal(R.testModifier('Very Rare'), -30);
    assert.equal(R.testModifier('Plentiful'), 20);
    assert.equal(R.testModifier('???'), null);
    assert.deepEqual(R.chance({ skill: 45, modifier: -10 }), { target: 35, percent: 35 });
    assert.equal(R.chance({ skill: 5, modifier: -30 }).percent, 1);
    assert.equal(R.chance({ skill: 95, modifier: 30 }).percent, 99);
    assert.equal(R.isSight('Telescopic Sight'), true);
    assert.equal(R.isSight('Targeter'), false);
});

test('the table of the book (core p. 141, table 5-1)', () => {
    const t = { Abundant: 30, Plentiful: 20, Common: 10, Average: 0, Scarce: -10, Rare: -20, 'Very Rare': -30, 'Extremely Rare': -40, 'Near Unique': -50, Unique: -60 };
    for (const [k, v] of Object.entries(t)) assert.equal(R.testModifier(k), v, k);
});

test('degrees of failure of the book (core p. 24): 1 + tens(roll) - tens(target)', async () => {
    const { degreesOfFailure, toRuleDegrees } = await import('../src/module/rules/degrees.mjs');
    for (const [roll, target, dof] of [[46, 45, 1], [49, 45, 1], [50, 45, 2], [60, 45, 3]]) assert.equal(toRuleDegrees(degreesOfFailure(roll, target)), dof, `${roll} vs ${target}`);
});

test('Compact (core p. 162): weight, clip, range halved, damage -1, penetration unchanged', async () => {
    const E = await import('../src/module/rules/weapon-mod-effects.mjs');
    assert.equal(E.weightOf(4, ['Compact']), 2);
    assert.equal(E.clipMaxOf(30, ['Compact']), 15);
    assert.equal(E.clipMaxOf(7, ['Compact']), 4);
    assert.equal(E.rangeOf(100, ['compact']), 50);
    assert.equal(E.damageModifierOf(['Compact']), -1);
    assert.equal(E.COMPACT.penetration, 0);
    assert.equal(E.weightOf(4, []), 4);
    assert.equal(E.clipMaxOf(30, ['Custom Grip']), 30);
});

test('house rule: Trade (Armourer) +10, Tech-Use +-0, availability on top; the better chance comes first', () => {
    // example of the table: Rare (-20): Armourer 60 -> 50, Tech-Use 60 -> 40
    const o = R.skillOptions({ skills: { armourer: 60, techUse: 60 }, availabilityModifier: R.testModifier('Rare') });
    assert.deepEqual(o.map((x) => [x.id, x.target, x.best]), [['armourer', 50, true], ['techUse', 40, false]]);
    // a better Tech-Use wins the preselection
    assert.equal(R.skillOptions({ skills: { armourer: 30, techUse: 60 } })[0].id, 'techUse');
    // a character without the skill only gets the other one; none = empty
    assert.deepEqual(R.skillOptions({ skills: { armourer: null, techUse: 45 } }).map((x) => x.id), ['techUse']);
    assert.deepEqual(R.skillOptions({ skills: {} }), []);
    // repair: no availability modifier
    assert.equal(R.skillOptions({ skills: { armourer: 40, techUse: 40 } })[0].target, 50);
});
