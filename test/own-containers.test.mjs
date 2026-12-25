import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../src/module/rules/containers.mjs';

const store = (id) => ({ id, type: 'storageLocation', name: id, system: {}, totalWeight: 0 });
const gear = (id, weight, stowedIn = '', extra = {}) => ({ id, type: 'gear', name: id, system: { weight, quantity: 1, equipped: false, backpack: { stowedIn }, ...extra }, totalWeight: weight });
const w = (i) => i.totalWeight;

test('what is in an own container has no encumbrance, the container itself weighs nothing', () => {
    const l = C.load([store('S'), gear('Rope', 3), gear('Ammo box', 10, 'S'), gear('Tools', 5, 'S')], w);
    assert.equal(l.total, 3);
    assert.equal(l.stored, 15);
});

test('several containers; an unknown container id counts as normal load', () => {
    const l = C.load([store('A'), store('B'), gear('x', 4, 'A'), gear('y', 6, 'B'), gear('lost', 7, 'GONE')], w);
    assert.deepEqual([l.total, l.stored], [7, 10]);
});

test('canStore: containers, equipped items and items already inside are refused', () => {
    const s = store('S');
    assert.deepEqual(C.canStore(gear('Rope', 3), s), { ok: true });
    assert.equal(C.canStore(gear('Rope', 3), null).reason, 'noStore');
    assert.equal(C.canStore(gear('Sword', 3, '', { equipped: true }), s).reason, 'equipped');
    assert.equal(C.canStore(gear('Rope', 3, 'S'), s).reason, 'alreadyThere');
    assert.equal(C.canStore(store('T'), s).reason, 'notStowable');
    assert.equal(C.canStore({ id: 'P', type: 'backpack', system: { container: { kind: 'backpack' } } }, s).reason, 'notStowable');
});

test('an own container next to a backpack: capacity and load stay separate', () => {
    const bag = { id: 'P', type: 'backpack', name: 'Pack', system: { weight: 2, quantity: 1, equipped: true, container: { kind: 'backpack', capacity: 30 }, backpack: {} }, totalWeight: 2 };
    const l = C.load([bag, store('S'), gear('Crate', 20, 'S'), gear('Rope', 3)], w);
    assert.deepEqual([l.total, l.capacity, l.stored], [5, 30, 20]);
});
