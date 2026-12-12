import test from 'node:test';
import assert from 'node:assert/strict';
import { HISTORY_LIMIT, appendEntry, emptyHistory, findEntry, markUndone, newEntry, planUndoBuy, planUndoSell, visibleTo } from '../src/module/rules/market/history.mjs';

const buy = (o = {}) => newEntry({ id: 'b1', kind: 'buy', at: 10, actorId: 'a', total: 300, created: [{ id: 'i1', name: 'X', qty: 2 }, { id: 'i2', name: 'Y', qty: 1 }], ...o });
const sell = (o = {}) => newEntry({ id: 's1', kind: 'sell', at: 10, actorId: 'a', total: 500, removed: { itemId: 'i9', name: 'Z', qty: 1 }, ...o });

test('history: cap, newest first, who sees what', () => {
    let h = emptyHistory();
    for (let i = 0; i < HISTORY_LIMIT + 5; i++) h = appendEntry(h, buy({ id: `e${i}`, actorId: i % 2 ? 'a' : 'b' }));
    assert.equal(h.entries.length, HISTORY_LIMIT);
    assert.equal(visibleTo(h, { isGM: true })[0].id, `e${HISTORY_LIMIT + 4}`);
    assert.ok(visibleTo(h, { isGM: false, actorIds: ['a'] }).every((e) => e.actorId === 'a'));
    assert.equal(visibleTo(h, { isGM: false, actorIds: [] }).length, 0);
    assert.equal(findEntry(h, 'nope'), null);
    assert.equal(findEntry(markUndone(h, 'e10', 99), 'e10').undoneAt, 99);
});

test('undo buy: needs every created item still there', () => {
    const items = new Map([['i1', 2], ['i2', 3]]);
    const ok = planUndoBuy({ entry: buy(), items });
    assert.deepEqual([ok.ok, ok.refund], [true, 300]);
    assert.deepEqual(ok.ops, [{ itemId: 'i1', remove: 2, destroy: true }, { itemId: 'i2', remove: 1, destroy: false }]);
    assert.equal(planUndoBuy({ entry: buy(), items: new Map([['i1', 2]]) }).reason, 'items-gone');
    assert.equal(planUndoBuy({ entry: buy(), items: new Map([['i1', 1], ['i2', 1]]) }).reason, 'items-changed');
    assert.equal(planUndoBuy({ entry: buy({ undoneAt: 5 }), items }).reason, 'undone');
    assert.equal(planUndoBuy({ entry: sell(), items }).reason, 'wrong-kind');
});

test('undo sell: the proceeds must still be there; restore as quantity or as a new item', () => {
    assert.deepEqual(planUndoSell({ entry: sell(), balance: 500 }), { ok: true, take: 500, restore: 'create', qty: 1 });
    assert.equal(planUndoSell({ entry: sell(), balance: 500, existing: 2 }).restore, 'quantity');
    assert.equal(planUndoSell({ entry: sell(), balance: 499 }).reason, 'funds');
    assert.equal(planUndoSell({ entry: sell({ undoneAt: 1 }), balance: 999 }).reason, 'undone');
    assert.equal(planUndoSell({ entry: buy(), balance: 999 }).reason, 'wrong-kind');
});
