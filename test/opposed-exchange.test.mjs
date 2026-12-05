import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as X from '../src/module/rules/opposed-exchange.mjs';

const chk = (total, target) => {
    const success = total === 1 || (total <= target && total !== 100);
    const dos = success ? Math.max(0, Math.floor(target / 10) - Math.floor(total / 10)) : 0;
    const dof = success ? 0 : Math.max(0, Math.floor(total / 10) - Math.floor(target / 10));
    return { total, target, success, dos, dof, ruleDos: success ? dos + 1 : 0, ruleDof: success ? 0 : dof + 1 };
};
const side = (name, target, bonus, extra = {}) => ({ uuid: `Actor.${name}`, name, label: 'WP', target, bonus, ...extra });
const make = (o = {}) => X.createExchange({ id: 'x', kind: 'Opposed', title: 'Test', initiator: side('A', 50, 5), opponent: side('B', 50, 5), ...o });
const user = (id, isGM = false) => ({ id, isGM });
const owners = { initiator: ['ua'], opponent: ['ub'] };
const go = (ex, s, total, target = 50) => X.applyRoll(ex, s, X.rollRecord(chk(total, target), { target }), 1);
const conf = (ex, s) => X.applyConfirm(ex, s, 1);
const play = (a, b, o = {}) => conf(go(conf(go(make(o), 'initiator', a), 'initiator'), 'opponent', b), 'opponent');

