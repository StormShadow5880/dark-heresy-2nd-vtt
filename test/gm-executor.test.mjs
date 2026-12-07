import test from 'node:test';
import assert from 'node:assert/strict';
import { createExecutor } from '../src/module/actions/gm-executor-core.mjs';
import { STALE_MS, beginOperation, electExecutor, finishOperation, unclearOperations } from '../src/module/rules/operations.mjs';

// ---------- pure ----------

test('election: one executor among several windows, also for the same user', () => {
    const now = 1000;
    const clients = [
        { clientId: 'c2', userId: 'gm1', startedAt: 20, seenAt: now, isGM: true },
        { clientId: 'c1', userId: 'gm1', startedAt: 10, seenAt: now, isGM: true },
        { clientId: 'p', userId: 'player', startedAt: 1, seenAt: now, isGM: false },
    ];
    assert.equal(electExecutor(clients, now), 'c1');
    assert.equal(electExecutor([...clients].reverse(), now), 'c1', 'the order of arrival does not matter');
    // a window that is not heard of any more drops out
    assert.equal(electExecutor(clients.map((c) => (c.clientId === 'c1' ? { ...c, seenAt: now - 60000 } : c)), now), 'c2');
    assert.equal(electExecutor([clients[2]], now), null);
});

test('ledger: new, done, running, unclear; a failed one may be run again', () => {
    let l = {};
    let r = beginOperation(l, { id: 'a', at: 0 });
    assert.equal(r.status, 'start');
    l = r.ledger;
    assert.equal(beginOperation(l, { id: 'a', at: 1000 }).status, 'running');
    assert.equal(beginOperation(l, { id: 'a', at: STALE_MS + 1 }).status, 'unclear');
    assert.deepEqual(unclearOperations(l, STALE_MS + 1).map((e) => e.id), ['a']);
    l = finishOperation(l, 'a', { ok: true, at: 5 });
    assert.equal(beginOperation(l, { id: 'a', at: 10 }).status, 'done');
    l = finishOperation(beginOperation({}, { id: 'b', at: 0 }).ledger, 'b', { ok: false, at: 1 });
    assert.equal(beginOperation(l, { id: 'b', at: 2 }).status, 'start');
    assert.equal(beginOperation({}, { id: '', at: 0 }).status, 'invalid');
});

// ---------- two clients on a fake network ----------

function world() {
    const w = { time: 1000, ledger: {}, clients: [], delivered: [] };
    w.now = () => w.time;
    w.make = (clientId, userId, { isGM = true } = {}) => {
        const env = {
            clientId, userId, isGM: () => isGM, now: w.now,
            emit: (m) => { for (const c of w.clients) if (c.env !== env && c.online) c.core.handle(m), c.core.acknowledge(m), w.delivered.push([clientId, m.kind ?? 'req']); },
            ledger: { read: () => w.ledger, write: async (l) => { w.ledger = l; } },
            wait: async (ms) => { w.time += ms; },
            warn: () => {},
        };
        const core = createExecutor(env, { resendMs: 10, resends: 2 });
        const c = { env, core, online: true };
        w.clients.push(c);
        return c;
    };
    return w;
}

test('two windows of the same GM: exactly one executes, the other skips', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    const b = w.make('c2', 'gm1');
    a.core.start(); b.core.start();
    assert.equal(a.core.isExecutor() + b.core.isExecutor(), 1);
    let booked = 0;
    const op = { id: 'op1', kind: 'solar' };
    const ra = await a.core.runOnce(op, async () => { booked++; });
    const rb = await b.core.runOnce(op, async () => { booked++; });
    assert.equal(booked, 1);
    assert.deepEqual([ra.status, rb.status], ['done', 'skipped']);
});

test('the same request reaches both GM clients: one booking', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    const b = w.make('c2', 'gm2');
    a.core.start(); b.core.start();
    let booked = 0;
    const run = (c) => c.core.runOnce({ id: 'req-1' }, async () => { booked++; });
    await Promise.all([run(a), run(b)]);
    assert.equal(booked, 1);
});

