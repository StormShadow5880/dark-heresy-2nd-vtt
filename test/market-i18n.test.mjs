import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCATION_KINDS, TRADE_TAGS, WORLD_TYPES } from '../src/module/rules/market/worlds.mjs';
import { PROFILE_KEYS } from '../src/module/rules/market/profiles.mjs';
import { STATUS } from '../src/module/rules/market/availability.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const lang = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/lang/${l}.json`), 'utf8')).DH2.Market;
const at = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);

for (const l of ['en', 'de']) {
    test(`Manufactorum texts (${l}): every world type, kind, profile, tag and status has a label`, () => {
        const m = lang(l);
        for (const t of WORLD_TYPES) assert.equal(typeof m.Type[t.key], 'string', `Type.${t.key}`);
        for (const k of LOCATION_KINDS) assert.equal(typeof m.Kind[k.key], 'string', `Kind.${k.key}`);
        for (const k of PROFILE_KEYS) assert.equal(typeof m.Profile[k], 'string', `Profile.${k}`);
        for (const k of TRADE_TAGS) assert.equal(typeof m.Tag[k], 'string', `Tag.${k}`);
        for (const k of STATUS) assert.equal(typeof m.RowStatus[k], 'string', `RowStatus.${k}`);
    });

    test(`Manufactorum texts (${l}): every key the code asks for exists`, () => {
        const m = lang(l);
        const files = fs.readdirSync(path.join(ROOT, 'src/module/market')).map((f) => path.join(ROOT, 'src/module/market', f)).concat(path.join(ROOT, 'src/module/actions/market-order-flow.mjs'));
        const missing = [];
        for (const f of files) {
            const src = fs.readFileSync(f, 'utf8');
            for (const x of src.matchAll(/\bT\(\s*'([A-Za-z0-9_.-]+)'/g)) if (typeof at(m, x[1]) !== 'string') missing.push(`${path.basename(f)}: ${x[1]}`);
            for (const x of src.matchAll(/tr\(\s*'DH2\.Market\.([A-Za-z0-9_.-]+)'/g)) if (typeof at(m, x[1]) !== 'string') missing.push(`${path.basename(f)}: ${x[1]}`);
        }
        assert.deepEqual(missing, []);
    });
}

test('German and English have the same Manufactorum keys', () => {
    const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    assert.deepEqual(flat(lang('en')).sort(), flat(lang('de')).sort());
});
