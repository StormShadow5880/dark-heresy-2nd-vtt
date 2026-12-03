import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
import { createExchange, statusOf, validRoll, applyConfirm, applyRoll, rollRecord } from '../src/module/rules/opposed-exchange.mjs';

let notes;
let rolls;
let spends;
let message;
let handler;
let mod;

const check = (total) => ({ roll: { total, toJSON: () => ({ total }) }, target: 50, success: total <= 50, dos: total <= 50 ? Math.floor(50 / 10) - Math.floor(total / 10) : 0, dof: total > 50 ? Math.floor(total / 10) - 5 : 0, ruleDos: 1, ruleDof: 0 });
const actor = (id, owners, fate = 2) => ({
    uuid: `Actor.${id}`, name: id, system: { fate: { value: fate } },
    testUserPermission: (u) => owners.includes(u.id),
    rollCheck: async () => { rolls.push(id); return check(30); },
    spendFate: async () => { spends.push(id); return { ok: fate >= 1 }; },
});

beforeEach(async () => {
    notes = installFoundryStubs();
    rolls = [];
    spends = [];
    const users = [{ id: 'gm1', isGM: true, active: true }, { id: 'gm2', isGM: true, active: true }, { id: 'ua', isGM: false, active: true }, { id: 'ub', isGM: false, active: true }, { id: 'uc', isGM: false, active: true }];
    users.get = (id) => users.find((u) => u.id === id);
    const actors = { 'Actor.A': actor('A', ['ua']), 'Actor.B': actor('B', ['ub']) };
    globalThis.fromUuid = async (uuid) => actors[uuid];
    globalThis.game.users = Object.assign(users, { activeGM: users[0] });
    globalThis.game.user = users[0];
    globalThis.foundry.applications.handlebars = { renderTemplate: async () => '<div/>' };
    globalThis.game.socket = { on: (_, fn) => { handler = fn; }, emit: () => {} };
    const ex = createExchange({ id: 'x1', kind: 'Opposed Test', title: 't', initiator: { uuid: 'Actor.A', name: 'A', label: 'S', target: 50, bonus: 5 }, opponent: { uuid: 'Actor.B', name: 'B', label: 'S', target: 50, bonus: 5 }, consequence: { win: 'w', lose: 'l' }, now: Date.now() });
    let flag = ex;
    message = { id: 'm1', getFlag: () => structuredClone(flag), update: async (data) => { flag = data['flags.dark-heresy-2nd.exchange']; }, current: () => flag };
    globalThis.game.messages = { get: () => message };
    mod = await import('../src/module/actions/opposed-exchange.mjs');
});

const req = (o) => mod.processExchangeRequest({ messageId: 'm1', ...o });

