import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { amountOf, book, unbook } from '../src/module/rules/solar.mjs';
import { canMerge, planItemTransfer, quantityOf } from '../src/module/rules/item-transfer.mjs';
import { itemTransferFlow, solarTransferFlow } from '../src/module/actions/transfer-flows.mjs';

installI18n('en');

// ---------- Solar bookings ----------

test('amounts are positive whole numbers', () => {
    assert.equal(amountOf('15'), 15);
    for (const bad of [0, -3, '1.5', '', 'abc', null, undefined, '1e3', ' ', 2 ** 60]) assert.equal(amountOf(bad), null, String(bad));
});

test('earning and spending change the balance and write the log; the balance never goes below 0', () => {
    let a = { balance: 100, log: [] };
    a = book(a, { id: 'e1', kind: 'earn', amount: 50 }).account;
    assert.equal(a.balance, 150);
    a = book(a, { id: 's1', kind: 'spend', amount: 150 }).account;
    assert.deepEqual([a.balance, a.log.length], [0, 2]);
    const r = book(a, { id: 's2', kind: 'spend', amount: 1 });
    assert.deepEqual([r.ok, r.reason], [false, 'funds']);
    assert.equal(book(a, { id: 's3', kind: 'spend', amount: -5 }).reason, 'amount');
    assert.equal(book(a, { id: '', kind: 'earn', amount: 5 }).reason, 'id');
    assert.equal(book(a, { id: 'x', kind: 'steal', amount: 5 }).reason, 'kind');
});

test('the same booking id is never booked twice (double click, repeated request)', () => {
    const first = book({ balance: 10, log: [] }, { id: 't1', kind: 'earn', amount: 5 });
    const again = book(first.account, { id: 't1', kind: 'earn', amount: 5 });
    assert.deepEqual([again.ok, again.reason], [false, 'duplicate']);
    assert.equal(first.account.balance, 15);
});

test('a damaged balance counts as 0, the log is limited', () => {
    assert.equal(book({ balance: -4, log: [] }, { id: 'a', kind: 'earn', amount: 3 }).account.balance, 3);
    assert.equal(book({ balance: 'x' }, { id: 'a', kind: 'earn', amount: 3 }).account.balance, 3);
    let acc = { balance: 0, log: [] };
    for (let i = 0; i < 100; i++) acc = book(acc, { id: `i${i}`, kind: 'earn', amount: 1 }).account;
    assert.equal(acc.log.length, 60);
    assert.equal(acc.balance, 100);
});

test('unbook takes a booking back exactly', () => {
    const a = book({ balance: 10, log: [] }, { id: 'o1', kind: 'out', amount: 4 }).account;
    const back = unbook(a, 'o1', 'out');
    assert.deepEqual([back.ok, back.account.balance, back.account.log.length], [true, 10, 0]);
    assert.equal(unbook(a, 'zzz', 'out').ok, false);
});

// ---------- Solar transfer flow ----------

function solarEnv({ from = { balance: 100, log: [] }, to = { balance: 5, log: [] }, amount = 30, txId = 'tx1', sameActor = false, failTo = false } = {}) {
    const state = { from, to };
    const log = { warned: [], told: [], writesFrom: 0 };
    return {
        state, log,
        env: {
            txId, amount, fromName: 'Ana', toName: 'Bor', sameActor, at: 1,
            readFrom: () => state.from, readTo: () => state.to,
            writeFrom: async (a) => { log.writesFrom++; state.from = a; },
            writeTo: async (a) => { if (failTo) throw new Error('disk'); state.to = a; },
            warn: (t) => log.warned.push(t),
            tell: async (title, lines) => log.told.push([title, lines]),
        },
    };
}

test('a transfer takes exactly the amount from one and gives it to the other', async () => {
    const { env, state, log } = solarEnv();
    assert.equal((await solarTransferFlow(env)).status, 'done');
    assert.deepEqual([state.from.balance, state.to.balance], [70, 35]);
    assert.equal(state.from.balance + state.to.balance, 105, 'nothing duplicated, nothing lost');
    assert.equal(log.told.length, 1);
});

test('too little money, a bad amount and a transfer to oneself change nothing', async () => {
    for (const opts of [{ amount: 101 }, { amount: 0 }, { amount: -5 }, { amount: '2.5' }, { sameActor: true }]) {
        const { env, state, log } = solarEnv(opts);
        const r = await solarTransferFlow(env);
        assert.equal(r.status, 'refused', JSON.stringify(opts));
        assert.deepEqual([state.from.balance, state.to.balance], [100, 5]);
        assert.ok(log.warned.length);
    }
});

