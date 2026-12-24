import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../src/module/rules/weapon-mod-install.mjs';

const weapon = { name: 'Lasgun', containerTypes: ['weaponModification', 'attackSpecial', 'ammunition'] };
const mod = { name: 'Custom Grip', type: 'weaponModification' };

test('a modification can be installed once; other items and weapons that take none are refused', () => {
    assert.equal(M.canInstall({ weapon, mod }).ok, true);
    assert.match(M.canInstall({ weapon, mod, installedNames: ['custom grip'] }).reason, /already installed/);
    assert.match(M.canInstall({ weapon, mod: { name: 'Flak', type: 'armour' } }).reason, /not a weapon modification/);
    assert.match(M.canInstall({ weapon: { name: 'Fist', containerTypes: [] }, mod }).reason, /takes no modifications/);
    assert.equal(M.canInstall({}).ok, false);
});

test('the nested copy is one piece and switched on, the returned one is switched off; the original data is not touched', () => {
    const src = { _id: 'abc', name: 'Custom Grip', type: 'weaponModification', system: { quantity: 3, equipped: false } };
    const n = M.nestedData(src);
    assert.deepEqual([n._id, n.system.quantity, n.system.equipped], [undefined, 1, true]);
    assert.equal(src.system.quantity, 3);
    const r = M.returnedData(n);
    assert.deepEqual([r.system.quantity, r.system.equipped], [1, false]);
});

test('of a stack one piece is used', () => {
    assert.deepEqual([M.quantityAfter(3), M.quantityAfter(1), M.quantityAfter(undefined)], [2, 0, 0]);
});

test('a returned modification goes onto the stack of the same one, else it is a new entry', async () => {
    const { stackFor } = await import('../src/module/rules/weapon-mod-install.mjs');
    const inv = [{ name: 'Custom Grip', type: 'weaponModification' }, { name: 'Lasgun', type: 'weapon' }];
    assert.equal(stackFor(inv, { name: ' custom grip ' }), inv[0]);
    assert.equal(stackFor(inv, { name: 'Red-Dot Laser Sight' }), null);
    assert.equal(stackFor([{ name: 'Custom Grip', type: 'weapon' }], { name: 'Custom Grip' }), null, 'only modifications stack');
});
