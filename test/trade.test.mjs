import test from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { planBuy, planSell } from '../src/module/rules/trade.mjs';
import { tradeFlow } from '../src/module/actions/trade-flow.mjs';

installI18n('en');

test('plans: total = quantity × confirmed unit price; only whole positive numbers', () => {
    assert.deepEqual(planBuy({ account: { balance: 100 }, unitPrice: 20, qty: 3 }), { ok: true, qty: 3, unit: 20, total: 60, balance: 100 });
    assert.equal(planBuy({ account: { balance: 100 }, unitPrice: 40, qty: 3 }).reason, 'funds');
    for (const bad of [0, -1, 1.5, 'x', '', null, 1e300]) assert.equal(planBuy({ account: { balance: 100 }, unitPrice: 5, qty: bad }).ok, false, String(bad));
    for (const bad of [0, -1, 2.5, 'x', '', NaN]) assert.equal(planBuy({ account: { balance: 100 }, unitPrice: bad, qty: 1 }).reason, 'price', String(bad));
    assert.equal(planBuy({ account: { balance: Number.MAX_SAFE_INTEGER }, unitPrice: 2 ** 40, qty: 2 ** 40 }).reason, 'total');
    assert.equal(planSell({ owned: 2, unitPrice: 15, qty: 3 }).reason, 'stock');
    assert.equal(planSell({ owned: 2, unitPrice: 15, qty: 1, equipped: true }).reason, 'equipped');
    assert.deepEqual(planSell({ owned: 2, unitPrice: 15, qty: 2 }), { ok: true, qty: 2, unit: 15, total: 30, whole: true });
});

function env(over = {}) {
    const s = { account: { balance: 100, log: [] }, items: 0, owned: 5, writes: 0, said: [], warned: [] };
    const e = {
        s, kind: 'buy', txId: 'tx1', qty: 3, unitPrice: 20, itemName: 'Rope', actorName: 'Aurelian', userName: 'GM', at: 7,
        readAccount: () => s.account,
        writeAccount: async (a) => { s.writes++; s.account = a; },
        stock: () => ({ owned: s.owned, equipped: false }),
        addItems: async (p) => { s.items += p.qty; },
        removeItems: async (p) => { s.owned -= p.qty; },
        warn: (t) => s.warned.push(t), tell: async (t, l) => s.said.push([t, l]),
        ...over,
    };
    return e;
}

test('buy 3 × 20 with 100 Solar: 40 Solar left, 3 items, protocol with id, character, item, quantity, amount, user', async () => {
    const e = env();
    const r = await tradeFlow(e);
    assert.equal(r.status, 'done');
    assert.deepEqual([e.s.account.balance, e.s.items], [40, 3]);
    const entry = e.s.account.log[0];
    assert.deepEqual([entry.id, entry.amount, entry.meta.item, entry.meta.qty, entry.meta.unit, entry.meta.user, entry.meta.actor], ['tx1', 60, 'Rope', 3, 20, 'GM', 'Aurelian']);
});

test('buy 3 × 40 with 100 Solar: nothing booked, no item', async () => {
    const e = env({ unitPrice: 40 });
    assert.equal((await tradeFlow(e)).reason, 'funds');
    assert.deepEqual([e.s.account.balance, e.s.items, e.s.writes], [100, 0, 0]);
});

test('the balance is checked again right before the booking (it changed while the dialog was open)', async () => {
    const e = env();
    e.s.account = { balance: 50, log: [] };
    assert.equal((await tradeFlow(e)).reason, 'funds');
    assert.equal(e.s.items, 0);
});

test('sell 2 × 15: 130 Solar, stock reduced by 2; more than owned is refused', async () => {
    const e = env({ kind: 'sell', qty: 2, unitPrice: 15, itemName: 'Rope' });
    assert.equal((await tradeFlow(e)).status, 'done');
    assert.deepEqual([e.s.account.balance, e.s.owned], [130, 3]);
    const f = env({ kind: 'sell', qty: 6, unitPrice: 15, txId: 'tx2' });
    assert.equal((await tradeFlow(f)).reason, 'stock');
    assert.deepEqual([f.s.account.balance, f.s.owned], [100, 5]);
});

test('double confirmation: one booking (parallel and repeated)', async () => {
    const e = env();
    const [a, b] = await Promise.all([tradeFlow(e), tradeFlow(e)]);
    assert.deepEqual([a.status, b.status].sort(), ['busy', 'done']);
    assert.equal(await tradeFlow(e).then((r) => r.status), 'duplicate');
    assert.deepEqual([e.s.account.balance, e.s.items], [40, 3]);
});

test('the items cannot be created: the Solar booking is taken back, clear status failed', async () => {
    const e = env({ addItems: async () => { throw new Error('no space'); } });
    const r = await tradeFlow(e);
    assert.equal(r.status, 'failed');
    assert.deepEqual([e.s.account.balance, e.s.account.log.length], [100, 0]);
});

test('the sale cannot remove the items: the proceeds are taken back', async () => {
    const e = env({ kind: 'sell', qty: 2, unitPrice: 15, removeItems: async () => { throw new Error('gone'); } });
    assert.equal((await tradeFlow(e)).status, 'failed');
    assert.equal(e.s.account.balance, 100);
});

test('if even taking the booking back fails: status inconsistent (the id is in the message for the GM)', async () => {
    let n = 0;
    const e = env({ addItems: async () => { throw new Error('x'); } });
    e.writeAccount = async (a) => { if (++n > 1) throw new Error('write failed'); e.s.account = a; };
    const r = await tradeFlow(e);
    assert.equal(r.status, 'inconsistent');
    assert.ok(e.s.warned.some((w) => w.includes('tx1')));
});

test('a vanished item cannot be sold', async () => {
    const e = env({ kind: 'sell', stock: () => null });
    assert.equal((await tradeFlow(e)).reason, 'gone');
});
