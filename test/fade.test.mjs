import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fadeOut, FADE_MS } from '../src/module/ui/fade.mjs';

test('fadeOut marks the element and waits for the fade', async () => {
    const added = [];
    const el = { classList: { add: (c) => added.push(c) } };
    const t = Date.now();
    await fadeOut(el, 30);
    assert.deepEqual(added, ['is-closing']);
    assert.ok(Date.now() - t >= 25);
    assert.ok(FADE_MS > 0);
    await fadeOut(null); // nothing to fade
});

test('no shimmering header sweeps are left in the stylesheets; one shared fade exists', () => {
    for (const f of ['_imperial', '_clock', '_loot']) assert.doesNotMatch(fs.readFileSync(new URL(`../src/scss/ui/${f}.scss`, import.meta.url), 'utf8'), /-sweep/);
    const fade = fs.readFileSync(new URL('../src/scss/ui/_fade.scss', import.meta.url), 'utf8');
    assert.match(fade, /dh-clock-menu/);
    assert.match(fade, /is-closing/);
});
