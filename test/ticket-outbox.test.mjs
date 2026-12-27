import test from 'node:test';
import assert from 'node:assert/strict';
import * as O from '../src/module/rules/tickets/outbox.mjs';

const wish = (id, at = 1, op = 'create') => ({ op, opId: id, userId: 'u1', at, args: { title: 'x', text: 'y' } });

test('a wish is kept once, invalid or oversized ones are refused', () => {
    const a = O.addWish([], wish('a'));
    assert.equal(a.queue.length, 1);
    assert.deepEqual([O.addWish(a.queue, wish('a')).repeated, O.addWish(a.queue, wish('a')).queue.length], [true, 1]);
    assert.equal(O.addWish([], { op: '', opId: 'x' }).ok, false);
    assert.equal(O.addWish([], null).ok, false);
    assert.equal(O.addWish([], { ...wish('b'), args: { text: 'z'.repeat(30000) } }).ok, false);
});

test('at most twenty wait; they come out in the order they were made', () => {
    let q = [];
    for (let i = 0; i < 20; i++) q = O.addWish(q, wish(`w${i}`, 100 - i)).queue;
    assert.deepEqual(O.addWish(q, wish('late')).reason, 'full');
    assert.equal(O.inOrder(q)[0].opId, 'w19');
    assert.deepEqual(O.readOutbox('nonsense'), []);
});

import { applyOp as _apply } from '../src/module/rules/tickets/store.mjs';
import { addReceipt, dropWish, readReceipts, addWish as _addWish, MAX_RECEIPTS } from '../src/module/rules/tickets/outbox.mjs';

test('a waiting entry can be taken back; the others stay', () => {
    let q = _addWish([], { op: 'comment', opId: 'a', userId: 'U', at: 1, args: { id: 1, text: 'x' } }).queue;
    q = _addWish(q, { op: 'create', opId: 'b', userId: 'U', at: 2, args: { title: 't' } }).queue;
    assert.deepEqual(dropWish(q, 'a').map((w) => w.opId), ['b']);
    assert.equal(dropWish(q, 'zzz').length, 2);
});

test('receipts: kept once per entry, cleaned, capped; a refusal carries its reason', () => {
    let r = addReceipt([], { opId: 'a', op: 'create', ok: true, ticketId: 7, title: 'T', at: 1 });
    r = addReceipt(r, { opId: 'b', op: 'comment', ok: false, reason: 'no-ticket', at: 2 });
    r = addReceipt(r, { opId: 'a', op: 'create', ok: true, ticketId: 7, at: 3 });
    assert.deepEqual(r.map((x) => [x.opId, x.ok, x.reason]), [['b', false, 'no-ticket'], ['a', true, '']]);
    assert.deepEqual(readReceipts([null, { nope: 1 }, 5]), []);
    let many = [];
    for (let i = 0; i < MAX_RECEIPTS + 10; i++) many = addReceipt(many, { opId: `o${i}`, ok: true });
    assert.equal(many.length, MAX_RECEIPTS);
});

test('deleting a ticket: the GM always; the author only an unanswered, open ticket of his own', () => {
    const now = 1000;
    const base = _apply({ v: 1, next: 1, tickets: [] }, { op: 'create', args: { title: 'Mine' } }, { userId: 'P', userName: 'P', now }).state;
    assert.equal(_apply(base, { op: 'delete', args: { id: 1 } }, { userId: 'Q', now }).reason, 'forbidden', 'a stranger cannot');
    const own = _apply(base, { op: 'delete', args: { id: 1 } }, { userId: 'P', now });
    assert.deepEqual([own.ok, own.state.tickets.length, own.state.next], [true, 0, 2], 'numbers are not reused');
    const answered = _apply(base, { op: 'comment', args: { id: 1, text: 'hi' } }, { userId: 'GM', isGM: true, now }).state;
    assert.equal(_apply(answered, { op: 'delete', args: { id: 1 } }, { userId: 'P', now }).reason, 'forbidden', 'answered by somebody else');
    assert.equal(_apply(answered, { op: 'delete', args: { id: 1 } }, { userId: 'GM', isGM: true, now }).ok, true);
    const closed = _apply(base, { op: 'status', args: { id: 1, status: 'done' } }, { userId: 'GM', isGM: true, now }).state;
    assert.equal(_apply(closed, { op: 'delete', args: { id: 1 } }, { userId: 'P', now }).ok, false);
    assert.equal(_apply(base, { op: 'delete', args: { id: 99 } }, { userId: 'GM', isGM: true, now }).reason, 'no-ticket');
});
