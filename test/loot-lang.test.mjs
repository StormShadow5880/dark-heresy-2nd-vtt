import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const load = (l) => JSON.parse(fs.readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8')).DH2.Loot;
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const files = ['../src/module/loot/loot-window.mjs', '../src/module/loot/loot-service.mjs'].map((f) => fs.readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
const keys = new Set([...files.matchAll(/\bT\('([A-Za-z.]+)'/g)].map((m) => m[1]));
for (const s of ['draft', 'open', 'closed']) keys.add(`Status.${s}`);
for (const r of ['closed', 'line', 'amount', 'taken', 'exceeds', 'not-open', 'actor', 'other']) keys.add(`Rejected.${r}`);

test('every text key of the treasure board exists in German and English with the same placeholders', () => {
    const de = load('de');
    const en = load('en');
    for (const k of keys) {
        const a = get(de, k);
        const b = get(en, k);
        assert.equal(typeof a, 'string', `de ${k}`);
        assert.equal(typeof b, 'string', `en ${k}`);
        const ph = (t) => (t.match(/\{\w+\}/g) ?? []).sort().join(',');
        assert.equal(ph(a), ph(b), `placeholders of ${k}`);
    }
});

test('the board rejection reasons of the rules all have a text', () => {
    const rules = fs.readFileSync(new URL('../src/module/rules/loot/board.mjs', import.meta.url), 'utf8');
    const reasons = new Set([...rules.matchAll(/reason: '([a-z-]+)'/g)].map((m) => m[1]));
    const en = load('en');
    for (const r of reasons) assert.ok(typeof en.Rejected[r] === 'string' || r === 'taken', `Rejected.${r}`);
});

test('the board windows and the tool button repaint on the FIRST save too (createSetting), not only on updates', () => {
    for (const f of ['../src/module/loot/loot-window.mjs', '../src/module/loot/loot-service.mjs']) {
        const code = fs.readFileSync(new URL(f, import.meta.url), 'utf8');
        assert.match(code, /'createSetting', 'updateSetting'/, f);
    }
});
