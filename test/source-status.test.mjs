import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { isUnconfirmed } from '../src/module/rules/source-status.mjs';
import { buildChanges, canSustain, getEffectDefinitions, hasEffect } from '../src/module/rules/psychic-effects.mjs';
import { targetingOf } from '../src/module/rules/psychic-targeting.mjs';

const docs = yaml.loadAll(readFileSync(new URL('../src/packs/psychic-powers/psychic-powers.yml', import.meta.url), 'utf8')).filter(Boolean);
const chrono = docs.filter((d) => d.system.discipline === 'Chrono');

test('the ten Chrono powers have no official source: all are marked unconfirmed, nothing else is', () => {
    assert.equal(chrono.length, 10);
    for (const d of chrono) assert.equal(isUnconfirmed(d), true, d.name);
    assert.deepEqual(docs.filter((d) => isUnconfirmed(d) && d.system.discipline !== 'Chrono').map((d) => d.name), []);
    assert.equal(isUnconfirmed(docs.find((d) => d.name === 'Warp Speed')), false);
    assert.equal(isUnconfirmed({ system: { source: '' } }), false, 'a power a GM creates by hand is not marked');
});

test('an unconfirmed power has no automation: no effect, no sustain accounting, no targeting plan', () => {
    const chronosphere = docs.find((d) => d.name === 'Chronosphere');
    assert.equal(canSustain({ system: { sustained: 'Free Action', source: 'UNCONFIRMED: x' } }), false);
    assert.equal(hasEffect({ name: 'Iron Arm', system: { source: 'UNCONFIRMED: x' } }), false);
    assert.deepEqual(buildChanges({ name: 'Warp Speed', system: { source: 'UNCONFIRMED: x' } }, 4), []);
    assert.equal(targetingOf(chronosphere).known, false);
    assert.equal(targetingOf(chronosphere).kind, 'unspecified');
    // the confirmed Warp Speed keeps its effect
    assert.equal(getEffectDefinitions({ name: 'Warp Speed', system: { source: 'DH2 202' } }).length, 3);
    assert.equal(canSustain(docs.find((d) => d.name === 'Warp Speed')), true);
});
