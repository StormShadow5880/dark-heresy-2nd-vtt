import test from 'node:test';
import assert from 'node:assert/strict';
import { orderFlow } from '../src/module/actions/market-order-flow.mjs';
import * as J from '../src/module/rules/market/txn-journal.mjs';
import { sellOffer } from '../src/module/rules/market/pricing.mjs';

/** The journal as the service gives it to the flow: every call writes the new record (here: into memory) */
function journal() {
    let rec = J.begin({ id: 't1', actorId: 'A', at: 0 });
    const states = [];
    return {
        get record() { return rec; },
        states,
        move: async (s, note = '', data = null) => { rec = J.move(rec, s, { at: states.length + 1, note, data }); states.push(s); },
        applied: async (w, data = null) => { rec = J.applied(rec, w, { at: states.length + 1, data }); states.push(`+${w}`); },
    };
}
const line = (o = {}) => ({ key: 'a', name: 'A', qty: 1, status: 'found', unit: 100, ...o });
function env(over = {}) {
    let account = { balance: 500, log: [] };
    const e = { orderId: 'o1', actorName: 'Ana', userName: 'U', at: 5, lines: [line()], readAccount: () => account, writeAccount: async (a) => { account = a; }, addItems: async () => [{ id: 'i1' }], warn: () => {}, tell: async () => {}, journal: journal(), ...over };
    Object.defineProperty(e, 'account', { get: () => account });
    return e;
}

test('a purchase walks through the journal states and ends committed with the writes it did', async () => {
    const e = env({ reserveStock: async () => true, releaseStock: async () => {}, stockLinesOf: (l) => l.map((x) => ({ key: x.key, qty: x.qty })) });
    assert.equal((await orderFlow(e)).status, 'done');
    assert.deepEqual(e.journal.states, ['validating', 'prepared', '+stock', '+debit', '+inventory', 'committed']);
    assert.deepEqual([e.journal.record.state, e.journal.record.applied, e.journal.record.data.createdIds], ['committed', ['stock', 'debit', 'inventory'], ['i1']]);
});

test('a failure after the debit gives Solar and stock back and ends rolled back', async () => {
    let released = 0;
    const e = env({ reserveStock: async () => true, releaseStock: async () => { released += 1; }, addItems: async () => { throw new Error('create failed'); } });
    assert.equal((await orderFlow(e)).status, 'failed');
    assert.equal(e.account.balance, 500);
    assert.equal(released, 1);
    assert.equal(e.journal.record.state, 'rolledBack');
    assert.ok(e.journal.states.includes('rollbackPending'));
});

test('Solar that cannot be given back ends in manual review (nothing is hidden)', async () => {
    let n = 0;
    const e = env({ addItems: async () => { throw new Error('x'); } });
    e.writeAccount = async (a) => { n += 1; if (n > 1) throw new Error('write failed'); e.__a = a; };
    const r = await orderFlow(e);
    assert.equal(r.status, 'inconsistent');
    assert.equal(e.journal.record.state, 'manualReview');
});

test('refusals (funds, stock, repeated id) leave a closed journal record and change nothing', async () => {
    const poor = env({ lines: [line({ unit: 900 })] });
    assert.equal((await orderFlow(poor)).status, 'refused');
    assert.equal(poor.journal.record.state, 'rolledBack');
    assert.equal(poor.account.balance, 500);
    const noStock = env({ reserveStock: async () => false });
    assert.equal((await orderFlow(noStock)).status, 'refused');
    assert.equal(noStock.account.balance, 500);
    assert.equal(noStock.journal.record.state, 'rolledBack');
    const again = env();
    await orderFlow(again);
    again.journal = journal();
    assert.equal((await orderFlow(again)).status, 'duplicate');
    assert.equal(again.account.balance, 400, 'a second click or a repeated socket message books nothing');
});

test('a gift (free row of a merchant) books no Solar but still creates the items', async () => {
    const e = env({ lines: [line({ unit: 0, gift: true })] });
    assert.equal((await orderFlow(e)).status, 'done');
    assert.deepEqual([e.account.balance, e.account.log.length, e.journal.record.applied], [500, 0, ['inventory']]);
    const failing = env({ lines: [line({ unit: 0, gift: true })], addItems: async () => { throw new Error('x'); } });
    assert.equal((await orderFlow(failing)).status, 'failed');
    assert.equal(failing.journal.record.state, 'rolledBack');
});

test('selling: list -> quality -> half -> pushes -> location -> condition, with the real quality and condition', () => {
    // 1000 list, Best (x5) = 5000, regular sale half = 2500, location 120 % = 3000, damaged 30 % = 900
    assert.equal(sellOffer({ listPrice: 1000, craftsmanship: 'Best', factorPercent: 120, condition: 'damaged' }).unit, 900);
    // a push halves again before the location factor: 2500 -> 1250 -> 1500
    assert.equal(sellOffer({ listPrice: 1000, craftsmanship: 'Best', factorPercent: 120, pushes: 1 }).unit, 1500);
    // Poor: 500 -> half 250
    assert.equal(sellOffer({ listPrice: 1000, craftsmanship: 'Poor' }).unit, 250);
});

import { privateKeyUpdate } from '../src/module/rules/market/private-update.mjs';
test('journal writes touch only the records that changed (one small update, not the whole map)', () => {
    const u = privateKeyUpdate('dark-heresy-2nd', 'market-journal', { t1: { state: 'committed' } }, ['old1', 'old2']);
    assert.deepEqual(Object.keys(u), ['flags.dark-heresy-2nd.market-journal.==t1', 'flags.dark-heresy-2nd.market-journal.-=old1', 'flags.dark-heresy-2nd.market-journal.-=old2']);
    assert.equal(u['flags.dark-heresy-2nd.market-journal.-=old1'], null);
    assert.deepEqual(privateKeyUpdate('s', 'n', {}, []), {});
    assert.throws(() => privateKeyUpdate('s', 'n', { 'a.b': 1 }), /dot/);
});
