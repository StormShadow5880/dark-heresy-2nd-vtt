import test from 'node:test';
import assert from 'node:assert/strict';
import { report, cleanup, isRemovable } from '../src/module/rules/loot/maintenance.mjs';

const store = {
    a: { tokenUuid: 't1', done: true, results: { x: {} } },
    b: { tokenUuid: 't2', done: true, results: {} },
    c: { tokenUuid: 't3', boardId: 'open1', results: { y: {} } },
    d: { tokenUuid: 't4', boardId: 'closedX', results: { z: {} } },
    e: { tokenUuid: 't5' },
};
const exists = (u) => u === 't1';

test('report counts records, orphans and removable entries', () => {
    const r = report({ store, tokenExists: exists, openBoardIds: ['open1'], logEntries: 7 });
    assert.equal(r.records, 5);
    assert.deepEqual(r.orphans.sort(), ['b', 'c', 'd', 'e']);
    assert.deepEqual(r.removable.sort(), ['b', 'e']);
    assert.equal(r.logEntries, 7);
    assert.ok(r.size > 0);
});
test('records of living tokens, open boards and unsalvaged loot are never removed', () => {
    assert.equal(isRemovable(store.a, []), true); // done entries are removable only if listed as orphan by the report
    const r = report({ store, tokenExists: exists, openBoardIds: ['open1'] });
    const c = cleanup(store, ['a', 'c', 'd', 'b'], ['open1'], exists);
    assert.equal(c.store.a !== undefined, true); // living token
    assert.equal(c.store.c !== undefined, true);
    assert.equal(c.store.d !== undefined, true);
    assert.ok(r.removable.includes('b'));
});
test('cleanup is idempotent', () => {
    const once = cleanup(store, ['b', 'e']);
    const twice = cleanup(once.store, ['b', 'e']);
    assert.equal(twice.removed, 0);
    assert.equal(once.removed, 2);
});
