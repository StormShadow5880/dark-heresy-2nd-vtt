import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as B from '../src/module/rules/loot/board.mjs';
import { buildViewModel, filterCounts, passes } from '../src/module/rules/loot/view.mjs';
import * as H from '../src/module/loot/loot-html.mjs';

const lang = JSON.parse(fs.readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8')).DH2.Loot;
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const T = (k, p = {}) => String(get(lang, k) ?? `!${k}`).replace(/\{(\w+)\}/g, (_, n) => p[n] ?? '');
const PLAYERS = [{ userId: 'uA', actorId: 'A', name: 'Lucius', img: '', color: '#8fdac1' }, { userId: 'uB', actorId: 'B', name: 'Aiden', img: '', color: '#ceb1f1' }];

function boardWith(n, sources = 3) {
    const b = B.emptyBoard({ id: 'b1', name: 'Test' });
    for (let s = 0; s < sources; s++) {
        const items = [];
        for (let i = 0; i < Math.ceil(n / sources); i++) items.push({ name: `Ding ${s}-${i}`, type: 'gear', img: '', system: { quantity: 1, availability: 'average' } });
        B.addLines(b, B.linesFromItems(`Gegner ${s}`, items).lines);
    }
    B.openBoard(b, 1, PLAYERS);
    return b;
}
const setCond = (l, state) => { l.data.flags = { 'dark-heresy-2nd': { condition: { version: 1, state } } }; };
const vm = (b) => buildViewModel(b, { userId: 'uA', isGM: false }, () => ({}));

for (const n of [1, 10, 30, 50, 100]) {
    test(`${n} lines: one row each, no duplicates, empty groups hidden`, () => {
        const b = boardWith(n, n === 1 ? 1 : 3);
        const html = H.groupsHtml(vm(b), T, {}, new Set(), { filter: 'all' });
        const rows = html.match(/class="lb-row /g) ?? [];
        assert.equal(rows.length, b.lines.length);
        assert.equal(new Set(html.match(/data-line="[^"]+"/g)).size, b.lines.length);
    });
}

test('filters and live counts', () => {
    const b = boardWith(6, 2);
    setCond(b.lines[0], 'damaged');
    setCond(b.lines[1], 'destroyed');
    B.claimLine(b, b.lines[2].id, 'A');
    B.claimLine(b, b.lines[3].id, 'A');
    B.claimLine(b, b.lines[3].id, 'B');
    const c = filterCounts(b.lines, 'A');
    assert.equal(c.all, 6);
    assert.equal(c.damaged, 1);
    assert.equal(c.destroyed, 1);
    assert.equal(c.intact, 4);
    assert.equal(c.mine, 2);
    assert.equal(c.disputed, 1);
    assert.equal(b.lines.filter((l) => passes(l, { filter: 'damaged' })).length, 1);
    assert.equal(b.lines.filter((l) => passes(l, { hideDestroyed: true })).length, 5);
    assert.equal(b.lines.filter((l) => passes(l, { search: 'ding 1-' })).length, 3);
});

test('a filter that hides a whole source hides its group header too', () => {
    const b = boardWith(6, 2);
    setCond(b.lines[0], 'damaged');
    const html = H.groupsHtml(vm(b), T, {}, new Set(), { filter: 'damaged' });
    assert.equal((html.match(/class="lb-row /g) ?? []).length, 1);
    assert.doesNotMatch(html, /Gegner 1/);
});

test('stylesheet: two columns, one column fallback by container width, reduced motion respected', () => {
    const css = fs.readFileSync(new URL('../src/scss/ui/_loot.scss', import.meta.url), 'utf8');
    assert.match(css, /repeat\(2, minmax\(0, 1fr\)\)/);
    assert.match(css, /@container/);
    assert.match(css, /prefers-reduced-motion|no-fx|reduce-motion/);
});

import { tooltipOf } from '../src/module/rules/loot/view.mjs';
test('tooltip estimates the sale price per piece with the condition factor', () => {
    const d = (state) => ({ type: 'gear', system: { price: 100, craftsmanship: 'Common' }, flags: state ? { 'dark-heresy-2nd': { condition: { version: 1, state } } } : {} });
    assert.equal(tooltipOf({ data: d() }).estimate, 50);
    assert.equal(tooltipOf({ data: d('damaged') }).estimate, 15);
    assert.equal(tooltipOf({ data: d('destroyed') }).estimate, 3);
    assert.equal(tooltipOf({ data: { type: 'gear', system: {} } }).estimate, null);
    const html = H.tooltipHtml(tooltipOf({ data: d('damaged') }), { name: 'X' }, T);
    assert.match(html, /≈ 15/);
});
