import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import yaml from 'js-yaml';

const ROOT = new URL('../src/packs', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : f.endsWith('.yml') ? [join(d, f)] : []));

test('compendium sources contain no German umlauts: descriptions stay English', () => {
    const hits = [];
    for (const f of walk(ROOT)) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/[äöüÄÖÜß]/.test(l)) hits.push(`${f.replace(ROOT, '')}:${i + 1}`); });
    assert.deepEqual(hits, []);
});

test('the texts that the build adds to the compendia (src/data) are English where they become descriptions', () => {
    const entries = yaml.load(readFileSync(new URL('../src/data/im-equipment.yml', import.meta.url), 'utf8'));
    for (const e of entries.filter((x) => x.new)) assert.ok(e.fluffEn && e.ruleEn, e.name);
});
