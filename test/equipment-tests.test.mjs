import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/module/rules/equipment-tests.mjs';
import { applicableItemBonuses, autoSuccess, itemNotes } from '../src/module/rules/item-bonuses.mjs';

test('equipment tests map to DH2 skills of the sheet and add no bonus of their own', () => {
    for (const [name, t] of Object.entries(E.TESTS)) { assert.ok(t.skill && t.label, name); assert.equal(t.modifier, 0); }
    assert.equal(E.testSpec(' Multikey ').skill, 'security');
    assert.equal(E.testSpec('Lasgun'), null);
});

test('comm leech: minutes equal the degrees; no invented minimum; a failure alerts the sender', () => {
    assert.match(E.leechReport({ success: true, dos: 3 }), /3 minutes/);
    assert.match(E.leechReport({ success: true, dos: 1 }), /1 minute \(/);
    assert.match(E.leechReport({ success: true, dos: 0 }), /0 degrees give no listening time/);
    assert.match(E.leechReport({ success: false }), /notices the attempt/);
});

test('servo-skull: exactly one of five functions; an unknown one changes nothing', () => {
    assert.equal(E.SKULL_FUNCTIONS.length, 5);
    assert.deepEqual(E.chooseSkullFunction(null, 'medicae'), { ok: true, value: 'medicae' });
    assert.deepEqual(E.chooseSkullFunction('light', 'nope'), { ok: false, value: 'light' });
});

test('gas mask: an automatic success only against airborne pathogens on a toughness test, no invented degrees; the sight disadvantage is only a note', () => {
    const ids = (names, t) => applicableItemBonuses(names, t).map((b) => b.id);
    assert.deepEqual(ids(['Respirator/Gas Mask'], { charKey: 'toughness' }), ['gas-mask']);
    assert.deepEqual(ids(['Respirator/Gas Mask'], { skillKey: 'awareness' }), ['gas-mask-sight']);
    assert.deepEqual(autoSuccess(['gas-mask']), { applies: true, note: 'Respirator/Gas Mask: automatic success against airborne pathogens (no degrees)' });
    assert.equal(autoSuccess(['filtration-plugs']).applies, false);
    assert.deepEqual(itemNotes(['gas-mask-sight']), ['Respirator/Gas Mask: disadvantage on Awareness (Sight), the GM applies it']);
});
