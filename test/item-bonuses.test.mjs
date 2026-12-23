import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEM_BONUSES, applicableItemBonuses, applyItemBonuses } from '../src/module/rules/item-bonuses.mjs';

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

test('degrees are added on a success only, once each; the target number is never touched', () => {
    const win = applyItemBonuses({ success: true, dos: 1, dof: 0 }, ['filtration-plugs', 'filtration-plugs']);
    assert.deepEqual([win.dos, win.ruleDos, win.notes.length], [3, 4, 1]);
    assert.match(win.notes[0], /Filtration Plugs: \+2 Erfolgsgrade/);
    const lose = applyItemBonuses({ success: false, dos: 0, dof: 2 }, ['holy-icon']);
    assert.deepEqual([lose.dos, lose.dof, lose.ruleDos], [0, 2, 0]);
    assert.match(lose.notes[0], /ohne Wirkung/);
    assert.deepEqual(applyItemBonuses({ success: true, dos: 0, dof: 0 }, ['unknown']).notes, []);
});

test('every bonus names an item of the IM table with its page and a condition', () => {
    for (const b of ITEM_BONUSES) assert.ok(b.item && b.condition && b.page && b.degrees > 0, b.id);
});
