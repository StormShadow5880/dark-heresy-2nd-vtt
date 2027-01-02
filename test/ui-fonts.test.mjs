import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
const files = walk(new URL('../src/scss', import.meta.url).pathname).filter((f) => f.endsWith('.scss'));

test('one type system: only the two tokens (title, text), icon fonts and the handwriting of the notes are named in the stylesheets', () => {
    const allowed = /Font Awesome|Material Icons|La Belle Aurore|Segoe Script/;
    const bad = [];
    for (const f of files) {
        if (f.endsWith('_tokens.scss')) continue; // the one place where the families are defined
        readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
            if (/font(-family)?\s*:/.test(line) && /['"]|Georgia|serif|cursive/.test(line.split(':').slice(1).join(':')) && !allowed.test(line) && !/var\(--ds-font/.test(line)) bad.push(`${f.split('/src/')[1]}:${i + 1} ${line.trim()}`);
        });
    }
    assert.deepEqual(bad, []);
});

test('the legacy and codex stylesheets use the shared font tokens, and no web font is fetched from the internet', () => {
    const read = (p) => readFileSync(new URL(`../src/scss/${p}`, import.meta.url), 'utf8');
    assert.match(read('sheets/_codex.scss'), /\$cx-title: var\(--ds-font-title\)/);
    assert.match(read('_fonts.scss'), /\$font-family-general: var\(--ds-font\)/);
    assert.doesNotMatch(read('dark-heresy-2nd.scss'), /fonts\.googleapis\.com\/css/);
});

test('creator: refused and dropped purchases have texts in both languages', () => {
    for (const l of ['en', 'de']) {
        const c = JSON.parse(readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8')).DH2.Creator;
        for (const k of ['PurchaseRefused', 'PurchaseDropped']) assert.match(c[k], /\{name\}.*\{reason\}/);
    }
});

test('ticket comments: Edit and Delete stay on ONE line next to the date (no extra header row)', () => {
    const css = readFileSync(new URL('../src/scss/ui/_tickets.scss', import.meta.url), 'utf8');
    const cact = css.slice(css.indexOf('.tk-cact {'), css.indexOf('.tk-cact {') + 260);
    assert.match(cact, /display: inline-flex/);
    assert.match(cact, /flex-wrap: nowrap/);
    assert.match(cact, /white-space: nowrap/);
});
