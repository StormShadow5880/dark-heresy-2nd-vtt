import test from 'node:test';
import assert from 'node:assert/strict';
import * as A from '../src/module/rules/art-picker.mjs';

test('file check: only png / jpeg / webp, not empty, not above the limit', () => {
    assert.deepEqual(A.checkFile({ type: 'image/png', size: 1000 }), { ok: true, reason: '' });
    assert.equal(A.checkFile({ type: 'image/gif', size: 1000 }).reason, 'type');
    assert.equal(A.checkFile({ type: 'image/webp', size: A.MAX_BYTES + 1 }).reason, 'size');
    assert.equal(A.checkFile({ type: 'image/png', size: 0 }).reason, 'empty');
    assert.equal(A.checkFile(null).reason, 'empty');
    assert.equal(A.checkFile({ type: 'image/webp', size: A.MAX_BYTES }).ok, true);
});

test('folder and file names are safe path segments', () => {
    assert.equal(A.userFolder('Grégor K.'), 'dark-heresy-art/gregor-k');
    assert.equal(A.userFolder('../../etc'), 'dark-heresy-art/etc');
    assert.equal(A.userFolder('???'), 'dark-heresy-art/user');
    assert.equal(A.userFolder(''), 'dark-heresy-art/user');
    assert.equal(A.fileName('Adeptus Arbites Arbitrator', 'portrait', 20261225101530), 'adeptus-arbites-arbitrator-portrait-20261225101530.webp');
    assert.equal(A.fileName('X/../Y', 'token', '2026-12-25'), 'x-y-token-20261225.webp');
});

test('image paths and browse lists', () => {
    assert.equal(A.isImagePath('a/b/Bild.WEBP'), true);
    assert.equal(A.isImagePath('a/b/notes.txt'), false);
    assert.deepEqual(A.listImages(['d/b%20x.png', 'd/a.jpg', 'd/c.txt']).map((i) => i.name), ['a.jpg', 'b x.png']);
});

test('output size keeps the aspect and the longer side', () => {
    assert.deepEqual(A.outputSize(3 / 4), { w: 768, h: 1024 });
    assert.deepEqual(A.outputSize(1), { w: 1024, h: 1024 });
    assert.deepEqual(A.outputSize(2, 800), { w: 800, h: 400 });
});

test('crop rectangle: covers the frame, stays inside the image, zoom narrows it', () => {
    const base = { imgW: 2048, imgH: 2730, aspect: 3 / 4 };
    const r1 = A.cropRect({ ...base, zoom: 1 });
    assert.ok(Math.abs(r1.sw / r1.sh - 0.75) < 1e-9);
    assert.ok(r1.sx >= 0 && r1.sy >= 0 && r1.sx + r1.sw <= 2048 + 1e-9 && r1.sy + r1.sh <= 2730 + 1e-9);
    const r2 = A.cropRect({ ...base, zoom: 2 });
    assert.ok(Math.abs(r2.sw - r1.sw / 2) < 1e-6);
    // a wide image: the height is covered, the width is cut
    const w = A.cropRect({ imgW: 4000, imgH: 1000, aspect: 1, zoom: 1 });
    assert.deepEqual([w.sw, w.sh], [1000, 1000]);
    // a centre far outside is pulled back inside
    const edge = A.cropRect({ imgW: 4000, imgH: 1000, aspect: 1, zoom: 1, cx: 5, cy: 5 });
    assert.deepEqual([edge.sx, edge.sy], [3000, 0]);
    // zoom below 1 is 1
    assert.deepEqual(A.cropRect({ ...base, zoom: 0.2 }), r1);
});

test('panning moves the centre against the drag and stays in 0..1', () => {
    const s = { imgW: 2000, imgH: 2000, aspect: 1, zoom: 2, cx: 0.5, cy: 0.5 };
    const p = A.panCentre(s, 50, 0, 300, 300); // drag right: the picture moves right, the visible part moves left
    assert.ok(p.cx < 0.5 && p.cy === 0.5);
    const far = A.panCentre(s, -100000, 100000, 300, 300);
    assert.ok(far.cx >= 0 && far.cx <= 1 && far.cy >= 0 && far.cy <= 1);
});

test('what the sheet sets for each target', () => {
    assert.deepEqual(A.updatesFor('portrait', 'p.webp'), { img: 'p.webp' });
    assert.deepEqual(A.updatesFor('token', 't.webp'), { 'prototypeToken.texture.src': 't.webp' });
    assert.deepEqual(A.updatesFor('both', 'b.webp'), { img: 'b.webp', 'prototypeToken.texture.src': 'b.webp', 'prototypeToken.texture.fit': 'cover' });
    assert.equal(A.aspectFor('token'), 1);
    assert.equal(A.aspectFor('both'), 0.75);
});
