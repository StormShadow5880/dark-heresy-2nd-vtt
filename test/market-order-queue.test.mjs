import test from 'node:test';
import assert from 'node:assert/strict';
import * as Q from '../src/module/rules/market/order-queue.mjs';

const entry = (id, at = 1) => ({ orderId: id, userId: 'u1', stamp: { a: 1 }, at, lines: [{ key: 'Compendium.x.y', name: 'Lasgun', qty: 2 }] });

test('an order is cleaned and kept once; invalid ones are refused', () => {
    const a = Q.enqueueOrder([], entry('o1'));
    assert.equal(a.ok, true);
    assert.equal(a.queue.length, 1);
    const again = Q.enqueueOrder(a.queue, entry('o1'));
    assert.deepEqual([again.ok, again.repeated, again.queue.length], [true, true, 1]);
    assert.equal(Q.enqueueOrder([], { orderId: 'x', lines: [] }).ok, false);
    assert.equal(Q.enqueueOrder([], { orderId: 'x', lines: [{ key: 'k', qty: 0 }] }).ok, false);
    assert.equal(Q.enqueueOrder([], null).ok, false);
});

test('at most 15 item lines wait per character (all orders together); they run in the order they were made', () => {
    let q = [];
    const three = (id, at) => ({ orderId: id, userId: 'u1', stamp: null, at, lines: [1, 2, 3].map((n) => ({ key: `k${n}`, name: `I${n}`, qty: 1 })) });
    for (let i = 0; i < 5; i++) q = Q.enqueueOrder(q, three(`o${i}`, 10 - i)).queue;
    assert.equal(Q.linesOfQueue(q), 15);
    const full = Q.enqueueOrder(q, three('o9', 1));
    assert.deepEqual([full.ok, full.reason], [false, 'full']);
    assert.equal(Q.enqueueOrder(q, entry('one-more')).ok, false, 'one more line is already too much');
    assert.deepEqual(Q.takeAll(q).run.map((e) => e.orderId), ['o4', 'o3', 'o2', 'o1', 'o0']);
    assert.equal(Q.summaryOf(entry('s')), '2x Lasgun');
});

test('withdrawing removes one order, garbage in the flag is ignored', () => {
    const q = Q.enqueueOrder(Q.enqueueOrder([], entry('a')).queue, entry('b')).queue;
    assert.deepEqual(Q.withdrawOrder(q, 'a').map((e) => e.orderId), ['b']);
    assert.deepEqual(Q.readQueue([null, 5, { nonsense: 1 }, entry('c')]).map((e) => e.orderId), ['c']);
    assert.deepEqual(Q.readQueue('x'), []);
});
