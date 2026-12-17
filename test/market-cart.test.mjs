import test from 'node:test';
import assert from 'node:assert/strict';
import { addLine, cartCount, emptyCart, planOrder, removeLine, setQty, MAX_LINES } from '../src/module/rules/market/cart.mjs';
import { orderFlow } from '../src/module/actions/market-order-flow.mjs';

test('cart: merge, quantity, remove, limits', () => {
    let c = addLine(emptyCart(), { key: 'a', name: 'A', qty: 2 });
    c = addLine(c, { key: 'a', name: 'A', qty: 3 });
    c = addLine(c, { key: 'a', variant: 'good', name: 'A', qty: 1 });
    assert.equal(c.lines.length, 2);
    assert.equal(cartCount(c), 6);
    assert.equal(addLine(c, { key: 'b', qty: 0 }), c);
    assert.equal(addLine(c, { key: 'b', qty: 1.5 }), c);
    assert.equal(setQty(c, 'a', 'standard', 7).lines[0].qty, 7);
    assert.equal(setQty(c, 'a', 'standard', 0).lines.length, 1); // 0 removes
    assert.equal(removeLine(c, 'a', 'good').lines.length, 1);
    let big = emptyCart();
    for (let i = 0; i < MAX_LINES + 5; i++) big = addLine(big, { key: `k${i}`, qty: 1 });
    assert.equal(big.lines.length, MAX_LINES);
});

const line = (o = {}) => ({ key: 'a', name: 'A', qty: 2, status: 'found', unit: 100, ...o });
test('order: sums, all or none', () => {
    assert.deepEqual(planOrder({ lines: [line(), line({ key: 'b', unit: 50, status: 'always' })], balance: 1000 }).total, 300);
    assert.equal(planOrder({ lines: [], balance: 1 }).reason, 'empty');
    assert.equal(planOrder({ lines: [line({ qty: 0 })], balance: 1000 }).reason, 'qty');
    assert.equal(planOrder({ lines: [line(), line({ key: 'b', status: 'unchecked' })], balance: 1000 }).reason, 'status');
    assert.equal(planOrder({ lines: [line({ unit: null })], balance: 1000 }).reason, 'price');
    assert.equal(planOrder({ lines: [line({ unit: 0 })], balance: 1000 }).reason, 'price');
    const poor = planOrder({ lines: [line()], balance: 199 });
    assert.deepEqual([poor.reason, poor.total], ['funds', 200]);
    assert.equal(planOrder({ lines: [line({ unit: Number.MAX_SAFE_INTEGER, qty: 2 })], balance: 1 }).reason, 'total');
    assert.equal(planOrder({ lines: [line()], balance: 200 }).ok, true);
});

function env(over = {}) {
    let account = { balance: 500, log: [] };
    const e = { orderId: 'o1', actorName: 'Ana', userName: 'U', at: 5, lines: [line()], readAccount: () => account, writeAccount: async (a) => { account = a; }, addItems: async () => {}, warns: [], told: [], warn: (t) => e.warns.push(t), tell: async (t, l) => e.told.push([t, l]), get account() { return account; }, ...over };
    return e;
}

test('flow: books once, items created, chat card', async () => {
    const e = env();
    const r = await orderFlow(e);
    assert.equal(r.status, 'done');
    assert.equal(e.account.balance, 300);
    assert.equal(e.account.log.length, 1);
    assert.equal(e.told.length, 1);
    assert.equal((await orderFlow(e)).status, 'duplicate'); // the same order id books nothing again
    assert.equal(e.account.balance, 300);
});
test('flow: refusals change nothing', async () => {
    const e = env({ lines: [line({ unit: 300 })] });
    assert.equal((await orderFlow(e)).reason, 'funds');
    assert.equal(e.account.balance, 500);
    assert.equal(e.account.log.length, 0);
    assert.equal(e.warns.length, 1);
});
test('flow: item creation fails -> Solar back, nothing half booked', async () => {
    const e = env({ addItems: async () => { throw new Error('x'); } });
    const r = await orderFlow(e);
    assert.equal(r.status, 'failed');
    assert.deepEqual([e.account.balance, e.account.log.length], [500, 0]);
});
test('flow: the same order id again books once (the intake queue runs requests one after the other)', async () => {
    const e = env();
    const a = await orderFlow(e);
    const b = await orderFlow(e);
    assert.deepEqual([a.status, b.status], ['done', 'duplicate']);
    assert.equal(e.account.balance, 300);
});
