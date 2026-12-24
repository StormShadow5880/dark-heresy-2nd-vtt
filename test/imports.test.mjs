import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';

const ROOT = new URL('../src/module', import.meta.url).pathname;
const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : f.endsWith('.mjs') ? [join(dir, f)] : []));

test('every relative import (static and dynamic) points to a file that exists', () => {
    const missing = [];
    for (const file of walk(ROOT)) {
        const src = readFileSync(file, 'utf8');
        for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"](\.[^'"]+)['"]/g)) {
            if (!existsSync(resolve(dirname(file), m[1]))) missing.push(`${file.replace(ROOT, '')}: ${m[1]}`);
        }
    }
    assert.deepEqual(missing, []);
});
