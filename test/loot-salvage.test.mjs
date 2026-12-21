import test from 'node:test';
import assert from 'node:assert/strict';
import { rowStatus, overviewRow, editRow, oneClick, withoutTaken } from '../src/module/rules/loot/salvage.mjs';

test('overview: the table of the task', () => {
    assert.equal(overviewRow({ tokenName: 'K1', record: { lootCause: 'bolt', hitLocation: 'Head' } }).status, 'auto');
    assert.equal(overviewRow({ tokenName: 'K2', record: { lootCause: 'flame', areaOfEffect: true } }).status, 'auto');
    assert.equal(overviewRow({ tokenName: 'K3', record: { lootCause: 'chain', hitLocation: 'Body' } }).status, 'auto');
    assert.equal(overviewRow({ tokenName: 'K4' }).status, 'review');
    assert.equal(overviewRow({ tokenName: 'K5', record: { lootCause: 'poison' } }).status, 'harmless');
});
test('a cause without zone (single hit) needs a review; area does not', () => {
    assert.equal(rowStatus({ cause: 'bolt' }), 'review');
    assert.equal(rowStatus({ cause: 'bolt', area: true }), 'auto');
    assert.equal(rowStatus({ cause: 'bolt', zone: 'tail' }), 'review');
});
test('the GM completes an unknown row; one click when nothing is left to review', () => {
    const rows = [overviewRow({ tokenName: 'A', record: { lootCause: 'bolt', hitLocation: 'Head' } }), overviewRow({ tokenName: 'B' })];
    assert.equal(oneClick(rows), false);
    rows[1] = editRow(rows[1], { cause: 'laser', zone: 'body' });
    assert.equal(rows[1].status, 'auto');
    assert.equal(oneClick(rows), true);
    assert.equal(editRow(rows[1], { skip: true }).status, 'skip');
    assert.equal(editRow(rows[1], { cause: 'nonsense' }).cause, null);
});
test('items already on the board or already distributed are not added again', () => {
    const lines = [{ originKey: 'D:a' }, { originKey: 'D:b' }, { originKey: null }, { originKey: 'D:c' }];
    const left = withoutTaken(lines, new Set(['D:a']), new Set(['D:c']));
    assert.deepEqual(left.map((l) => l.originKey), ['D:b', null]);
});