test('the same transfer twice (double click, repeated socket message) books once', async () => {
    const { env, state } = solarEnv();
    await solarTransferFlow(env);
    assert.equal((await solarTransferFlow(env)).status, 'duplicate');
    assert.deepEqual([state.from.balance, state.to.balance], [70, 35]);
});

test('two at the same moment: one wins, the other is busy or a duplicate', async () => {
    const { env, state } = solarEnv();
    const slow = { ...env, writeFrom: async (a) => { await new Promise((r) => setTimeout(r, 5)); state.from = a; } };
    const [x, y] = await Promise.all([solarTransferFlow(slow), solarTransferFlow(slow)]);
    assert.deepEqual([x.status, y.status].sort(), ['busy', 'done']);
    assert.deepEqual([state.from.balance, state.to.balance], [70, 35]);
});

test('if the second half fails the giver gets the Solar back', async () => {
    const { env, state, log } = solarEnv({ failTo: true });
    const r = await solarTransferFlow(env);
    assert.equal(r.status, 'failed');
    assert.deepEqual([state.from.balance, state.to.balance], [100, 5]);
    assert.equal(state.from.log.length, 0);
    assert.ok(log.warned.length);
    // the same transfer can be tried again
    env.writeTo = async (a) => { state.to = a; };
    assert.equal((await solarTransferFlow(env)).status, 'done');
});

test('a retry after a crash between the halves does not credit the receiver twice', async () => {
    const out = book({ balance: 100, log: [] }, { id: 'tx9', kind: 'out', amount: 30 }).account;
    const inn = book({ balance: 5, log: [] }, { id: 'tx9', kind: 'in', amount: 30 }).account;
    const { env, state } = solarEnv({ from: { balance: 100, log: [] }, to: inn, txId: 'tx9' });
    assert.equal((await solarTransferFlow(env)).status, 'done');
    assert.deepEqual([state.from.balance, state.to.balance], [70, 35]);
    assert.equal(out.balance, 70);
});

// ---------- items ----------

const item = (extra = {}) => ({ id: 'i1', type: 'gear', name: 'Stub Rounds', equipped: false, price: 5, nestedCount: 0, quantity: 3, ...extra });

test('which items may change hands', () => {
    assert.equal(planItemTransfer({ item: item(), qty: 1 }).ok, true);
    assert.equal(planItemTransfer({ item: item({ equipped: true }), qty: 1 }).reason, 'equipped');
    assert.equal(planItemTransfer({ item: item({ type: 'cybernetic' }), qty: 1 }).reason, 'type');
    assert.equal(planItemTransfer({ item: item({ type: 'talent' }), qty: 1 }).reason, 'type');
    assert.equal(planItemTransfer({ item: item(), qty: 1, sameActor: true }).reason, 'self');
    assert.equal(planItemTransfer({ item: null, qty: 1 }).reason, 'type');
});

test('quantity: whole numbers from 1 up to what the giver has; the whole stack moves, a part splits', () => {
    for (const bad of [0, -1, 4, 1.5, '', 'x']) assert.equal(planItemTransfer({ item: item(), qty: bad }).reason, 'quantity', String(bad));
    assert.deepEqual([planItemTransfer({ item: item(), qty: 3 }).whole, planItemTransfer({ item: item(), qty: 2 }).whole], [true, false]);
    assert.equal(quantityOf({ system: {} }), 1);
    assert.equal(quantityOf({ system: { quantity: 4 } }), 4);
    assert.equal(quantityOf({ system: { quantity: 0 } }), 1);
});

test('equal unequipped plain items merge into the receiver stack, anything else is a new entry', () => {
    const mine = item();
    const theirs = item({ id: 'r1', quantity: 2 });
    assert.equal(planItemTransfer({ item: mine, qty: 1, receiverItems: [theirs] }).mergeInto, 'r1');
    assert.equal(planItemTransfer({ item: mine, qty: 1, receiverItems: [item({ id: 'r2', price: 9 })] }).mergeInto, null);
    assert.equal(planItemTransfer({ item: mine, qty: 1, receiverItems: [item({ id: 'r3', equipped: true })] }).mergeInto, null);
    assert.equal(planItemTransfer({ item: item({ nestedCount: 1 }), qty: 1, receiverItems: [theirs] }).mergeInto, null);
    assert.equal(canMerge(item(), item({ name: 'Other' })), false);
});

