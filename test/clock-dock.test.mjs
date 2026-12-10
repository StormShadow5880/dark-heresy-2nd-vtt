import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPlace, defaultPlace, hasPlace, needsAttention, showsPill, DOCK_MARGIN, DEFAULT_TOP } from '../src/module/rules/clock-dock.mjs';

test('the clock window stays on the screen, whatever place was saved', () => {
    const size = { width: 300, height: 60 };
    const screen = { vw: 1200, vh: 800 };
    assert.deepEqual(clampPlace({ x: 100, y: 120 }, size, screen), { x: 100, y: 120 });
    // saved on a bigger monitor
    assert.deepEqual(clampPlace({ x: 3000, y: 2000 }, size, screen), { x: 1200 - 300 - DOCK_MARGIN, y: 800 - 60 - DOCK_MARGIN });
    // dragged beyond the top left
    assert.deepEqual(clampPlace({ x: -50, y: -9 }, size, screen), { x: DOCK_MARGIN, y: DOCK_MARGIN });
    // wider than the screen: it sticks to the left edge, never negative
    assert.equal(clampPlace({ x: 400, y: 10 }, { width: 2000, height: 60 }, screen).x, DOCK_MARGIN);
    // nonsense saved: the margin, not NaN
    assert.deepEqual(clampPlace({ x: 'a', y: undefined }, size, screen), { x: DOCK_MARGIN, y: DOCK_MARGIN });
});

test('a window that was never moved is centred below the top row', () => {
    assert.deepEqual(defaultPlace({ width: 300 }, { vw: 1000 }), { x: 350, y: DEFAULT_TOP });
    assert.equal(hasPlace({ x: 10, y: 20 }), true);
    assert.equal(hasPlace({ x: null, y: null }), false);
    assert.equal(hasPlace(null), false);
    assert.equal(hasPlace({}), false);
});

test('the pill opens by itself when the GM has to decide something', () => {
    assert.equal(needsAttention({ status: 'encounter' }, true), true);
    assert.equal(needsAttention({ status: 'recovery' }, true), true);
    assert.equal(needsAttention({ status: 'running' }, true), false);
    // players are never asked to decide
    assert.equal(needsAttention({ status: 'encounter' }, false), false);
    assert.equal(needsAttention(null, true), false);
    assert.equal(showsPill({ compact: true, attention: false }), true);
    assert.equal(showsPill({ compact: true, attention: true }), false);
    assert.equal(showsPill({ compact: false, attention: false }), false);
});
