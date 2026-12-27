import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../src/module/rules/market/orders.mjs';
import * as J from '../src/module/rules/market/txn-journal.mjs';

const req = (over = {}) => ({ orderId: 'o1', actorId: 'A', userId: 'U', marketId: 'L1', marketGeneration: 'V1', itemUuid: 'Compendium.x.Item.1', quality: 'good', quantity: 1, quotedPrice: 1000, createdAt: 5, ...over });
const fact = (over = {}) => ({ itemOk: true, qualityOk: true, tradable: true, rowStatus: 'found', unit: 1000, stockKey: 'k1', stock: 1, balance: 5000, market: { locationId: 'L1', visitId: 'V1' }, ...over });
const wrap = (r, status = 'open') => ({ request: O.cleanRequest(r), record: { status } });
const run = (list, facts) => O.analyse(list.map((x) => (x.request ? x : wrap(x))), new Map(Object.entries(facts)));

test('a request is cleaned: no price, right or status of the client is taken over', () => {
    const c = O.cleanRequest({ ...req(), status: 'delivered', price: 1, actorUuid: 'x', system: { price: 0 }, flags: {} });
    assert.deepEqual(Object.keys(c).sort(), ['actorId', 'createdAt', 'itemUuid', 'marketGeneration', 'marketId', 'name', 'orderId', 'profile', 'quality', 'quantity', 'quotedPrice', 'schemaVersion', 'type', 'userId', 'withdrawn']);
    assert.equal(c.status, undefined);
    for (const bad of [{ quantity: 0 }, { quantity: -1 }, { quantity: 1.5 }, { quantity: 1e12 }, { quantity: '2' }, { quality: 'legendary' }, { itemUuid: '' }, { orderId: null }]) assert.equal(O.cleanRequest({ ...req(), ...bad }), null, JSON.stringify(bad));
    assert.equal(O.cleanRequest({ ...req(), quotedPrice: -5 }).quotedPrice, null);
    assert.equal(O.cleanRequest(null), null);
});

test('the same order id is kept once; the number of open requests per character is limited', () => {
    let r = O.addRequest([], req());
    assert.equal(r.ok, true);
    assert.equal(O.addRequest(r.list, req()).repeated, true);
    assert.equal(O.addRequest(r.list, req({ orderId: 'o2' }), { maxOpen: 1 }).reason, 'full');
    assert.equal(O.addRequest(r.list, { nonsense: 1 }).reason, 'invalid');
});

test('the budget: balance minus the open orders (a helper, no lock)', () => {
    const list = O.readRequests([req(), req({ orderId: 'o2', quotedPrice: 150, quantity: 2 }), req({ orderId: 'o3', withdrawn: true })]);
    assert.deepEqual(O.budget(2000, list), { reserved: 1300, free: 700, count: 2 });
    assert.equal(O.budget(100, list, (r) => (r.orderId === 'o1' ? 'delivered' : 'open')).reserved, 300);
});

test('a plain order is valid; nothing is booked by analysing', () => {
    const a = run([req()], { o1: fact() });
    assert.deepEqual([a.get('o1').verdict, a.get('o1').total], ['valid', 1000]);
});

test('two orders on one piece of stock are both conflicts, whatever the order of arrival or the client time', () => {
    const a = run([req({ orderId: 'f', actorId: 'F', createdAt: 1 }), req({ orderId: 'e', actorId: 'E', createdAt: 99 })], { f: fact({ stockKey: 'sword|good' }), e: fact({ stockKey: 'sword|good' }) });
    assert.deepEqual([a.get('f').verdict, a.get('f').reasons, a.get('e').verdict], ['conflict', ['stockCompetition'], 'conflict']);
    assert.equal(O.batchPlan(a).count, 0, 'run-all skips conflicts');
    const ok = run([req({ orderId: 'f' }), req({ orderId: 'e' })], { f: fact({ stock: 2 }), e: fact({ stock: 2 }) });
    assert.equal(O.batchPlan(ok).count, 2);
    assert.equal(O.batchPlan(ok).total, 2000);
    const unlimited = run([req({ orderId: 'f' }), req({ orderId: 'e' })], { f: fact({ stock: null }), e: fact({ stock: null }) });
    assert.equal(O.batchPlan(unlimited).count, 2);
});