test('double click: the second request carries the old revision and is dropped', async () => {
    const rev = message.current().rev;
    await req({ act: 'roll', side: 'initiator', userId: 'ua', rev });
    await req({ act: 'roll', side: 'initiator', userId: 'ua', rev });
    assert.deepEqual(rolls, ['A']);
});
test('a stranger and the wrong side are refused, nothing is rolled', async () => {
    await req({ act: 'roll', side: 'initiator', userId: 'uc', rev: 0 });
    await req({ act: 'roll', side: 'initiator', userId: 'ub', rev: 0 });
    assert.deepEqual(rolls, []);
    assert.equal(message.current().sides.initiator.rolls.length, 0);
});
test('the GM can act for a player character; the opponent only after the initiator confirmed', async () => {
    await req({ act: 'roll', side: 'opponent', userId: 'ub', rev: 0 });
    assert.deepEqual(rolls, []);
    await req({ act: 'roll', side: 'initiator', userId: 'gm1', rev: 0 });
    await req({ act: 'confirm', side: 'initiator', userId: 'ua', rev: 1 });
    await req({ act: 'roll', side: 'opponent', userId: 'ub', rev: 2 });
    assert.deepEqual(rolls, ['A', 'B']);
});
test('fate: one point per request, repeated request is dropped, refused without a point', async () => {
    await req({ act: 'roll', side: 'initiator', userId: 'ua', rev: 0 });
    await req({ act: 'fate', side: 'initiator', userId: 'ua', rev: 1 });
    await req({ act: 'fate', side: 'initiator', userId: 'ua', rev: 1 });
    assert.deepEqual(spends, ['A']);
    assert.equal(message.current().sides.initiator.rolls.length, 2);
    assert.equal(validRoll(message.current(), 'initiator').source, 'fate');
});
test('after the confirmation no re-roll changes the result', async () => {
    await req({ act: 'roll', side: 'initiator', userId: 'ua', rev: 0 });
    await req({ act: 'confirm', side: 'initiator', userId: 'ua', rev: 1 });
    await req({ act: 'fate', side: 'initiator', userId: 'ua', rev: 2 });
    assert.deepEqual(spends, []);
    assert.equal(message.current().sides.initiator.rolls.length, 1);
});
test('only the GM decides; the decision is applied once', async () => {
    let ex = message.current();
    ex = applyConfirm(applyRoll(applyConfirm(applyRoll(ex, 'initiator', rollRecord(check(90), { target: 50 })), 'initiator'), 'opponent', rollRecord(check(80), { target: 50 })), 'opponent');
    message.update({ 'flags.dark-heresy-2nd.exchange': ex });
    assert.equal(statusOf(message.current()), 'awaiting-gm');
    await req({ act: 'gm', userId: 'ua', decision: 'void', rev: ex.rev });
    assert.equal(statusOf(message.current()), 'awaiting-gm');
    await req({ act: 'gm', userId: 'gm1', decision: 'void', rev: ex.rev });
    await req({ act: 'gm', userId: 'gm1', decision: 'reroll', rev: ex.rev });
    assert.equal(statusOf(message.current()), 'void', 'the late second decision is dropped');
});
test('timeouts act only after the limit (clock of the authoritative side)', async () => {
    await req({ act: 'timeout', userId: 'ua' });
    assert.deepEqual(rolls, []);
    const ex = message.current();
    ex.updatedAt = Date.now() - 100000;
    message.update({ 'flags.dark-heresy-2nd.exchange': ex });
    await req({ act: 'timeout', userId: 'ua' });
    await req({ act: 'timeout', userId: 'ua' });
    assert.deepEqual(rolls, ['A'], 'one step only; the second call finds a fresh clock');
});
test('applied consequence: once, only for the initiator side or GM', async () => {
    await req({ act: 'applied', userId: 'uc' });
    assert.equal(message.current().consequence.applied, false);
    await req({ act: 'applied', userId: 'ua' });
    const rev = message.current().rev;
    await req({ act: 'applied', userId: 'ua' });
    assert.equal(message.current().rev, rev);
    assert.equal(message.current().consequence.applied, true);
});
test('reload: the stored exchange continues with the stored rule variant', async () => {
    const stored = JSON.parse(JSON.stringify(message.current()));
    stored.variant = 'action';
    message.update({ 'flags.dark-heresy-2nd.exchange': stored });
    await req({ act: 'roll', side: 'initiator', userId: 'ua', rev: 0 });
    assert.equal(message.current().variant, 'action');
    assert.equal(message.current().sides.initiator.rolls.length, 1);
});
test('only the active GM client handles socket messages (two GM clients never both roll)', async () => {
    mod.registerExchangeSocket();
    const data = { type: 'exchange', messageId: 'm1', act: 'roll', side: 'initiator', userId: 'ua', rev: 0 };
    globalThis.game.user = globalThis.game.users[1];
    handler(data);
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(rolls, [], 'gm2 is not the active GM');
    globalThis.game.user = globalThis.game.users[0];
    handler(data);
    handler(data);
    await new Promise((r) => setTimeout(r, 40));
    assert.deepEqual(rolls, ['A'], 'the repeated message is dropped by its revision');
});
