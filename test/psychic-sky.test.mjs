import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/module/rules/psychic-sky.mjs';
import { DISCIPLINE_LIST } from '../src/module/rules/psychic-tree.mjs';

test('every discipline has its own figure with a latin name, stars and lines inside the box', () => {
    assert.deepEqual([...S.SKY_IDS].sort(), DISCIPLINE_LIST.map((d) => d.id).sort());
    const names = new Set();
    for (const id of S.SKY_IDS) {
        const f = S.placeFigure(id, 1000, 700);
        assert.ok(f.latin && f.title && f.stars.length >= 12 && f.lines.length >= 10 && f.outline.startsWith('M '));
        names.add(f.latin);
        for (const s of f.stars) assert.ok(s.x >= 0 && s.x <= 1000 && s.y >= 0 && s.y <= 700, `${id} star inside the map`);
        assert.ok(f.stars.some((s) => s.big), `${id} has a brightest star`);
        // every line joins two existing stars: no NaN
        assert.ok(f.lines.every((l) => /^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/.test(l)));
    }
    assert.equal(names.size, 5);
    assert.equal(S.placeFigure('nothing', 1000, 700), null);
});

test('the figure is scaled into maps of other sizes and stays centred', () => {
    const f = S.placeFigure('divination', 1000, 560);
    const xs = f.stars.map((s) => s.x);
    assert.ok(Math.min(...xs) > 0 && Math.max(...xs) < 1000);
    assert.ok(f.stars.every((s) => s.y > 0 && s.y < 560));
});

test('smoothPath draws a curve through all points; a single point gives nothing', () => {
    assert.match(S.smoothPath([[0, 0], [10, 10], [20, 0]]), /^M 0 0 C .* C /);
    assert.equal(S.smoothPath([[1, 1]]), '');
});

test('the same discipline always gets the same sky; different ones differ', () => {
    assert.deepEqual(S.skyStars('biomancy', 1000, 600), S.skyStars('biomancy', 1000, 600));
    assert.notDeepEqual(S.skyStars('biomancy', 1000, 600), S.skyStars('pyromancy', 1000, 600));
    assert.deepEqual(S.dustBand('telepathy', 1000, 600), S.dustBand('telepathy', 1000, 600));
    assert.equal(S.dustBand('x', 1000, 600, 50).length, 50);
});

test('star classes: some bright stars with spikes, most faint', () => {
    const st = S.skyStars('divination', 1000, 600, 400);
    assert.ok(st.some((s) => s.spike) && st.filter((s) => s.spike).length < st.length / 4);
    assert.ok(st.every((s) => s.r > 0 && s.o > 0 && s.o <= 1 && /^#/.test(s.tint)));
});

test('astrolabe grid: four rings, twelve spokes, ticks every 5 degrees, labels', () => {
    const g = S.chartGrid(1000, 600);
    assert.equal(g.rings.length, 4);
    assert.ok(g.rings.every((r, i, a) => i === 0 || r > a[i - 1]));
    assert.equal(g.spokes.length, 12);
    assert.equal(g.ticks.split('M ').filter(Boolean).length, 72);
    assert.equal(g.labels.length, 12);
});

test('two shooting stars with a pause between', () => {
    const s = S.shootingStars('pyromancy', 1000, 600);
    assert.equal(s.length, 2);
    assert.ok(s[1].delay - s[0].delay >= 5);
});

test('bright stars carry a closed spike path', () => {
    const st = S.skyStars('biomancy', 1000, 600, 300).filter((s) => s.spike);
    assert.ok(st.length > 0 && st.every((s) => /^M .* Z$/.test(s.spikePath)));
    assert.match(S.spikeOf(10), /^M 0 -10 /);
});
