import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate, buildTable, averageMoney, TIER_WEIGHT } from '../src/module/rules/loot/table-builder.mjs';

test('allocate: sums exactly, every entry at least 1, proportional', () => {
    for (const [w, total] of [[[1, 1, 1], 100], [[40, 7, 4, 2.5, 0.4], 62], [[1], 5], [[5, 5], 2]]) {
        const out = allocate(w, total);
        assert.equal(out.reduce((a, b) => a + b, 0), total);
        assert.ok(out.every((n) => n >= 1));
    }
    const out = allocate([30, 10], 41);
    assert.ok(out[0] > out[1] * 2);
    assert.throws(() => allocate([1, 1, 1], 2));
    assert.deepEqual(allocate([], 10), []);
});

const lookup = (pack, name) => ({ A: { availability: 'Abundant' }, B: { availability: 'Rare' }, C: { availability: 'Very Rare' } }[name] ?? null);

test('buildTable: contiguous 1-100, nothing, money, then items from common to rare, by availability', () => {
    const t = buildTable({ type: 'x', nothing: 20, money: [[10, '1d10*5']], pool: [['p', 'C'], ['p', 'A'], ['p', 'B']] }, lookup);
    assert.equal(t.rows[0].kind, 'none');
    assert.equal(t.rows[1].kind, 'money');
    assert.deepEqual(t.rows.slice(2).map((r) => r.name), ['A', 'B', 'C']);
    let next = 1;
    for (const r of t.rows) { assert.equal(r.from, next); next = r.to + 1; }
    assert.equal(next, 101);
    const size = (n) => { const r = t.rows.find((x) => x.name === n); return r.to - r.from + 1; };
    assert.ok(size('A') > size('B') && size('B') > size('C'));
});

test('buildTable: unknown or doubled items and a too small remainder are errors', () => {
    assert.throws(() => buildTable({ type: 'x', nothing: 10, pool: [['p', 'Nope']] }, lookup), /not in pack/);
    assert.throws(() => buildTable({ type: 'x', nothing: 10, pool: [['p', 'A'], ['p', 'A']] }, lookup), /twice/);
    assert.throws(() => buildTable({ type: 'x', nothing: 99, pool: [['p', 'A'], ['p', 'B']] }, lookup), /no room/);
    assert.throws(() => buildTable({ type: 'x', nothing: 50, money: [], pool: [] }, lookup), /ends at 50/);
});

test('average money and the weight table', () => {
    assert.equal(averageMoney([{ kind: 'money', from: 1, to: 50, formula: '1d10*10' }]), 27.5);
    assert.ok(TIER_WEIGHT.common > TIER_WEIGHT.rare);
});
