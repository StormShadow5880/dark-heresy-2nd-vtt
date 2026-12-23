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
