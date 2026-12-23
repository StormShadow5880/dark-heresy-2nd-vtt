import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_BONUSES, applicableItemBonuses, itemBonusModifiers } from '../src/module/rules/item-bonuses.mjs';

test('a bonus is offered only for the owned item and the matching test', () => {
    const ids = (names, t) => applicableItemBonuses(names, t).map((b) => b.id);
    assert.deepEqual(ids(['Filtration Plugs'], { charKey: 'toughness' }), ['filtration-plugs']);
    assert.deepEqual(ids(['Filtration Plugs'], { charKey: 'willpower' }), []);
    assert.deepEqual(ids(['cameleoline cloak'], { skillKey: 'stealth' }), ['cameleoline-cloak']);
    assert.deepEqual(ids(['Cameleoline Cloak'], { skillKey: 'awareness' }), []);
    assert.deepEqual(ids(['Holy Icon'], { charKey: 'willpower' }), ['holy-icon']);
    assert.deepEqual(ids([], { skillKey: 'stealth' }), [], 'not owned');
    assert.deepEqual(ids(['Holy Icon'], { skillKey: 'stealth', charKey: 'willpower' }), [], 'a skill test is no characteristic test');
});

test('1 EG is +10 on the target number, each bonus once, unknown ids ignored', () => {
    assert.deepEqual(itemBonusModifiers(['filtration-plugs', 'filtration-plugs', 'holy-icon', 'nope']), { 'Filtration Plugs (IM +2 EG)': 20, 'Holy Icon (IM +1 EG)': 10 });
    assert.deepEqual(itemBonusModifiers([]), {});
});

test('every bonus names an item of the IM table with its page and a condition', () => {
    for (const b of ITEM_BONUSES) assert.ok(b.item && b.condition && b.page && (b.degrees > 0 || b.kind), b.id);
});

test('psy focus: owning the item pre-ticks the focus box, nothing else', async () => {
    const { ownsPsyFocus } = await import('../src/module/rules/item-bonuses.mjs');
    assert.equal(ownsPsyFocus(['Lasgun', ' Psy Focus ']), true);
    assert.equal(ownsPsyFocus(['Regicide Set']), false);
});