test('order: initiator rolls first, then the opponent; no roll twice', () => {
    let ex = make();
    assert.equal(X.can(ex, { action: 'roll', side: 'opponent', user: user('ub'), ownerIds: owners }).ok, false);
    assert.equal(X.can(ex, { action: 'roll', side: 'initiator', user: user('ua'), ownerIds: owners }).ok, true);
    ex = go(ex, 'initiator', 30);
    assert.equal(X.can(ex, { action: 'roll', side: 'initiator', user: user('ua'), ownerIds: owners }).ok, false);
    assert.equal(X.can(ex, { action: 'roll', side: 'opponent', user: user('ub'), ownerIds: owners }).ok, false, 'not before the initiator confirmed');
    ex = conf(ex, 'initiator');
    assert.equal(X.can(ex, { action: 'roll', side: 'opponent', user: user('ub'), ownerIds: owners }).ok, true);
    assert.equal(X.statusOf(ex), 'awaiting-roll');
});
test('permissions: owner, GM, stranger', () => {
    const ex = make();
    assert.equal(X.can(ex, { action: 'roll', side: 'initiator', user: user('ub'), ownerIds: owners }).ok, false);
    assert.equal(X.can(ex, { action: 'roll', side: 'initiator', user: user('gm', true), ownerIds: owners }).ok, true);
    assert.equal(X.can(ex, { action: 'gm', user: user('ua'), decision: 'void' }).ok, false);
});
test('general rules: one success, degrees, bonus, roll', () => {
    assert.deepEqual([X.evaluate(play(30, 80)).winner, X.evaluate(play(30, 80)).reason], ['initiator', 'only-success']);
    assert.equal(X.evaluate(play(80, 30)).winner, 'opponent');
    assert.equal(X.evaluate(play(10, 30)).winner, 'initiator', 'more degrees');
    const bonus = X.createExchange({ id: 'x', kind: 'o', title: 't', initiator: side('A', 50, 6), opponent: side('B', 50, 5) });
    const b = conf(go(conf(go(bonus, 'initiator', 31), 'initiator'), 'opponent', 32), 'opponent');
    assert.deepEqual([X.evaluate(b).winner, X.evaluate(b).reason], ['initiator', 'bonus']);
    assert.deepEqual([X.evaluate(play(21, 22)).winner, X.evaluate(play(21, 22)).reason], ['initiator', 'roll']);
});
test('both fail and complete tie ask the GM; nothing is decided silently', () => {
    const f = play(90, 80);
    assert.equal(X.statusOf(f), 'awaiting-gm');
    assert.deepEqual(X.gmOptions(f).map((o) => o.id), ['void', 'reroll']);
    const t = play(22, 22);
    assert.equal(X.statusOf(t), 'awaiting-gm');
    assert.deepEqual(X.gmOptions(t).map((o) => o.id), ['void', 'reroll', 'initiator', 'opponent']);
    assert.equal(X.can(f, { action: 'gm', user: user('ua'), decision: 'void' }).ok, false);
    assert.equal(X.can(f, { action: 'gm', user: user('gm', true), decision: 'initiator' }).ok, false, 'a winner only for a complete tie');
});
test('GM: no result, winner, both roll again keeps the old rolls', () => {
    const f = play(90, 80);
    assert.equal(X.statusOf(X.applyGm(f, 'void')), 'void');
    const again = X.applyGm(f, 'reroll');
    assert.equal(again.round, 2);
    assert.equal(X.statusOf(again), 'awaiting-roll');
    assert.equal(again.sides.initiator.rolls.length, 1, 'the first roll stays');
    assert.equal(X.validRoll(again, 'initiator'), null, 'but is not valid any more');
    const t = X.applyGm(play(22, 22), 'opponent');
    assert.deepEqual([X.statusOf(t), X.evaluate(t).winner, X.evaluate(t).reason], ['done', 'opponent', 'gm']);
});
test('preset roll (power test) is confirmed, cannot be re-rolled here, no re-roll for both', () => {
    const ex = X.createExchange({ id: 'x', kind: 'Psychic Power', title: 'Dominate', initiator: side('A', 50, 5, { check: chk(30, 50) }), opponent: side('B', 50, 5) });
    assert.equal(X.nextStep(ex).side, 'opponent');
    assert.equal(X.validRoll(ex, 'initiator').source, 'preset');
    const rolled = go(ex, 'opponent', 90);
    assert.equal(X.can(rolled, { action: 'fate', side: 'initiator', user: user('gm', true), fate: 3 }).ok, false);
    const both = conf(go(X.createExchange({ id: 'y', kind: 'p', title: 'p', initiator: side('A', 50, 5, { check: chk(90, 50) }), opponent: side('B', 50, 5) }), 'opponent', 80), 'opponent');
    assert.deepEqual(X.gmOptions(both).map((o) => o.id), ['void']);
});
test('fate re-roll: needs a point, keeps both rolls, last one is valid, not after the confirmation', () => {
    let ex = conf(go(make(), 'initiator', 30), 'initiator');
    ex = go(ex, 'opponent', 90);
    assert.equal(X.can(ex, { action: 'fate', side: 'opponent', user: user('ub'), ownerIds: owners, fate: 0 }).ok, false);
    assert.equal(X.can(ex, { action: 'fate', side: 'opponent', user: user('ub'), ownerIds: owners, fate: 1 }).ok, true);
    ex = X.applyRoll(ex, 'opponent', X.rollRecord(chk(10, 50), { target: 50 }), 2, 'fate');
    assert.equal(X.validRoll(ex, 'opponent').total, 10);
    const view = X.exchangeView(ex).sides[1];
    assert.equal(view.earlier.length, 1);
    assert.equal(view.earlier[0].total, 90);
    ex = conf(ex, 'opponent');
    assert.equal(X.can(ex, { action: 'fate', side: 'opponent', user: user('ub'), ownerIds: owners, fate: 1 }).ok, false, 'finished');
    assert.equal(X.can(ex, { action: 'confirm', side: 'opponent', user: user('ub'), ownerIds: owners }).ok, false);
});
test('action variant: target wins ties, a failed test never wins', () => {
    const w = (a, b) => X.evaluate(play(a, b, { variant: 'action' })).winner;
    assert.equal(w(30, 80), 'initiator');
    assert.equal(w(30, 30), 'opponent');
    assert.equal(w(10, 30), 'initiator');
    assert.equal(w(80, 90), 'opponent');
    assert.equal(X.statusOf(play(80, 90, { variant: 'action' })), 'done');
});
test('the variant stays the one stored at the start', () => {
    const ex = make({ variant: 'action' });
    assert.equal(X.exchangeView(ex).variantText, X.VARIANT_TEXT.action);
    assert.equal(X.createExchange({ id: 'z', kind: 'k', title: 't', variant: 'nonsense', initiator: side('A', 1, 0), opponent: side('B', 1, 0) }).variant, 'dh2');
});
test('timeouts: only after the limit, per step', () => {
    const ex = make();
    assert.equal(X.timeoutStep(ex, 1000), null);
    assert.deepEqual(X.timeoutStep(ex, X.TIMEOUT.roll), { side: 'initiator', what: 'roll' });
    const rolled = go(ex, 'initiator', 30);
    assert.deepEqual(X.timeoutStep(rolled, 1 + X.TIMEOUT.confirm), { side: 'initiator', what: 'confirm' });
    assert.equal(X.timeoutStep(play(90, 80), 1e9), null, 'the GM decision never times out');
});
test('view: status, winner, consequence, details, narrow data', () => {
    const ex = play(30, 80, { consequence: { win: 'The power takes effect.', lose: 'The power is resisted.' } });
    const v = X.exchangeView(ex);
    assert.equal(v.status, 'done');
    assert.equal(v.result.winnerName, 'A');
    assert.equal(v.consequenceText, 'The power takes effect.');
    assert.equal(v.sides[0].winner, true);
    assert.ok(v.details.some((d) => /Rule:/.test(d)));
    assert.equal(X.exchangeView(make()).statusText, 'The dice are waiting');
    assert.equal(X.exchangeView(X.applyGm(play(90, 80), 'void')).result.void, true);
});
test('applied consequence is stored once', () => {
    const ex = X.applyApplied(play(30, 80, { consequence: { win: 'a', lose: 'b' } }), 5);
    assert.equal(ex.consequence.applied, true);
    assert.equal(ex.consequence.pending, false);
});
