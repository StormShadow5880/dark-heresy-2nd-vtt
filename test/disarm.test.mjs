import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { disarmedWeapon, isBodyWeapon, takeProblem, TAKE_DEGREES } from '../src/module/rules/disarm.mjs';

const sword = { id: 's', name: 'Sword', equipped: true, isMelee: true };
const axe = { id: 'a', name: 'Axe', equipped: true, isMelee: true };

test('Disarm: the weapon of the Primary Hand falls first, then the Off Hand, then any wielded melee weapon', () => {
    assert.equal(disarmedWeapon([sword, axe], { primary: 'a', off: 's' }).id, 'a');
    assert.equal(disarmedWeapon([sword, axe], { primary: null, off: 's' }).id, 's');
    assert.equal(disarmedWeapon([sword, axe], {}).id, 's');
    assert.equal(disarmedWeapon([{ ...sword, equipped: false }], {}), null);
    assert.equal(disarmedWeapon([{ id: 'p', name: 'Laspistol', equipped: true, isMelee: false }], {}), null);
});

test('Disarm: natural weapons and implants cannot be dropped', () => {
    for (const name of ['Natural Weapons (Claws)', 'Bionic Arm Blade', 'Integrated Chainblade', 'Mounted Servo-arm']) assert.equal(isBodyWeapon({ name }), true, name);
    assert.equal(isBodyWeapon({ name: 'Chainsword' }), false);
    assert.equal(disarmedWeapon([{ id: 'c', name: 'Claws', equipped: true, isMelee: true }], {}), null);
});

test('Disarm: taking the weapon needs 3 degrees, a free hand, and the weapon still lying there', () => {
    const w = { id: 'n', oneHanded: true };
    const free = { stored: {}, resolved: { primary: null, off: null } };
    assert.equal(takeProblem({ degrees: TAKE_DEGREES, ...free, weapon: w }), '');
    assert.match(takeProblem({ degrees: 2, ...free, weapon: w }), /3 or more degrees/);
    assert.match(takeProblem({ degrees: 3, stored: { primary: 'x', off: 'y' }, resolved: { primary: 'x', off: 'y' }, weapon: w }), /No free hand/);
    assert.match(takeProblem({ degrees: 3, stored: { primary: 'x' }, resolved: { primary: 'x', off: null }, weapon: { id: 'n', oneHanded: false } }), /No free hand/);
    assert.equal(takeProblem({ degrees: 3, stored: { primary: 'x' }, resolved: { primary: 'x', off: null }, weapon: w }), '');
    assert.match(takeProblem({ degrees: 3, ...free, weapon: w, alreadyTaken: true }), /already/);
    assert.match(takeProblem({ degrees: 3, ...free, weapon: null }), /not here/);
});

test('Disarm: wiring (the attack card triggers the drop on the GM client; the button is validated there; one operation id)', () => {
    const a = readFileSync(new URL('../src/module/rolls/action-data.mjs', import.meta.url), 'utf8');
    assert.match(a, /if \(d\.drops\)[\s\S]*requestDisarmDrop/);
    const s = readFileSync(new URL('../src/module/combat/disarm-drop.mjs', import.meta.url), 'utf8');
    assert.match(s, /if \(!isExecutor\(\)\) return;/);
    assert.match(s, /mayAct\(user, attacker\)/);
    assert.match(s, /takeProblem\(/);
    assert.match(s, /runOnce\(\{ id: data\.opId/);
    assert.match(s, /verifyCopy\(source, copy\.toObject\(\), idMap\)/);
    assert.match(readFileSync(new URL('../src/module/hooks-manager.mjs', import.meta.url), 'utf8'), /registerDisarmDrop\(\);/);
});
