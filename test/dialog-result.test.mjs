import test from 'node:test';
import assert from 'node:assert/strict';
import { resultSummary } from '../src/module/rules/roll-summary.mjs';
import { recall, snapshot } from '../src/module/rules/dialog-memory.mjs';

test('Result of the dialog: base plus every modifier is the target', () => {
    const r = resultSummary(41, { attack: 10, difficulty: 0, aim: 10, modifier: -5 }, 15);
    assert.equal(r.target, 56);
    assert.deepEqual(r.lines.map((l) => l.value), [10, 10, -5]);
    assert.match(r.text, /= 56$/);
});
test('Result: a penalty reduced by a weapon modification is shown as an adjustment, the limit of ±60 counts', () => {
    const adjusted = resultSummary(40, { difficulty: -30, modifier: -20 }, -30);
    assert.equal(adjusted.target, 10);
    assert.equal(adjusted.lines.at(-1).value, 20);
    assert.equal(resultSummary(40, { a: 50, b: 40 }, 60).target, 100);
});
test('Dialog memory: same combat only, nothing for the defaults', () => {
    const s = snapshot({ visibility: 'poor', difficulty: -10, modifier: 5 }, 'c1');
    assert.deepEqual(recall(s, 'c1'), { visibility: 'poor', difficulty: -10, modifier: 5 });
    assert.equal(recall(s, 'c2'), null);
    assert.equal(recall(s, null), null);
    assert.equal(recall(snapshot({}, null), null), null);
    assert.equal(recall(null, null), null);
});
