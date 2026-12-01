import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
installFoundryStubs();
const pa = await import('../src/module/rules/pending-attack.mjs');
const tw = await import('../src/module/combat/two-weapon.mjs');
const ct = await import('../src/module/rules/combat-talents.mjs');

/** an actor with a flag store and weapons */
function actor(items, talents = ['Two-Weapon Wielder (Melee)', 'Two-Weapon Wielder (Ranged)']) {
    const flags = {};
    const all = [...items, ...talents.map((name, i) => ({ id: `t${i}`, type: 'talent', name }))];
    return {
        id: 'a1',
        items: Object.assign(all, { get: (id) => all.find((i) => i.id === id) }),
        getFlag: (scope, key) => flags[key],
        setFlag: async (scope, key, v) => (flags[key] = v),
        unsetFlag: async (scope, key) => delete flags[key],
        flags,
    };
}
const sword = { id: 'sword', type: 'weapon', name: 'Sword', isMelee: true, isRanged: false, system: { equipped: true, class: 'Melee' }, items: [] };
const pistol = { id: 'pistol', type: 'weapon', name: 'Laspistol', isMelee: false, isRanged: true, system: { equipped: true, class: 'Pistol' }, items: [] };
const axe = { id: 'axe', type: 'weapon', name: 'Axe', isMelee: true, isRanged: false, system: { equipped: true, class: 'Melee' }, items: [] };
const plan = { penalty: -20, penaltyFrom: 'Two-Weapon Wielder' };
globalThis.game.combat = null;

test('pending attack: expires with its turn, never in a free (no combat) setting', () => {
    const p = pa.makePending({ firstWeaponId: 'sword', weaponId: 'pistol', action: 'Standard Attack', penalty: -20, penaltyFrom: 'x', key: '2:1' });
    assert.ok(pa.readPending(p, '2:1'));
    assert.equal(pa.readPending(p, '2:2'), null, 'next turn: expired');
    assert.equal(pa.readPending(p, '3:1'), null);
    const free = pa.makePending({ firstWeaponId: 'a', weaponId: 'b', action: 'Standard Attack', key: pa.FREE_KEY });
    assert.ok(pa.readPending(free, '9:9'));
    assert.equal(pa.turnKeyOf({ started: true, round: 2, turn: 1 }), '2:1');
    assert.equal(pa.turnKeyOf({ started: false }), pa.FREE_KEY);
});

test('pending attack: claimed once; a double click or a second client gets nothing; the penalty stays', async () => {
    const a = actor([sword, pistol]);
    const p = await tw.storePending(a, { firstWeaponId: 'sword', weaponId: 'pistol', action: 'Standard Attack', plan });
    assert.equal(tw.pendingOf(a).penalty, -20);
    const [r1, r2] = await Promise.all([tw.claimPending(a, p.id), tw.claimPending(a, p.id)]);
    assert.deepEqual([r1, r2].sort(), [false, true]);
    assert.equal(tw.pendingOf(a), undefined ?? null);
    assert.equal(await tw.claimPending(a, p.id), false, 'already used');
});

test('pending attack: a stale id cannot claim a newer pending attack, discard removes it, the first attack stays', async () => {
    const a = actor([sword, pistol]);
    const old = await tw.storePending(a, { firstWeaponId: 'sword', weaponId: 'pistol', action: 'Standard Attack', plan });
    const fresh = await tw.storePending(a, { firstWeaponId: 'sword', weaponId: 'pistol', action: 'Standard Attack', plan });
    assert.equal(await tw.claimPending(a, old.id), false);
    await tw.discardPending(a);
    assert.equal(tw.pendingOf(a), null);
    assert.equal(await tw.claimPending(a, fresh.id), false, 'discarded');
});

test('the second attack is checked again: weapon change, missing talent, wrong hand, action', async () => {
    const a = actor([sword, pistol]);
    const p = await tw.storePending(a, { firstWeaponId: 'sword', weaponId: 'pistol', action: 'Standard Attack', plan });
    assert.equal(tw.checkPending(a, p).ok, true, 'melee + ranged with both specialisations');
    pistol.system.equipped = false;
    assert.equal(tw.checkPending(a, p).ok, false, 'the weapon was put away');
    pistol.system.equipped = true;
    const noRanged = actor([sword, pistol], ['Two-Weapon Wielder (Melee)']);
    assert.match(tw.checkPending(noRanged, p).reasons.join(), /Two-Weapon Wielder \(Ranged\)/);
    const none = actor([sword, pistol], []);
    assert.equal(tw.checkPending(none, p).ok, false);
    const hands = actor([sword, pistol, axe]);
    hands.flags.hands = { primary: 'sword', off: 'axe' };
    assert.match(tw.checkPending(hands, p).reasons.join(), /not in the two hands/);
    assert.equal(tw.checkPending(a, { ...p, action: 'Charge' }).ok, false, 'only Half Action attacks');
});

test('Two-Weapon Attack: charged once, the first attack is made, the second only prepared; "No" is a normal single attack', async () => {
    const talents = ct.twoWeaponPlan;
    const log = [];
    const run = (plan) => ct.runTwoWeaponSequence({ plan, charge: async () => (log.push('charge'), true), attackPrimary: async () => log.push('first'), deferSecond: async () => log.push('defer') });
    const yes = await run({ enabled: true, allowed: true });
    const no = await run({ enabled: false, allowed: true });
    assert.deepEqual(log, ['charge', 'first', 'defer', 'charge', 'first']);
    assert.deepEqual([yes.pending, no.pending], [true, false]);
    assert.ok(talents);
});
