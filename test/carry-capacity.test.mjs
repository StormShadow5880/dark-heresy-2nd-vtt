import test from 'node:test';
import assert from 'node:assert/strict';
import { containerLoad } from '../src/module/combat/container-state.mjs';

const item = (id, type, weight, system = {}) => ({ id, name: id, type, isNestedItem: () => false, system: { weight, quantity: 1, equipped: false, backpack: {}, ...system }, totalWeight: weight });
const pack = (id, kind, capacity, equipped, weight = 2) => item(id, 'backpack', weight, { equipped, container: { kind, capacity } });
const actor = (items, backpack = {}, flags = {}) => ({ items, system: { backpack }, flags: { 'dark-heresy-2nd': flags } });

test('an equipped backpack raises the capacity by 30 kg, its own weight counts once, all gear counts as carried', () => {
    const l = containerLoad(actor([pack('Rucksack', 'backpack', 30, true), item('Rope', 'gear', 3), item('Rations', 'gear', 4)]));
    assert.equal(l.total, 9, '2 + 3 + 4: nothing is exempt, nothing counted twice');
    assert.equal(l.capacity, 30);
});

test('a combat vest raises it by 15 kg', () => {
    const l = containerLoad(actor([pack('Weste', 'combatVest', 15, true), item('Rope', 'gear', 3)]));
    assert.deepEqual([l.total, l.capacity], [5, 15]);
});

test('only one container is active: the first equipped one, the other one adds nothing', () => {
    const l = containerLoad(actor([pack('Rucksack', 'backpack', 30, true), pack('Weste', 'combatVest', 15, true)]));
    assert.equal(l.capacity, 30);
    assert.equal(l.conflict.length, 1);
    assert.equal(l.total, 4, 'both items weigh 2 kg: the weight is not an equipment effect');
});

test('a container that is not worn adds nothing, but its weight is carried', () => {
    const l = containerLoad(actor([pack('Rucksack', 'backpack', 30, false), item('Rope', 'gear', 3)]));
    assert.deepEqual([l.total, l.capacity], [5, 0]);
});

test('an old character with the switches (not migrated) reads as a virtual backpack, nothing counted twice; migrated or with a real container: no extra', () => {
    const old = actor([item('Rope', 'gear', 3, { backpack: { inBackpack: true } })], { hasBackpack: true, isCombatVest: false, weight: { max: 40 } });
    assert.deepEqual([containerLoad(old).total, containerLoad(old).capacity], [3, 40]);
    const vest = actor([item('Rope', 'gear', 3)], { hasBackpack: true, isCombatVest: true });
    assert.equal(containerLoad(vest).capacity, 15);
    const migrated = actor([pack('Rucksack', 'backpack', 30, true)], { hasBackpack: true, isCombatVest: false, weight: { max: 40 } }, { backpackMigrated: true });
    assert.equal(containerLoad(migrated).capacity, 30);
    const real = actor([pack('Rucksack', 'backpack', 30, true)], { hasBackpack: true, isCombatVest: false, weight: { max: 40 } });
    assert.equal(containerLoad(real).capacity, 30, 'the real container wins, the old switch does not add a second one');
});

test('items that an earlier version stowed count like all other gear', () => {
    const l = containerLoad(actor([pack('Rucksack', 'backpack', 30, true), item('Rope', 'gear', 3, { backpack: { stowedIn: 'Rucksack' } })]));
    assert.equal(l.total, 5);
});