function itemEnv({ qty = 1, giverItem = item(), receiver = [], failTake = false, failGive = false } = {}) {
    const state = { giver: giverItem ? { ...giverItem } : null, receiver: receiver.map((r) => ({ ...r })), claimed: new Set(), nextId: 1 };
    const log = { warned: [], told: [] };
    const env = {
        txId: 'it1', qty, sameActor: false, itemName: 'Stub Rounds', fromName: 'Ana', toName: 'Bor',
        getItem: () => (state.giver ? { ...state.giver } : null),
        receiverItems: () => state.receiver,
        claim: async () => (state.claimed.has('it1') ? false : (state.claimed.add('it1'), true)),
        release: async () => { state.claimed.delete('it1'); },
        giveToReceiver: async (plan) => {
            if (failGive) throw new Error('nope');
            if (plan.mergeInto) {
                const r = state.receiver.find((x) => x.id === plan.mergeInto);
                r.quantity += plan.qty;
                return async () => { r.quantity -= plan.qty; };
            }
            const copy = { ...state.giver, id: `n${state.nextId++}`, quantity: plan.qty };
            state.receiver.push(copy);
            return async () => { state.receiver = state.receiver.filter((x) => x !== copy); };
        },
        takeFromGiver: async (plan) => {
            if (failTake) throw new Error('nope');
            if (plan.whole) state.giver = null;
            else state.giver.quantity -= plan.qty;
        },
        warn: (t) => log.warned.push(t),
        tell: async (title, lines) => log.told.push([title, lines]),
    };
    const total = () => (state.giver?.quantity ?? 0) + state.receiver.reduce((a, r) => a + r.quantity, 0);
    return { env, state, log, total };
}

test('giving part of a stack: the giver keeps the rest, the receiver gets a new entry, the total stays', async () => {
    const { env, state, total } = itemEnv({ qty: 2 });
    assert.equal((await itemTransferFlow(env)).status, 'done');
    assert.equal(state.giver.quantity, 1);
    assert.equal(state.receiver[0].quantity, 2);
    assert.equal(total(), 3);
});

test('giving the whole stack removes it from the giver, a matching receiver stack grows', async () => {
    const { env, state, total } = itemEnv({ qty: 3, receiver: [item({ id: 'r1', quantity: 2 })] });
    assert.equal((await itemTransferFlow(env)).status, 'done');
    assert.equal(state.giver, null);
    assert.deepEqual(state.receiver.map((r) => r.quantity), [5]);
    assert.equal(total(), 5);
});

test('the same transfer twice moves the pieces once', async () => {
    const { env, state, total } = itemEnv({ qty: 1 });
    assert.equal((await itemTransferFlow(env)).status, 'done');
    assert.equal((await itemTransferFlow(env)).status, 'duplicate');
    assert.equal(total(), 3);
    assert.equal(state.receiver[0].quantity, 1);
});

test('if the giver cannot be changed the receiver gives it back: nothing duplicated', async () => {
    const { env, state, total, log } = itemEnv({ qty: 1, failTake: true });
    assert.equal((await itemTransferFlow(env)).status, 'failed');
    assert.deepEqual([state.giver.quantity, state.receiver.length, total()], [3, 0, 3]);
    assert.equal(state.claimed.size, 0, 'the claim is released, a new try is possible');
    assert.ok(log.warned.length);
});

test('the receiver step fails: the giver keeps everything', async () => {
    const { env, state, total } = itemEnv({ qty: 3, failGive: true });
    assert.equal((await itemTransferFlow(env)).status, 'failed');
    assert.deepEqual([state.giver.quantity, total()], [3, 3]);
});

test('an item that is gone, equipped or asked for too many: refused, nothing changes', async () => {
    for (const opts of [{ giverItem: null }, { giverItem: item({ equipped: true }) }, { qty: 9 }]) {
        const { env, state, total, log } = itemEnv(opts);
        const before = total();
        assert.equal((await itemTransferFlow(env)).status, 'refused');
        assert.equal(total(), before);
        assert.equal(state.receiver.length, 0);
        assert.ok(log.warned.length);
    }
});

test('items in different condition never stack (no silent repair when giving)', () => {
    const base = { type: 'gear', name: 'Lamp', price: 5, equipped: false, nestedCount: 0 };
    assert.equal(canMerge({ ...base, condition: 'damaged' }, { ...base, condition: 'intact' }), false);
    assert.equal(canMerge({ ...base, condition: 'damaged' }, { ...base, condition: 'damaged' }), true);
    assert.equal(canMerge(base, { ...base, condition: 'intact' }), true);
});
