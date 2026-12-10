import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SPECIAL_FLUFF, specialFluff } from '../src/module/rules/special-fluff.mjs';

test('every weapon quality of the compendium has a line of flavour', () => {
    const names = [...readFileSync(new URL('../src/packs/attack-specials/attack-specials.yml', import.meta.url), 'utf8').matchAll(/^name: (.+)$/gm)].map((m) => m[1].trim());
    assert.ok(names.length > 30);
    for (const n of names) assert.ok(specialFluff(n).length > 10, n);
    assert.equal(specialFluff('Nonsense'), '');
    assert.equal(Object.keys(SPECIAL_FLUFF).length, names.length);
});
