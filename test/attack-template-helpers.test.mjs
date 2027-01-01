import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Foundry's own helpers and the ones this system registers (handlebars-helpers.mjs); anything else breaks the window ("Missing helper")
const CORE = ['if', 'unless', 'each', 'with', 'else', 'eq', 'ne', 'lt', 'gt', 'lte', 'gte', 'and', 'or', 'not', 'localize', 'checked', 'selectOptions', 'disabled', 'log'];
const OWN = readFileSync(new URL('../src/module/handlebars/handlebars-helpers.mjs', import.meta.url), 'utf8').matchAll(/registerHelper\('([^']+)'/g);
const KNOWN = new Set([...CORE, ...[...OWN].map((m) => m[1])]);

test('the attack window template only uses helpers that exist', () => {
    const src = readFileSync(new URL('../src/templates/prompt/weapon-roll-prompt.hbs', import.meta.url), 'utf8');
    const used = new Set();
    for (const m of src.matchAll(/\{\{[#/]?\s*([A-Za-z][\w.]*)((?:\s[^}]*)?)\}\}/g)) {
        const [, head, rest] = m;
        // a helper is the first word when arguments follow, or the word after a block opener
        if (/^\{\{#/.test(m[0]) || rest.trim()) used.add(head);
    }
    for (const m of src.matchAll(/\{\{[^}]*\}\}/g)) for (const n of m[0].matchAll(/\(\s*([A-Za-z]\w*)\s/g)) used.add(n[1]);
    const candidates = [...used].filter((h) => !h.includes('.') && !['this', 'else'].includes(h));
    const unknown = candidates.filter((h) => !KNOWN.has(h));
    assert.deepEqual(unknown, [], `unknown helpers: ${unknown.join(', ')}`);
});
