import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEntry } from '../src/module/rules/market/catalog.mjs';
import { qualityPlan, withQuality, chosenQuality, isAllowedQuality, variantsOf, describeQuality } from '../src/module/rules/market/quality-variants.mjs';
import { rowView } from '../src/module/rules/market/row-view.mjs';
import { entryKey, record } from '../src/module/rules/market/availability-store.mjs';

const raw = (type, extra = {}, market = {}) => ({ uuid: `Compendium.dh.${type}`, name: type, type, system: { price: 1000, availability: 'Rare', craftsmanship: 'Common', class: 'Melee', ...extra }, flags: { 'dark-heresy-2nd': { market } } });
const trade = { ok: true, profile: 'hive', buy: true, sell: true };

test('default by type: weapons and armour are selectable, ammunition / consumables / mods / gear are fixed', () => {
    assert.deepEqual(buildEntry(raw('weapon')).qualities, ['poor', 'common', 'good', 'best']);
    assert.equal(buildEntry(raw('armour')).qualityMode, 'selectable');
    for (const t of ['ammunition', 'consumable', 'drug', 'weaponModification', 'gear', 'tool', 'cybernetic']) {
        const e = buildEntry(raw(t));
        assert.deepEqual([e.qualityMode, e.qualities], ['fixed', ['common']], t);
    }
});

test('cybernetics are selectable when the item has quality effects; tools only by flag', () => {
    assert.equal(buildEntry(raw('cybernetic'), { hasQualityEffects: true }).qualityMode, 'selectable');
    assert.equal(buildEntry(raw('tool', {}, { qualityMode: 'selectable' })).qualityMode, 'selectable');
});

test('a stored quality is never reset to Common; original Unique and not tradable items have no choice', () => {
    const good = buildEntry(raw('weapon', { craftsmanship: 'Good' }));
    assert.deepEqual([good.qualityMode, good.qualities, good.quality, good.variant], ['fixed', ['good'], 'good', 'good']);
    const uniq = buildEntry(raw('weapon', { availability: 'Unique' }));
    assert.deepEqual([uniq.qualityMode, uniq.qualities], ['fixed', ['common']]);
    assert.equal(buildEntry(raw('weapon', {}, { tradable: false })).qualityMode, 'none');
    assert.equal(buildEntry(raw('weapon', {}, { qualityMode: 'locked' })).qualityMode, 'none');
});

test('allowedQualities restricts the choice and Common always stays', () => {
    const e = buildEntry(raw('weapon', {}, { allowedQualities: ['good'] }));
    assert.deepEqual(e.qualities, ['common', 'good']);
    assert.deepEqual(qualityPlan({ type: 'weapon', flag: { allowedQualities: [] } }).allowed, ['common'].length ? ['common'] : []);
});

test('a variant is the same entry with another quality; an invalid quality is refused', () => {
    const e = buildEntry(raw('weapon'));
    const b = withQuality(e, 'best');
    assert.deepEqual([b.craftsmanship, b.variant, b.key, b.price], ['Best', 'best', e.key, 1000]);
    assert.equal(withQuality(e, 'common').variant, 'standard');
    assert.equal(withQuality(e, 'legendary'), null);
    assert.equal(chosenQuality(e, undefined), 'common');
    assert.equal(chosenQuality(e, 'GOOD'), 'good');
    assert.equal(chosenQuality(e, '../../x'), null);
    assert.equal(isAllowedQuality(buildEntry(raw('gear')), 'best'), false);
    assert.equal(variantsOf(e).length, 4);
    assert.equal(variantsOf(buildEntry(raw('gear'))).length, 1);
});

test('the worked example: 1000 Solar Rare -> 500 Scarce / 1000 Rare / 2000 Extremely Rare / 5000 Near Unique', () => {
    const e = buildEntry(raw('weapon'));
    const v = Object.fromEntries(variantsOf(e).map((x) => { const r = rowView(x, { trade, stored: { areas: {} }, areaId: 'w', visitId: 'v', now: 0, buyFactor: 100 }); return [x.quality, [r.price, r.tier]]; }));
    assert.deepEqual(v, { poor: [500, 'scarce'], common: [1000, 'rare'], good: [2000, 'extremelyRare'], best: [5000, 'nearUnique'] });
});

test('variants keep separate stored results; switching the quality asks only for the stored result (no roll, no new entry)', () => {
    const e = buildEntry(raw('weapon'));
    let stored = { areas: {} };
    stored = record(stored, 'w', entryKey(e.key, 'good'), { success: true, roll: 10, chance: 40, tier: 'extremelyRare', visitId: 'v', attemptedAt: 0, by: 'gm' });
    const status = (q) => rowView(withQuality(e, q), { trade, stored, areaId: 'w', visitId: 'v', now: 0, buyFactor: 100 }).status;
    assert.deepEqual(['poor', 'common', 'good', 'best'].map(status), ['unchecked', 'unchecked', 'found', 'unchecked']);
    assert.deepEqual(Object.keys(stored.areas.w), [`${e.key}|good`], 'looking at the other qualities wrote nothing');
});

test('describeQuality lists the mechanical effects for the tooltip', () => {
    const sword = buildEntry(raw('weapon'));
    assert.deepEqual(describeQuality(sword, 'best').effects, [['ws', 10], ['damage', 1]]);
    assert.deepEqual(describeQuality(sword, 'poor').effects, [['ws', -10]]);
    const gun = buildEntry(raw('weapon', { class: 'Basic' }));
    assert.deepEqual(describeQuality(gun, 'poor').effects, [['unreliable']]);
    assert.deepEqual(describeQuality(gun, 'best').effects, [['reliable'], ['noJam']]);
    assert.deepEqual(describeQuality(buildEntry(raw('armour')), 'best').effects, [['maxAgility', 10], ['ap', 1]]);
    assert.equal(describeQuality(sword, 'best').requisition, -30);
});