test('several orders of one character on one balance are conflicts; one order without funds too', () => {
    const a = run([req({ orderId: 'a' }), req({ orderId: 'b' })], { a: fact({ balance: 1500, stock: null }), b: fact({ balance: 1500, stock: null }) });
    assert.deepEqual([a.get('a').reasons, a.get('b').reasons], [['sharedFunds'], ['sharedFunds']]);
    assert.deepEqual(run([req()], { o1: fact({ balance: 10 }) }).get('o1').reasons, ['funds']);
});

test('changed price needs the player again; changed market and stock are flagged; withdrawn is cancelled', () => {
    assert.equal(run([req()], { o1: fact({ unit: 1200 }) }).get('o1').verdict, 'priceChanged');
    const m = run([req()], { o1: fact({ market: { locationId: 'L2', visitId: 'V1' } }) }).get('o1');
    assert.deepEqual([m.verdict, m.reasons], ['conflict', ['marketChanged']]);
    assert.deepEqual(run([req()], { o1: fact({ market: { locationId: 'L1', visitId: 'V7' } }) }).get('o1').reasons, ['marketChanged']);
    assert.deepEqual(run([req({ quantity: 3 })], { o1: fact({ stock: 2 }) }).get('o1').reasons, ['stock']);
    assert.equal(run([req({ withdrawn: true })], { o1: fact() }).get('o1').verdict, 'cancelled');
});

test('removed items, forbidden qualities, locked goods, approvals and requisitions', () => {
    const v = (f) => run([req()], { o1: fact(f) }).get('o1');
    assert.deepEqual([v({ itemOk: false }).verdict, v({ itemOk: false }).reasons], ['conflict', ['itemMissing']]);
    assert.deepEqual(v({ qualityOk: false }).reasons, ['quality']);
    assert.deepEqual(v({ tradable: false }).reasons, ['notTradable']);
    assert.equal(v({ rowStatus: 'approval' }).verdict, 'approval');
    assert.equal(v({ rowStatus: 'outOfStock', requisition: true }).verdict, 'requisition');
    assert.deepEqual(v({ rowStatus: 'outOfStock' }).reasons, ['unavailable']);
    assert.equal(run([req()], {}).get('o1').verdict, 'conflict');
});

test('finished orders are not analysed again (an old order cannot be delivered twice)', () => {
    const a = O.analyse([{ request: O.cleanRequest(req()), record: { status: 'delivered' } }], new Map([['o1', fact()]]));
    assert.equal(a.size, 0);
});

test('retention: finished records after 30 / 7 days, open and conflicting ones never', () => {
    const DAY = 86400000;
    const now = 100 * DAY;
    const rec = { a: { status: 'delivered', finishedAt: now - 31 * DAY }, b: { status: 'delivered', finishedAt: now - 29 * DAY }, c: { status: 'cancelled', finishedAt: now - 8 * DAY }, d: { status: 'open' }, e: { status: 'conflict', finishedAt: 0 }, f: { status: 'rejected', finishedAt: now - 40 * DAY } };
    assert.deepEqual(O.prunable(rec, now).sort(), ['a', 'c', 'f']);
});

/* ------------------------------ journal ------------------------------ */

test('journal: steps are logged in order and a finished record never changes again', () => {
    let r = J.begin({ id: 't1', actorId: 'A', total: 100, at: 1 });
    r = J.move(r, 'validating', { at: 2 });
    r = J.move(r, 'prepared', { at: 3 });
    r = J.applied(r, 'stock', { at: 4 });
    r = J.applied(r, 'debit', { at: 5 });
    r = J.applied(r, 'inventory', { at: 6, data: { createdIds: ['i1'] } });
    assert.deepEqual([r.state, r.applied, r.data.createdIds], ['inventoryApplied', ['stock', 'debit', 'inventory'], ['i1']]);
    assert.equal(J.applied(r, 'debit').applied.length, 3, 'a write is logged once');
    r = J.move(r, 'committed', { at: 7 });
    assert.deepEqual([r.finishedAt, J.move(r, 'rollbackPending').state, J.applied(r, 'stock').state], [7, 'committed', 'committed']);
    assert.equal(J.move(r, 'nonsense').state, 'committed');
});

