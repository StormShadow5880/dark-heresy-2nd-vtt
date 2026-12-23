import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/module/rules/restraints.mjs';
import * as C from '../src/module/rules/explosive-collar.mjs';

test('manacles: hands and feet are separate bonds of one target; a pair holds one limb set; the target must not resist', () => {
    const t = 'Actor.a';
    assert.equal(R.canBind({ limb: 'hands', helpless: true, targetUuid: t }).ok, true);
    assert.match(R.canBind({ limb: 'hands', helpless: false, targetUuid: t }).reason, /must not resist/);
    assert.equal(R.canBind({ limb: 'feet', helpless: true, targetUuid: t, other: [{ limb: 'hands' }] }).ok, true, 'hands and feet separately');
    assert.match(R.canBind({ limb: 'hands', helpless: true, targetUuid: t, other: [{ limb: 'hands' }] }).reason, /already bound/);
    assert.match(R.canBind({ limb: 'hands', helpless: true, targetUuid: t, bond: { limb: 'feet' } }).reason, /already hold/);
    assert.equal(R.canBind({ limb: 'arms', helpless: true, targetUuid: t }).ok, false);
});

test('manacles: 9 damage hold, 10 destroy, damage adds up; zero damage changes nothing', () => {
    const b = R.bondOf({ limb: 'hands', targetUuid: 'A', at: 5 });
    assert.equal(R.damageManacles(b, 9).destroyed, false);
    assert.equal(R.damageManacles(b, 10).destroyed, true);
    const nine = R.damageManacles(b, 9).bond;
    assert.equal(R.damageManacles(nine, 1).destroyed, true);
    assert.equal(R.damageManacles(b, 0).changed, false);
});

test('bonds of a target are derived from the manacles that name it', () => {
    const items = [{ uuid: 'i1', bond: { limb: 'hands', targetUuid: 'A', by: 'X', damage: 3 } }, { uuid: 'i2', bond: { limb: 'feet', targetUuid: 'B' } }, { uuid: 'i3', bond: null }];
    assert.deepEqual(R.bondsOn(items, 'A'), [{ itemUuid: 'i1', limb: 'hands', by: 'X', damage: 3 }]);
    assert.deepEqual(R.bondsOn(items, 'C'), []);
    assert.deepEqual(R.ESCAPES.map((e) => e.skill), ['security', 'athletics', 'security']);
});

test('collar: fitting needs one free detonator and a helpless target; a second fit and a used detonator are refused', () => {
    const det = { collarUuid: null, used: false };
    assert.equal(C.canFit({ collar: {}, detonator: det, targetUuid: 'A', helplessMinute: true }).ok, true);
    assert.match(C.canFit({ collar: {}, detonator: det, targetUuid: 'A', helplessMinute: false }).reason, /one minute/);
    assert.match(C.canFit({ collar: {}, detonator: null, targetUuid: 'A', helplessMinute: true }).reason, /No free Remote Detonator/);
    assert.match(C.canFit({ collar: { wornByUuid: 'B' }, detonator: det, targetUuid: 'A', helplessMinute: true }).reason, /already fitted/);
    assert.equal(C.canFit({ collar: {}, detonator: { used: true }, targetUuid: 'A', helplessMinute: true }).ok, false);
});

test('collar: a failed removal never kills by itself, it only asks the GM; a success takes it off', () => {
    assert.deepEqual(C.removalResult({ success: true }), { removed: true, askGM: false });
    assert.deepEqual(C.removalResult({ success: false }), { removed: false, askGM: true });
});

test('detonation: once, only when worn, linked and confirmed; taking it back restores the detonator', () => {
    const collar = { uuid: 'c1', wornByUuid: 'A' };
    const det = { collarUuid: 'c1', used: false };
    assert.equal(C.planDetonation({ collar, detonator: det, confirmed: true }).ok, true);
    assert.match(C.planDetonation({ collar, detonator: det }).reason, /not confirmed/);
    assert.match(C.planDetonation({ collar: { uuid: 'c1' }, detonator: det, confirmed: true }).reason, /not worn/);
    assert.match(C.planDetonation({ collar, detonator: { collarUuid: 'other' }, confirmed: true }).reason, /does not belong/);
    const used = C.usedDetonator(det, { eventId: 'collar:1', at: 9 });
    assert.match(C.planDetonation({ collar, detonator: used, confirmed: true }).reason, /already used/);
    assert.equal(C.restoredDetonator(used).used, false);
});