test('even if both think they are executor (split view), the shared ledger lets the first run only', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    const b = w.make('c2', 'gm1');
    // no presence was exchanged: each only knows itself
    assert.equal(a.core.isExecutor() && b.core.isExecutor(), true);
    let booked = 0;
    const [r1, r2] = [await a.core.runOnce({ id: 'x' }, async () => { booked++; }), await b.core.runOnce({ id: 'x' }, async () => { booked++; })];
    assert.equal(booked, 1);
    assert.deepEqual([r1.status, r2.status], ['done', 'duplicate']);
});

test('two fast confirmations in one client run once', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    let booked = 0;
    const slow = async () => { booked++; await Promise.resolve(); };
    const [r1, r2] = await Promise.all([a.core.runOnce({ id: 'y' }, slow), a.core.runOnce({ id: 'y' }, slow)]);
    assert.equal(booked, 1);
    assert.deepEqual([r1.status, r2.status].sort(), ['done', 'running']);
});

test('the executor vanishes in the middle of a booking: no blind repeat, the GM decides', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    const b = w.make('c2', 'gm1');
    a.core.start(); b.core.start();
    let booked = 0;
    // a starts and never finishes (window closed)
    a.core.runOnce({ id: 'z', label: 'Buy' }, () => new Promise(() => {}));
    await new Promise((r) => setImmediate(r));
    a.online = false;
    w.time += 20000; // a is no longer heard of
    b.core.heartbeat();
    assert.equal(b.core.isExecutor(), true);
    assert.equal((await b.core.runOnce({ id: 'z' }, async () => { booked++; })).status, 'running');
    w.time += STALE_MS;
    assert.equal((await b.core.runOnce({ id: 'z' }, async () => { booked++; })).status, 'unclear');
    assert.equal(booked, 0);
    assert.deepEqual(b.core.unclear().map((e) => e.id), ['z']);
    // the GM looked: it was not booked → may run again
    await b.core.resolve('z', 'retry', 'GM');
    assert.equal((await b.core.runOnce({ id: 'z' }, async () => { booked++; })).status, 'done');
    assert.equal(booked, 1);
    // ... and once it is booked, a repeat does nothing
    assert.equal((await b.core.runOnce({ id: 'z' }, async () => { booked++; })).status, 'duplicate');
});

test('a repeated request after reconnecting is not executed again', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    a.core.start();
    let booked = 0;
    await a.core.runOnce({ id: 'r' }, async () => { booked++; });
    w.time += 100000;
    a.core.heartbeat();
    assert.equal((await a.core.runOnce({ id: 'r' }, async () => { booked++; })).status, 'duplicate');
    assert.equal(booked, 1);
});

test('a refused or failed booking may be tried again with the same id; a throwing one too', async () => {
    const w = world();
    const a = w.make('c1', 'gm1');
    assert.equal((await a.core.runOnce({ id: 'f' }, async () => ({ status: 'refused' }))).status, 'done');
    assert.equal((await a.core.runOnce({ id: 'f' }, async () => { throw new Error('boom'); })).status, 'failed');
    assert.equal((await a.core.runOnce({ id: 'f' }, async () => ({ status: 'done' }))).status, 'done');
    assert.equal((await a.core.runOnce({ id: 'f' }, async () => ({ status: 'done' }))).status, 'duplicate');
});

test('player request: sent again until an executor confirms (nobody there at first)', async () => {
    const w = world();
    const player = w.make('p1', 'pl', { isGM: false });
    const gm = w.make('c1', 'gm1');
    gm.online = false; // the GM window is reloading
    let times = 0;
    const origEmit = player.env.emit;
    player.env.wait = async (ms) => {
        w.time += ms;
        times++;
        if (times === 2) { gm.online = true; gm.core.start(); }
    };
    const result = await player.core.send({ opId: 'q1', type: 'solar-transfer' });
    assert.equal(result.confirmed, true);
    assert.ok(times >= 2);
    void origEmit;
});

test('player request without any GM: reported as unconfirmed, not silently lost', async () => {
    const w = world();
    const player = w.make('p1', 'pl', { isGM: false });
    let warned = 0;
    player.env.warn = () => warned++;
    assert.equal((await player.core.send({ opId: 'q2' })).confirmed, false);
    assert.equal(warned, 1);
});
