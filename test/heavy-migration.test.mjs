import test from 'node:test';
import assert from 'node:assert/strict';
import { plan } from '../src/module/rules/heavy-migration.mjs';

const comp = [
    { uuid: 'C.hb', name: 'Heavy Bolter', type: 'weapon', heavy: 4 },
    { uuid: 'C.hpa', name: 'Heavy Power Armour', type: 'armour', heavy: 0, heavyUnpowered: 5 },
    { uuid: 'C.las', name: 'Lasgun', type: 'weapon', heavy: 0 },
];
const row = (o) => ({ id: o.id ?? 'a', holder: 'world', name: 'Heavy Bolter', type: 'weapon', sourceUuid: 'C.hb', heavy: 0, heavyUnpowered: 0, manual: false, ...o });

test('an item with a unique origin and no value gets the compendium value', () => {
    const p = plan([row({}), row({ id: 'b', name: 'Heavy Power Armour', type: 'armour', sourceUuid: 'C.hpa' })], comp);
    assert.deepEqual(p.updates.map((u) => [u.id, u.to]), [['a', { heavy: 4, heavyUnpowered: 0 }], ['b', { heavy: 0, heavyUnpowered: 5 }]]);
});

test('a manual value is protected: any value above 0 and an explicit 0 (flag)', () => {
    const p = plan([row({ heavy: 3 }), row({ id: 'z', manual: true })], comp);
    assert.equal(p.updates.length, 0);
    assert.deepEqual(p.protectedManual.map((r) => r.id), ['a', 'z']);
});

test('running it again changes nothing (idempotent): values that match are current', () => {
    const p = plan([row({ heavy: 4 })], comp);
    assert.deepEqual([p.updates.length, p.current.length], [0, 1]);
});

test('unclear origin: reported and skipped; items without a rule are ignored', () => {
    const p = plan([row({ sourceUuid: null }), row({ id: 'l', name: 'Lasgun', sourceUuid: null }), row({ id: 'm', name: 'My own gun', sourceUuid: null }), row({ id: 'g', type: 'gear', name: 'Heavy Bolter' })], comp);
    assert.deepEqual(p.unclear.map((r) => r.id), ['a']);
    assert.equal(p.updates.length, 0);
});

test('an item whose compendium source has no requirement is left alone (nothing deleted)', () => {
    const p = plan([row({ id: 'l', name: 'Lasgun', sourceUuid: 'C.las', heavy: 2 })], comp);
    assert.deepEqual([p.updates.length, p.protectedManual.length], [0, 0]);
});
