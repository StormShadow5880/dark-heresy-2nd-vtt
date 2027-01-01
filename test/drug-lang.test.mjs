import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DRUGS } from '../src/module/rules/drug-data.mjs';

const load = (l) => JSON.parse(readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8')).DH2.Drugs;
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
const en = load('en');
const de = load('de');

test('drug texts: German and English have the same keys, none empty', () => {
    assert.deepEqual(flat(de).sort(), flat(en).sort());
    for (const [k, v] of [...flat(en).map((k) => [k, k.split('.').reduce((a, p) => a[p], en)]), ...flat(de).map((k) => ['de ' + k, k.split('.').reduce((a, p) => a[p], de)])]) assert.ok(String(v).trim(), k);
});

test('drug texts: placeholders match in both languages', () => {
    const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
    for (const k of flat(en)) {
        const get = (o) => k.split('.').reduce((a, p) => a[p], o);
        assert.equal(ph(get(de)), ph(get(en)), k);
    }
});

test('every text the code asks for exists', () => {
    const src = readFileSync(new URL('../src/module/combat/drug-use.mjs', import.meta.url), 'utf8');
    const has = (key) => key.split('.').reduce((a, p) => a?.[p], en) !== undefined;
    const missing = [];
    for (const m of src.matchAll(/\bT\('([A-Za-z.]+)'/g)) if (!has(m[1])) missing.push(m[1]);
    for (const unit of ['rounds', 'minutes', 'hours']) if (!has(`Unit.${unit}`)) missing.push(`Unit.${unit}`);
    for (const a of ['half', 'full', 'none']) if (!has(`Action.${a}`)) missing.push(`Action.${a}`);
    for (const c of ['stunned', 'bleeding']) if (!has(`Removed.${c}`)) missing.push(`Removed.${c}`);
    for (const d of Object.values(DRUGS)) for (const f of [d.after?.effect, d.after?.failEffect]) if (f) for (const key of [`Label.${f.label}`, `Note.${f.label}`]) if (!has(key)) missing.push(key);
    assert.deepEqual(missing, []);
    // the templates
    for (const file of ['combat', 'gear']) {
        const tpl = readFileSync(new URL(`../src/templates/actor/dossier/${file}.hbs`, import.meta.url), 'utf8');
        for (const m of tpl.matchAll(/DH2\.Drugs\.([A-Za-z.]+)/g)) assert.ok(has(m[1]), m[1]);
    }
});

test('the character sheet reads the drug effects (guard against losing the hook)', () => {
    const src = readFileSync(new URL('../src/module/documents/acolyte.mjs', import.meta.url), 'utf8');
    assert.match(src, /drugMods\(/);
    assert.match(src, /drug\.ignoreFatigue/);
    assert.match(src, /drug\.bonus\[name\]/);
    assert.match(src, /drug\.testPenalty\[name\]/);
    assert.match(src, /psyRating/);
    const cond = readFileSync(new URL('../src/module/combat/conditions.mjs', import.meta.url), 'utf8');
    assert.match(cond, /stunImmune/);
});
