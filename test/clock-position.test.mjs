import test from 'node:test';
import assert from 'node:assert/strict';
import { clockTop, BASE_TOP, GAP } from '../src/module/rules/clock-position.mjs';

const rect = (top, bottom, width = 800) => ({ top, bottom, height: bottom - top, width });

test('clock position: top edge without a tracker bar, below it when there is one', () => {
    assert.equal(clockTop({ rects: [] }), BASE_TOP);
    assert.equal(clockTop({ rects: [rect(0, 120)] }), 120 + GAP);
    assert.equal(clockTop({ rects: [rect(0, 90), rect(0, 140)] }), 140 + GAP, 'the lowest one counts');
});

test('clock position: hidden, empty or bottom-docked elements do not push the bar', () => {
    assert.equal(clockTop({ rects: [rect(0, 0)] }), BASE_TOP);
    assert.equal(clockTop({ rects: [{ top: 0, bottom: 100, height: 100, width: 0 }] }), BASE_TOP);
    assert.equal(clockTop({ rects: [rect(700, 820)] }), BASE_TOP);
    assert.equal(clockTop({ rects: [null] }), BASE_TOP);
});

test('clock position: "top" ignores the tracker, the manual offset is always added and never negative', () => {
    assert.equal(clockTop({ mode: 'top', rects: [rect(0, 120)] }), BASE_TOP);
    assert.equal(clockTop({ mode: 'top', manualOffset: 30 }), BASE_TOP + 30);
    assert.equal(clockTop({ rects: [rect(0, 120)], manualOffset: 10 }), 120 + GAP + 10);
    assert.equal(clockTop({ manualOffset: -50 }), BASE_TOP);
    assert.equal(clockTop({ manualOffset: 'x' }), BASE_TOP);
});
