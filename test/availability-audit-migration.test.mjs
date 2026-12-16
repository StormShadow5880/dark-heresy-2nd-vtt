import test from 'node:test';
import assert from 'node:assert/strict';
import { migrateModifier, migrateModifiers, migrateState, STEP_FACTOR } from '../scripts/availability-audit/modifier-migration.mjs';
import { classifyStrict } from '../scripts/availability-audit/strict-classify.mjs';
import { classify } from '../src/module/rules/market/catalog.mjs';

test('existing steps modifiers are multiplied by two, exactly once', () => {
    assert.equal(STEP_FACTOR, 2);
    const state = { version: 1, locations: { a: { id: 'a', modifiers: [{ id: 'm1', mode: 'steps', steps: -1 }, { id: 'm2', mode: 'steps', steps: 2 }, { id: 'm3', mode: 'unavailable' }, { id: 'm4', mode: 'fixedTier', tier: 'rare' }] }, b: { id: 'b', modifiers: [] } } };
    const frozen = structuredClone(state);
    const first = migrateState(state);
    assert.deepEqual(state, frozen, 'input is not mutated');
    const mods = first.state.locations.a.modifiers;
    assert.deepEqual(mods.map((m) => m.steps), [-2, 4, undefined, undefined]);
    assert.ok(mods.slice(0, 2).every((m) => m.unit === 'stage'));
    assert.equal(first.report.migrated, 2);
    assert.deepEqual(first.report.needsDecision, [{ locationId: 'a', modifierId: 'm4', mode: 'fixedTier', tier: 'rare' }], 'fixedTier is reported, not changed');
    assert.equal(first.state.locations.a.modifiers[3].tier, 'rare');
    const second = migrateState(first.state);
    assert.deepEqual(second.state, first.state, 'idempotent');
    assert.equal(second.report.migrated, 0);
    assert.equal(first.state.locations.b, state.locations.b, 'untouched locations are shared, not rewritten');
});

test('a new modifier written in stages is never doubled', () => {
    const m = { mode: 'steps', steps: -3, unit: 'stage' };
    assert.equal(migrateModifier(m).changed, false);
    assert.equal(migrateModifiers([m, { mode: 'steps', steps: 1 }]).modifiers[1].steps, 2);
});

test('the strict tag classifier avoids the false hits of the substring match', () => {
    const tags = (type, name, description = '') => classifyStrict({ type, name, description });
    assert.ok(classify({ type: 'weapon', name: 'Integration Cannon' }).map((t) => t.tag).includes('food'), 'the productive classifier has the false hit');
    assert.ok(!tags('weapon', 'Integration Cannon').includes('food'));
    assert.ok(!tags('cybernetic', 'Internal Reservoir').includes('industrialEquipment'));
    assert.ok(!tags('weapon', 'Photon Flash Grenade').includes('electronics'));
    assert.ok(!tags('weapon', 'Thunder Hammer').includes('simpleTools'));
    assert.ok(!tags('armour', 'Flak Cloak').includes('clothing'));
    assert.ok(!tags('ammunition', 'Ataractic Quill').includes('stationery'));
    assert.ok(tags('armour', 'Imperial Robes').includes('clothing'), 'real garments keep the tag');
    assert.ok(tags('consumable', 'Ration Pack').includes('food'));
    assert.ok(!tags('drug', 'Lho-Sticks', 'A mild narcotic, each stick contains dried leaves.').includes('medicine'));
    assert.ok(tags('tool', 'Auspex/Scanner').includes('diagnostics'));
});
