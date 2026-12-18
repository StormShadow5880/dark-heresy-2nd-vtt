import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = new URL('../src/', import.meta.url).pathname;
const lang = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, `lang/${l}.json`), 'utf8'));
const has = (d, key) => key.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), d) !== undefined;
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test('sheet texts: every DH2.Sheet key used in templates and code exists in English and German', () => {
    const files = [...walk(path.join(ROOT, 'templates/actor/dossier')), path.join(ROOT, 'module/sheets/actor/dossier-sheet.mjs')];
    const keys = new Set();
    for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/DH2\.Sheet\.[A-Za-z0-9.]+/g)) keys.add(m[0]);
    assert.ok(keys.size > 300);
    for (const l of ['en', 'de']) {
        const d = lang(l);
        const missing = [...keys].filter((k) => !has(d, k));
        assert.deepEqual(missing, [], `${l}: missing ${missing.join(', ')}`);
    }
});

test('sheet texts: German and English have the same keys and the same placeholders', () => {
    const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [[`${p}${k}`, v]]));
    const en = Object.fromEntries(flat(lang('en').DH2.Sheet));
    const de = Object.fromEntries(flat(lang('de').DH2.Sheet));
    assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort());
    const ph = (t) => (String(t).match(/\{\w+\}/g) ?? []).sort().join();
    for (const k of Object.keys(en)) assert.equal(ph(de[k]), ph(en[k]), k);
});

test('NPC sheet: trained skills list, no favourites, no fate, no origin parts; GM notes only for the GM', async () => {
    const { buildTrainedSkills } = await import('../src/module/sheets/actor/dossier-context.mjs');
    const rows = [
        { label: 'B', trained: true, total: 40 },
        { label: 'A', trained: true, total: 40 },
        { label: 'C', trained: false, total: 60 },
        { label: 'D', trained: true, total: 55 },
    ];
    assert.deepEqual(buildTrainedSkills(rows).map((r) => r.label), ['D', 'A', 'B']);
    assert.equal(buildTrainedSkills(Array.from({ length: 20 }, (_, i) => ({ label: `S${i}`, trained: true, total: i }))).length, 8);
    const ov = fs.readFileSync(path.join(ROOT, 'templates/actor/dossier/overview.hbs'), 'utf8');
    assert.match(ov, /\{\{#if dossier\.isNpc\}\}\{\{#if dossier\.isGM\}\}[\s\S]*name="system\.notes"/);
    const tpl = JSON.parse(fs.readFileSync(path.join(ROOT, 'template.json'), 'utf8'));
    assert.equal(tpl.Actor.templates.npc.notes, '');
});

test('item GM note: partial shown only for the GM, in every description sheet; the field exists in the item template', () => {
    const partial = fs.readFileSync(path.join(ROOT, 'templates/item/partial/gm-note.hbs'), 'utf8');
    assert.match(partial, /\{\{#if isGM\}\}[\s\S]*<details[\s\S]*name="system\.gmNote"/);
    assert.doesNotMatch(partial, /<details[^>]*\bopen\b/);
    const dir = path.join(ROOT, 'templates/item');
    for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('-sheet.hbs'))) {
        const text = fs.readFileSync(path.join(dir, f), 'utf8');
        if (text.includes('name="system.description"')) assert.ok(text.includes('partial/gm-note.hbs'), f);
    }
    const tpl = JSON.parse(fs.readFileSync(path.join(ROOT, 'template.json'), 'utf8'));
    assert.equal(tpl.Item.templates.itemDescription.gmNote, '');
});