test('journal recovery: only what was logged is undone, in reverse; unclear states go to a human', () => {
    const rec = (applied, data = {}, state = 'debitApplied') => ({ ...J.begin({ id: 't', actorId: 'A' }), state, applied, data });
    assert.deepEqual(J.recoveryPlan(rec([], {}, 'validating')), { action: 'rollback', undo: [], why: 'nothing was written' });
    assert.deepEqual(J.recoveryPlan(rec(['stock', 'debit']), { debitBooked: true }).undo, ['debit', 'stock']);
    assert.equal(J.recoveryPlan(rec(['stock', 'debit']), { debitBooked: false }).action, 'manual');
    const full = rec(['stock', 'debit', 'inventory'], { createdIds: ['i1', 'i2'] }, 'inventoryApplied');
    assert.equal(J.recoveryPlan(full, { debitBooked: true, createdPresent: 2 }).action, 'commit');
    assert.equal(J.recoveryPlan(full, { debitBooked: true, createdPresent: 1 }).action, 'manual', 'an item is gone: nobody repairs this blind');
    assert.equal(J.recoveryPlan(rec(['stock', 'debit', 'inventory'], { createdIds: ['i1'] }), { debitBooked: true, createdPresent: 1 }).action, 'commit');
    const partial = rec(['stock', 'debit', 'inventory'].slice(0, 2).concat([]), { createdIds: ['i1'] });
    assert.equal(J.recoveryPlan({ ...partial, applied: ['debit', 'inventory'] }, { debitBooked: true, createdPresent: 0 }).action, 'manual');
    assert.equal(J.recoveryPlan(J.move(J.begin({ id: 'x', actorId: 'A' }), 'committed')).action, 'none');
    assert.equal(J.recoveryPlan({ ...rec([]), state: 'manualReview' }).action, 'manual');
});

test('journal: unfinished records are listed, only finished old ones can be pruned', () => {
    const DAY = 86400000;
    const a = J.move(J.begin({ id: 'a', actorId: 'A', at: 0 }), 'committed', { at: 0 });
    const b = J.begin({ id: 'b', actorId: 'A', at: 0 });
    const c = J.move(J.begin({ id: 'c', actorId: 'A', at: 0 }), 'manualReview', { at: 0 });
    const journal = { a, b, c };
    assert.deepEqual(J.unfinished(journal).map((r) => r.id).sort(), ['b', 'c']);
    assert.deepEqual(J.prunable(journal, 40 * DAY), ['a']);
});

test('reversal: only a committed purchase whose items and Solar entry are still there', () => {
    const committed = { ...J.move(J.begin({ id: 't', actorId: 'A', at: 0 }), 'prepared'), state: 'committed', kind: 'purchase', applied: ['stock', 'debit', 'inventory'], data: { createdIds: ['i1', 'i2'] }, finishedAt: 5 };
    assert.deepEqual(J.canReverse(committed, { createdPresent: 2, debitBooked: true }), { ok: true, reasons: [] });
    assert.deepEqual(J.canReverse(committed, { createdPresent: 1, debitBooked: true }).reasons, ['itemsChanged']);
    assert.deepEqual(J.canReverse(committed, { createdPresent: 2, debitBooked: false }).reasons, ['solarMissing']);
    assert.deepEqual(J.canReverse({ ...committed, state: 'manualReview' }, { createdPresent: 2, debitBooked: true }).reasons, ['notCommitted']);
    const done = J.markReversed(committed, { at: 9, note: 'GM' });
    assert.deepEqual([done.state, done.reversed, J.canReverse(done, { createdPresent: 2, debitBooked: true }).ok], ['rolledBack', true, false]);
    assert.equal(J.canReverse(null, {}).ok, false);
});

test('migration of the old waiting orders: one unbinding order per line, once, quality kept', () => {
    const queue = [{ orderId: 'q1', userId: 'U', at: 5, lines: [{ key: 'u1', name: 'Sword', qty: 2, quality: 'good' }, { key: 'u2', name: 'Pistol', qty: 1 }, { key: '', qty: 1 }] }];
    const m = O.migrateQueue(queue, [], { marketId: 'L1', marketGeneration: 'V1' });
    assert.deepEqual([m.migrated, m.skipped, m.requests.map((r) => r.quality), m.requests.map((r) => r.quantity)], [2, 1, ['good', 'common'], [2, 1]]);
    assert.ok(m.requests.every((r) => r.quotedPrice === null && r.marketId === 'L1'));
    const again = O.migrateQueue(queue, m.requests, { marketId: 'L1' });
    assert.equal(again.migrated, 0, 'running it again changes nothing');
    assert.equal(O.migrateQueue(null, null).migrated, 0);
});
