import test from 'node:test';
import assert from 'node:assert/strict';
import { fearModifier, fearTableBonus, flashOfInsightStart, hasSoulBound, soulBoundOptions, strongestFear } from '../src/module/rules/probe-offers.mjs';
import { chooseOne } from '../src/module/rules/warp-tables.mjs';

test('Soul Bound: the extra die replaces the tens or the units digit, never the whole roll', () => {
    const o = soulBoundOptions(47, 3);
    assert.deepEqual(o.map((x) => [x.id, x.roll]), [['keep', 47], ['tens', 37], ['units', 43]]);
    assert.deepEqual(soulBoundOptions(100, 10).map((x) => x.roll), [100], 'equal results are listed once');
    assert.equal(soulBoundOptions(55, 5).length, 1);
    assert.deepEqual(soulBoundOptions(25, 10).map((x) => [x.id, x.roll]), [['keep', 25], ['tens', 5], ['units', 20]], 'a 10 counts as 0');
    assert.equal(soulBoundOptions(19, 10).find((x) => x.id === 'tens').roll, 9);
    assert.equal(soulBoundOptions(10, 10).find((x) => x.id === 'tens').roll, 100, '00 is 100');
    assert.equal(hasSoulBound([{ type: 'trait', name: 'Soul Bound' }]), true);
    assert.equal(hasSoulBound([{ type: 'talent', name: 'Soul Bound' }, { type: 'trait', name: 'Fear (3)' }]), false);
});

test('the choice of a Warp result works for three options', () => {
    const o = [{ roll: 1 }, { roll: 2 }, { roll: 3 }];
    assert.equal(chooseOne(o, 2).roll, 3);
    assert.equal(chooseOne(o, 3), null);
    assert.equal(chooseOne([{ roll: 1 }], 0), null);
});

test('Fear: -10 per level above 1, the strongest creature counts, the table gets +10 per degree after the first', () => {
    assert.deepEqual([1, 2, 3, 4].map(fearModifier), [0, -10, -20, -30]);
    const s = strongestFear([{ name: 'Grot', traits: [{ name: 'Fear (1)' }] }, { name: 'Daemon', traits: [{ name: 'Fear (3)' }, { name: 'Daemonic', level: 0 }] }, { name: 'Wall', traits: [] }]);
    assert.deepEqual([s.name, s.level], ['Daemon', 3]);
    assert.equal(strongestFear([{ name: 'Wall', traits: [] }]), null);
    assert.deepEqual([1, 2, 4].map(fearTableBonus), [0, 10, 30]);
});

test('Flash of Insight: needs the talent and one Fate Point', () => {
    assert.equal(flashOfInsightStart({ hasTalent: true, fate: 1 }).ok, true);
    assert.equal(flashOfInsightStart({ hasTalent: true, fate: 0 }).ok, false);
    assert.equal(flashOfInsightStart({ hasTalent: false, fate: 3 }).ok, false);
});
