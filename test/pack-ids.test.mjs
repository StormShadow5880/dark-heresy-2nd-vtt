import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const yaml = require('js-yaml');
const crypto = require('node:crypto');
const { deriveOrigin, ORIGINS } = require('../scripts/item-origin.cjs');
const fixture = JSON.parse(fs.readFileSync('test/fixtures/pack-ids.json', 'utf8'));

// the id assignment of the pack build (gulpfile.js compilePacks), replayed on the sources
const stableId = (pack, name, index) => crypto.createHash('sha1').update(`${pack}:${name}:${index}`).digest('base64').replace(/[^A-Za-z0-9]/g, '').slice(0, 16);
function idsOf(folder) {
    const out = [];
    const seen = new Set();
    let counter = 0;
    for (const file of fs.readdirSync(`src/packs/${folder}`).filter((f) => f.endsWith('.yml'))) {
        for (const doc of yaml.loadAll(fs.readFileSync(`src/packs/${folder}/${file}`, 'utf8')).filter(Boolean)) {
            const own = doc._id !== undefined;
            doc._id = doc._id ?? stableId(folder, doc.name, counter);
            while (seen.has(doc._id)) doc._id = stableId(folder, doc.name, ++counter);
            seen.add(doc._id);
            if (!own) counter++;
            out.push([doc.name, doc._id, own]);
        }
    }
    return out;
}

test('ids of the existing compendium items did not change (snapshot of the built packs before the MRG goods moved in)', () => {
    for (const [folder, expected] of Object.entries(fixture)) {
        const now = new Map(idsOf(folder).filter(([, , own]) => !own).map(([name, id]) => [`${name}|${id}`, id]));
        for (const [name, id] of expected) assert.ok(now.has(`${name}|${id}`), `${folder}: ${name} lost its id ${id}`);
    }
});

test('the MRG goods keep their own ids in the official packs and the ids are unique per pack', () => {
    for (const folder of fs.readdirSync('src/packs')) {
        const ids = idsOf(folder).map((x) => x[1]);
        assert.equal(new Set(ids).size, ids.length, folder);
    }
});

test('origin: only from evidence, never guessed', () => {
    assert.deepEqual(ORIGINS, ['dh2', 'im', 'mrg', 'house', 'unknown']);
    assert.equal(deriveOrigin({ system: { source: 'DH2 - 151' } }), 'dh2');
    assert.equal(deriveOrigin({ system: { source: 'DH 165' } }), 'unknown'); // could be the first edition: not taken
    assert.equal(deriveOrigin({ system: { source: 'DH123 4' } }), 'unknown');
    assert.equal(deriveOrigin({ system: { source: 'EWI 59' } }), 'dh2');
    assert.equal(deriveOrigin({ system: { source: 'EBY 54' } }), 'dh2');
    assert.equal(deriveOrigin({ system: { source: 'RT 169' } }), 'unknown');
    assert.equal(deriveOrigin({ system: { source: 'PG 42 EI' } }), 'dh2');
    assert.equal(deriveOrigin({ system: { source: 'Core Rulebook p. 170 (from a secondary list)' } }), 'dh2');
    assert.equal(deriveOrigin({ system: {} }), 'unknown');
    assert.equal(deriveOrigin({ system: { source: 'House rule' } }), 'house');
    assert.equal(deriveOrigin({ system: { source: 'DH2 - 3' }, flags: { 'dark-heresy-2nd': { mrg: { externalId: 'X' } } } }), 'mrg');
    assert.equal(deriveOrigin({ system: { source: '', origin: 'im' } }), 'im');
    assert.equal(deriveOrigin({ system: { origin: 'bogus' } }), 'unknown');
});
