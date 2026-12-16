#!/usr/bin/env node
/**
 * Dry run of the migration to the eleven stages. Nothing is written except the report file.
 *   node scripts/market-list/migration-dry-run.mjs                       a synthetic world in the format of the first market version
 *   node scripts/market-list/migration-dry-run.mjs export.json           a world export: { state, availability, sales } (state = whole locations)
 * Output: the report of rules/market/migration.mjs, the result of the checks (verify, idempotence, backup/restore round trip) and
 * docs/availability-audit/migration-dry-run.json (only for the synthetic world).
 */
import fs from 'node:fs';
import { backupBundle, migrateWorld, needsMigration, restoreBundle, verifyMigration } from '../../src/module/rules/market/migration.mjs';

const old = (id, mods, extra = {}) => ({ id, worldId: `w-${id}`, name: id, kind: 'planet', worldType: 'hive', marketProfile: 'hive', tradeEnabled: true, modifiers: mods, releasedItems: [], authorizations: [], blockedItems: [], blockedCategories: [], gmNotes: '', ...extra });
const tag = (key, steps, id) => ({ id, scope: { level: 'tag', key }, mode: 'steps', steps });

const synthetic = () => ({
    state: {
        version: 1, rev: 14, activeId: 'krathos', visit: { worldId: 'w-krathos', visitId: 'visit-1' },
        locations: {
            krathos: old('krathos', [tag('tools', -1, 'a'), tag('industrialEquipment', -1, 'b'), tag('respiratoryProtection', -1, 'c'), tag('luxury', 1, 'd'), { id: 'e', scope: { level: 'item', key: 'Compendium.dark-heresy-2nd.tools.Item.x1' }, mode: 'fixedTier', tier: 'widespread' }, { id: 'f', scope: { level: 'item', key: 'Compendium.dark-heresy-2nd.tools.Item.x2' }, mode: 'fixedTier', tier: 'scarce' }], { marketProfile: 'agrarian', worldType: 'mining', releasedItems: [{ id: 'r1', key: 'Compendium.dark-heresy-2nd.armour.Item.y1', actorId: null, once: false }], blockedItems: ['Compendium.dark-heresy-2nd.weapons.Item.z1'], authorizations: ['house'], gmNotes: 'private' }),
            gloria: old('gloria', [tag('medicine', -1, 'g'), { id: 'h', scope: { level: 'tag', key: 'houseEquipment' }, mode: 'authorization' }, { id: 'i', scope: { level: 'item', key: 'Compendium.dark-heresy-2nd.armour.Item.y2' }, mode: 'fixedTier', tier: 'rare' }, { id: 'j', scope: { level: 'item', key: 'Compendium.dark-heresy-2nd.armour.Item.y3' }, mode: 'fixedTier', tier: 'exotic' }, tag('luxury', 2, 'k'), tag('food', -2, 'l')], { kind: 'warship', marketProfile: 'hive' }),
            codex: old('codex', [], { kind: 'derelict', marketProfile: 'none', tradeEnabled: false }),
            spec: old('spec', [{ id: 'spec:easier:food', source: 'worldType', scope: { level: 'tag', key: 'food' }, mode: 'steps', steps: -1 }, { id: 'spec:harder:augmentation', source: 'worldType', scope: { level: 'tag', key: 'augmentation' }, mode: 'steps', steps: 1 }], { worldType: 'agrarian' }),
        },
    },
    availability: {
        rev: 9,
        areas: {
            'w-krathos': {
                'Compendium.dark-heresy-2nd.tools.Item.x1|standard': { success: true, roll: 12, chance: 45, tier: 'scarce', visitId: 'visit-1', attemptedAt: 86400 * 3, by: 'gm' },
                'Compendium.dark-heresy-2nd.tools.Item.x2|good': { success: false, roll: 88, chance: 35, tier: 'rare', visitId: 'visit-1', attemptedAt: 86400 * 4, by: 'p1' },
                'Compendium.dark-heresy-2nd.armour.Item.y2|standard': { success: false, roll: null, chance: 0, tier: 'exotic', visitId: 'visit-1', attemptedAt: 86400 * 4, by: 'gm' },
                'Compendium.dark-heresy-2nd.tools.Item.x3|standard': { success: true, roll: null, chance: 100, tier: 'widespread', visitId: 'visit-1', attemptedAt: 86400 * 4, by: 'gm' },
            },
            'w-gloria': { 'Compendium.dark-heresy-2nd.armour.Item.y4|standard': { success: false, roll: 77, chance: 75, tier: 'scarce', visitId: 'visit-0', attemptedAt: 100, by: 'p2' } },
        },
    },
    sales: { records: { s1: { id: 's1', actorId: 'a1', itemId: 'i1', status: 'failed', tier: 'rare', buyerTier: 'rare', pushes: 0, unit: null, visitId: 'visit-1', attemptedAt: 86400 * 4 }, s2: { id: 's2', actorId: 'a2', itemId: 'i2', status: 'found', tier: 'exotic', buyerTier: 'scarce', pushes: 1, unit: 120, visitId: 'visit-1', attemptedAt: 86400 * 4 } } },
});

const file = process.argv[2];
const before = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : synthetic();
const frozen = JSON.stringify(before);
const { data, report } = migrateWorld(before);
const second = migrateWorld(data);
const restored = restoreBundle(backupBundle(before));
const checks = {
    inputUntouched: JSON.stringify(before) === frozen,
    verifyProblems: verifyMigration(before, data),
    idempotent: !needsMigration(second.report) && JSON.stringify(second.data.state.locations) === JSON.stringify(data.state.locations),
    backupRoundTrip: JSON.stringify(restored) === JSON.stringify({ state: before.state ?? null, availability: before.availability ?? null, sales: before.sales ?? null }),
    needsMigration: needsMigration(report),
};
const sample = Object.fromEntries(Object.entries(before.state?.locations ?? {}).map(([id, l]) => [id, (l.modifiers ?? []).map((m, i) => ({ before: { mode: m.mode, steps: m.steps, tier: m.tier }, after: { mode: data.state.locations[id].modifiers[i].mode, steps: data.state.locations[id].modifiers[i].steps, tier: data.state.locations[id].modifiers[i].tier, unit: data.state.locations[id].modifiers[i].unit } }))]));
const out = { world: file ?? 'synthetic (format of the first market version)', report, checks, modifiers: sample };
console.log(JSON.stringify(out, null, 1));
if (!file) fs.writeFileSync('docs/availability-audit/migration-dry-run.json', JSON.stringify(out, null, 1) + '\n');
process.exit(checks.verifyProblems.length || !checks.inputUntouched || !checks.idempotent || !checks.backupRoundTrip ? 1 : 0);
