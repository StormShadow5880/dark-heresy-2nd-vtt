import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanRequest, nextRev, revConflict, sameMarket, stampOf, throttle } from '../src/module/rules/market/guard.mjs';

const b = (o) => ({ opId: 'o', userId: 'u', ...o });

test('requests: well formed pass, malformed are dropped, content is trimmed', () => {
    assert.equal(cleanRequest(null), null);
    assert.equal(cleanRequest({ type: 'market-check' }), null);
    assert.equal(cleanRequest(b({ type: 'bogus' })), null);
    assert.equal(cleanRequest(b({ type: 'market-check', itemUuid: 'Compendium.x' })).itemUuid, 'Compendium.x');
    assert.equal(cleanRequest(b({ type: 'market-check', itemUuid: 7 })), null);
    const order = b({ type: 'market-order', actorId: 'a', orderId: 'x', lines: [{ key: 'k', qty: 2, name: 'n'.repeat(500), price: 1, unit: 1 }] });
    const clean = cleanRequest(order);
    assert.equal(clean.lines[0].name.length, 120);
    assert.deepEqual(Object.keys(clean.lines[0]).sort(), ['key', 'name', 'qty']); // a price sent by the client is dropped
    assert.equal(cleanRequest({ ...order, lines: [] }), null);
    assert.equal(cleanRequest({ ...order, lines: [{ key: 'k', qty: 1.5 }] }), null);
    assert.equal(cleanRequest({ ...order, lines: [{ key: 'k', qty: -1 }] }), null);
    assert.equal(cleanRequest({ ...order, lines: Array.from({ length: 51 }, () => ({ key: 'k', qty: 1 })) }), null);
    assert.equal(cleanRequest(b({ type: 'sale-search', actorId: 'a', itemId: 'i', qty: 0 })), null);
    assert.ok(cleanRequest(b({ type: 'sale-search', actorId: 'a', itemId: 'i', qty: 2 })));
    assert.equal(cleanRequest(b({ type: 'sale-push', actorId: 'a', saleId: 's', expectPushes: -1 })), null);
    assert.ok(cleanRequest(b({ type: 'sale-push', actorId: 'a', saleId: 's', expectPushes: 0 })));
    assert.ok(cleanRequest(b({ type: 'sale-accept', actorId: 'a', saleId: 's' })));
    assert.ok(cleanRequest(b({ type: 'market-undo', entryId: 'e' })));
    assert.equal(cleanRequest(b({ type: 'market-undo' })), null);
    assert.equal(cleanRequest({ type: 'market-undo', entryId: 'e' }), null); // no operation id
});

test('acquisition requests: form', () => {
    assert.ok(cleanRequest(b({ type: 'acq-request', actorId: 'a', itemUuid: 'u' })));
    assert.equal(cleanRequest(b({ type: 'acq-request', actorId: 'a' })), null);
    assert.ok(cleanRequest(b({ type: 'acq-approve', requestId: 'r', modifier: -20 })));
    assert.equal(cleanRequest(b({ type: 'acq-approve', requestId: 'r', modifier: 500 })), null);
    assert.equal(cleanRequest(b({ type: 'acq-approve', requestId: 'r', modifier: 1.5 })), null);
    assert.ok(cleanRequest(b({ type: 'acq-decline', requestId: 'r' })));
});

test('the stamp: a purchase at a place the GM left is refused', () => {
    const a = stampOf({ activeId: 'L1', visit: { visitId: 'v1' } });
    assert.equal(sameMarket(a, { locationId: 'L1', visitId: 'v1' }), true);
    assert.equal(sameMarket(a, { locationId: 'L2', visitId: 'v1' }), false);
    assert.equal(sameMarket(a, { locationId: 'L1', visitId: 'v2' }), false);
    assert.equal(sameMarket(null, { locationId: 'L1', visitId: 'v1' }), false);
    assert.deepEqual(stampOf({}), { locationId: null, visitId: null });
});

test('throttle: 12 per 10 s per user', () => {
    const log = new Map();
    for (let i = 0; i < 12; i++) assert.equal(throttle(log, 'u', 1000 + i), true);
    assert.equal(throttle(log, 'u', 1100), false);
    assert.equal(throttle(log, 'other', 1100), true);
    assert.equal(throttle(log, 'u', 12000), true); // the window moved on
});

test('revision: a second writer with an old revision is refused', () => {
    assert.equal(nextRev({ rev: 4 }), 5);
    assert.equal(nextRev({}), 1);
    assert.equal(revConflict(3, 3), false);
    assert.equal(revConflict(3, 4), true);
    assert.equal(revConflict(undefined, 0), false);
});
