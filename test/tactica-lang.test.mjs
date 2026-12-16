import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const lang = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/lang/${l}.json`), 'utf8')).DH2.Tactica;
const get = (o, key) => key.split('.').reduce((x, k) => x?.[k], o);
const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));

test('German and English have the same Tactica keys, none empty', () => {
    const de = lang('de');
    const en = lang('en');
    assert.deepEqual(flat(de).sort(), flat(en).sort());
    for (const k of flat(de)) assert.ok(String(get(de, k)).length > 0 && String(get(en, k)).length > 0, k);
});

test('every static key used by the Tactica code exists in both languages; dynamic groups are complete', () => {
    const dir = path.join(ROOT, 'src/module/tactica');
    const keys = new Set();
    for (const f of fs.readdirSync(dir)) {
        const text = fs.readFileSync(path.join(dir, f), 'utf8');
        for (const m of text.matchAll(/\bT\('([A-Za-z0-9.\-]+)'/g)) keys.add(m[1]);
    }
    for (const l of ['de', 'en']) for (const k of keys) assert.notEqual(get(lang(l), k), undefined, `${l}: ${k}`);
    const groups = { Role: ['troop', 'elite', 'master'], Origin: ['rulebook', 'campaign', 'manual', 'estimate', 'none'], Diff: ['trivial', 'light', 'moderate', 'balanced', 'hard', 'veryHard', 'extreme'], Goal: ['trivial', 'light', 'moderate', 'balanced', 'hard', 'veryHard', 'extreme', 'custom'], Trigger: ['start', 'round', 'manual'], Step: ['-1', '0', '1'], Tab: ['planner', 'database', 'threat'], Warn: ['many-enemies', 'single-heavy', 'only-elite', 'estimated', 'no-source', 'unrated', 'elite-guide'], NoEstimate: ['no-references', 'too-few-comparable', 'low-coverage'], Area: ['offense', 'defense', 'economy', 'special', 'mobility'], Menu: ['new', 'open', 'duplicate', 'import', 'export', 'delete'] };
    for (const l of ['de', 'en']) for (const [g, list] of Object.entries(groups)) for (const k of list) assert.ok(get(lang(l), `${g}.${k}`), `${l}: ${g}.${k}`);
});
