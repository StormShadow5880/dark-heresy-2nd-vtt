import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';

// docs/talents-traits-audit.md lists every talent and trait of the packs (a new item must be added to the audit)
const names = (file) => fs.readFileSync(file, 'utf8').split(/^---\s*$/m).map((x) => x.trim()).filter(Boolean).map((x) => yaml.load(x).name);
const doc = fs.readFileSync(new URL('../docs/talents-traits-audit.md', import.meta.url), 'utf8');
const rowOf = (name) => doc.split('\n').some((l) => l.startsWith(`| ${name} |`));

test('every talent is in the audit', () => {
    const missing = names('src/packs/talents/talents.yml').filter((n) => !rowOf(n));
    assert.deepEqual(missing, []);
});
test('every trait is in the audit', () => {
    const missing = names('src/packs/traits/traits.yml').filter((n) => !rowOf(n));
    assert.deepEqual(missing, []);
});

const concept = fs.readFileSync(new URL('../docs/talents-traits-umsetzung.md', import.meta.url), 'utf8');
test('every talent and trait has a row in the implementation concept', () => {
    const all = [...names('src/packs/talents/talents.yml'), ...names('src/packs/traits/traits.yml')];
    const missing = all.filter((n) => !concept.split('\n').some((l) => l.startsWith(`| ${n} |`)));
    assert.deepEqual(missing, []);
});
