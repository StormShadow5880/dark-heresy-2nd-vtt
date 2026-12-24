import test from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { cloneItemData, nestedIds, remap, verifyCopy } from '../src/module/rules/item-copy.mjs';
import { itemTransferFlow } from '../src/module/actions/transfer-flows.mjs';

installI18n('en');

const FLAG = 'dark-heresy-2nd';
const AMMO = 'ammoAmmoAmmo0001';
const MOD = 'modModModMod0002';
const SIGHT = 'sightSightSig003';

const weapon = () => ({
    _id: 'weaponWeapon0001',
    name: 'Lasgun',
    type: 'weapon',
    folder: 'f1',
    ownership: { default: 3 },
    effects: [{ _id: 'eff1', name: 'Bonus', origin: 'Actor.A1.Item.weaponWeapon0001', transfer: true }, { _id: 'eff2', name: 'Blessing', origin: 'Compendium.dark-heresy-2nd.talents.Item.extExtExtExt0009' }],
    system: { equipped: true, quantity: 1, clip: { value: 17, max: 60 }, condition: 'worn', loadedAmmo: AMMO },
    flags: {
        [FLAG]: {
            nested: [
                { _id: AMMO, name: 'Hotshot', type: 'ammunition', system: { quantity: 17 } },
                { _id: MOD, name: 'Suppressor', type: 'weaponModification', system: { enabled: true, mounted: SIGHT }, flags: { [FLAG]: { nested: [{ _id: SIGHT, name: 'Red-Dot', type: 'weaponModification', system: { charge: 4 } }] } } },
            ],
        },
        other: { keep: 'me' },
    },
});

test('the copy has a complete, independent state and new nested ids with following references', () => {
    const source = weapon();
    const { data, idMap } = cloneItemData(source, { quantity: 1, newId: (() => { let n = 0; return () => `newnewnewnew${String(++n).padStart(4, '0')}`; })() });
    assert.equal(data._id, undefined);
    assert.equal(data.folder, undefined);
    assert.deepEqual([data.system.clip.value, data.system.condition, data.flags.other.keep], [17, 'worn', 'me']);
    assert.equal(data.system.equipped, false);
    const ids = nestedIds(data);
    assert.equal(ids.length, 3);
    assert.ok(ids.every((id) => !nestedIds(source).includes(id)), 'every nested item has a new id');
    // internal references follow
    assert.equal(data.system.loadedAmmo, idMap.get(AMMO));
    const mod = data.flags[FLAG].nested[1];
    assert.equal(mod.system.mounted, idMap.get(SIGHT));
    assert.equal(mod.flags[FLAG].nested[0]._id, idMap.get(SIGHT));
    // external references stay, references to the source item itself are cleared
    assert.equal(data.effects[1].origin, 'Compendium.dark-heresy-2nd.talents.Item.extExtExtExt0009');
    assert.equal(data.effects[0].origin, null);
    assert.deepEqual(verifyCopy(source, data, idMap), []);
});

test('changing the copy does not change the original', () => {
    const source = weapon();
    const before = JSON.stringify(source);
    const { data } = cloneItemData(source);
    data.system.clip.value = 0;
    data.flags[FLAG].nested[0].system.quantity = 0;
    data.flags[FLAG].nested[1].flags[FLAG].nested.length = 0;
    assert.equal(JSON.stringify(source), before);
});

test('remap changes only exact ids and Item.<id> parts', () => {
    const map = new Map([['aaaaaaaaaaaaaaaa', 'bbbbbbbbbbbbbbbb']]);
    assert.equal(remap('aaaaaaaaaaaaaaaa', map), 'bbbbbbbbbbbbbbbb');
    assert.equal(remap('Item.aaaaaaaaaaaaaaaa', map), 'Item.bbbbbbbbbbbbbbbb');
    assert.equal(remap('xaaaaaaaaaaaaaaaa', map), 'xaaaaaaaaaaaaaaaa');
    assert.deepEqual(remap({ a: ['aaaaaaaaaaaaaaaa', 5, null] }, map), { a: ['bbbbbbbbbbbbbbbb', 5, null] });
});

test('verifyCopy finds a missing accessory and a changed state', () => {
    const source = weapon();
    const { data, idMap } = cloneItemData(source);
    data.flags[FLAG].nested[1].flags[FLAG].nested = [];
    assert.match(verifyCopy(source, data, idMap)[0], /nested items expected/);
    const { data: d2, idMap: m2 } = cloneItemData(source);
    d2.flags[FLAG].nested[0].system.quantity = 1;
    assert.match(verifyCopy(source, d2, m2).join(), /state differs/);
});

// ---- the flow: the source is removed only after the copy is complete ----

function env({ copy = false, failVerify = false } = {}) {
    const state = { given: 0, taken: 0, undone: 0, claimed: false };
    return {
        state,
        txId: 't1', qty: 1, copy, sameActor: false, itemName: 'Lasgun', fromName: 'A', toName: 'B',
        getItem: () => ({ id: 'w', type: 'weapon', name: 'Lasgun', equipped: false, price: 0, nestedCount: 2, quantity: 1 }),
        receiverItems: () => [],
        claim: async () => !state.claimed && (state.claimed = true),
        release: async () => { state.claimed = false; },
        giveToReceiver: async () => {
            state.given++;
            if (failVerify) throw new Error('The copy is incomplete');
            return async () => { state.undone++; };
        },
        takeFromGiver: async () => { state.taken++; },
        warn: () => {}, tell: async () => {},
    };
}

test('transfer: the source is removed after the complete copy exists', async () => {
    const e = env();
    assert.equal((await itemTransferFlow(e)).status, 'done');
    assert.deepEqual([e.state.given, e.state.taken], [1, 1]);
});

test('transfer: an incomplete copy fails and the source stays', async () => {
    const e = env({ failVerify: true });
    assert.equal((await itemTransferFlow(e)).status, 'failed');
    assert.deepEqual([e.state.taken], [0]);
});

test('copy: the source is never taken', async () => {
    const e = env({ copy: true });
    assert.equal((await itemTransferFlow(e)).status, 'done');
    assert.deepEqual([e.state.given, e.state.taken], [1, 0]);
});

test('a copy never points into a container of the giver (the link is set again when the contents travel with their container)', async () => {
    const { cloneItemData } = await import('../src/module/rules/item-copy.mjs');
    const { data } = cloneItemData({ _id: 'abc', name: 'Rope', type: 'gear', system: { quantity: 2, backpack: { inBackpack: true, stowedIn: 'box1' } } });
    assert.equal(data.system.backpack.stowedIn, '');
    assert.equal(data.system.backpack.inBackpack, false);
});
