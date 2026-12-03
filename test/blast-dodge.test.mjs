import test from 'node:test';
import assert from 'node:assert/strict';
import { dodgeDestination, outsideCircle } from '../src/module/rules/blast-dodge.mjs';

const centre = { x: 1000, y: 1000 };
const tok = (x, y, s = 100) => ({ x, y, width: s, height: s });

test('token east of the centre ends outside the circle, same row', () => {
    const t = tok(1100, 950);
    const d = dodgeDestination({ centre, token: t, radiusPx: 300 });
    assert.equal(d.y, 950);
    assert.ok(outsideCircle({ centre, token: { ...t, ...d }, radiusPx: 300 }));
});

test('token on the centre goes east', () => {
    const t = tok(950, 950);
    const d = dodgeDestination({ centre, token: t, radiusPx: 200 });
    assert.equal(d.y, 950);
    assert.ok(d.x > 950);
    assert.ok(outsideCircle({ centre, token: { ...t, ...d }, radiusPx: 200 }));
});

test('diagonal and large token stay outside, also with grid snap', () => {
    for (const [x, y, s] of [[800, 800, 100], [1150, 780, 200], [700, 1100, 100]]) {
        const t = tok(x, y, s);
        for (const gridPx of [0, 100]) {
            const d = dodgeDestination({ centre, token: t, radiusPx: 250, gridPx });
            assert.ok(outsideCircle({ centre, token: { ...t, ...d }, radiusPx: 250 }), `${x},${y},${s},${gridPx}`);
            if (gridPx) assert.equal(d.x % 100, 0);
        }
    }
});

test('no sensible input gives null', () => {
    assert.equal(dodgeDestination({ centre, token: tok(0, 0), radiusPx: 0 }), null);
    assert.equal(dodgeDestination({}), null);
});
