import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
installFoundryStubs();
const { resolveHands, otherHand } = await import('../src/module/rules/hands.mjs');
const { chargeAccount, attackUsed, readAccount } = await import('../src/module/rules/action-account.mjs');

const w = (id, oneHanded = true, equipped = true) => ({ id, name: id, equipped, oneHanded });

test('hands: one weapon per hand, two-handed weapons occupy both', () => {
    const ws = [w('sword'), w('pistol'), w('axe', false)];
    assert.deepEqual(resolveHands({ primary: 'sword', off: 'pistol' }, ws), { primary: 'sword', off: 'pistol', notes: [] });
    const two = resolveHands({ primary: 'axe', off: 'pistol' }, ws);
    assert.equal(two.primary, 'axe');
    assert.equal(two.off, null);
    assert.equal(two.notes.length, 1);
    assert.equal(resolveHands({ primary: 'sword', off: 'axe' }, ws).off, null);
    assert.equal(resolveHands({ primary: 'sword', off: 'sword' }, ws).off, null);
    assert.equal(resolveHands({ primary: 'sword', off: 'gone' }, ws).off, null);
    assert.equal(resolveHands({ primary: 'sword', off: 'pistol' }, [w('sword'), w('pistol', true, false)]).off, null, 'not equipped any more');
});

test('hands: the second weapon is the one in the other hand', () => {
    const r = { primary: 'sword', off: 'pistol', notes: [] };
    assert.equal(otherHand(r, 'sword'), 'pistol');
    assert.equal(otherHand(r, 'pistol'), 'sword');
    assert.equal(otherHand(r, 'knife'), null);
    assert.equal(otherHand({ primary: 'sword', off: null }, 'sword'), null);
});

test('action account: one Attack action per turn; a two-weapon attack is ONE Attack and ONE Half Action', () => {
    let acct = readAccount(null, '1:0');
    assert.equal(attackUsed(acct), false);
    acct = chargeAccount(acct, { name: 'Two-Weapon Attack (Standard Attack + Standard Attack)', cost: 1, attack: true });
    assert.equal(acct.spent, 1);
    assert.equal(attackUsed(acct), true, 'a further Attack action is flagged');
    const after = chargeAccount(acct, { name: 'Move', cost: 1 });
    assert.equal(after.spent, 2, 'the other Half Action stays free for movement or aiming');
    assert.equal(attackUsed(readAccount({ key: '1:0', spent: 0, log: [{ name: 'Move', cost: 1 }] }, '1:0')), false);
});
