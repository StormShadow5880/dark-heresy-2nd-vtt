import test from 'node:test';
import assert from 'node:assert/strict';
import * as B from '../src/module/rules/bracing.mjs';
import * as H from '../src/module/rules/heavy.mjs';
import { grants, validate } from '../src/module/rules/item-effects.mjs';
import { weaponStatus, weaponSupport, isBraced } from '../src/module/combat/heavy-state.mjs';

const heavyBolter = { id: 'w1', type: 'weapon', name: 'Heavy Bolter', isRanged: true, items: [], system: { class: 'Heavy', heavy: 4, equipped: true } };
const bolter = { id: 'w2', type: 'weapon', name: 'Bolter', isRanged: true, items: [], system: { class: 'Basic', heavy: 0, equipped: true } };
const hammer = { id: 'w3', type: 'weapon', name: 'Thunder Hammer', isRanged: false, items: [], system: { class: 'Melee', heavy: 5, equipped: true } };
const actor = ({ sb = 3, braced = '', talents = [], items = [] } = {}) => ({
    characteristics: { strength: { bonus: sb } },
    items, hasTalent: (t) => talents.includes(t),
    getFlag: (scope, key) => (key === 'bracedWeapon' ? braced : undefined),
});

test('only a ranged weapon of class Heavy needs support', () => {
    assert.equal(B.support(heavyBolter, {}).supported, false);
    assert.equal(B.support(bolter, {}).supported, true);
    assert.equal(B.support(hammer, {}).heavyClass, false);
    assert.equal(B.penalty(B.support(heavyBolter, {})), -30);
    assert.equal(B.penalty(B.support(bolter, {})), 0);
});

test('every kind of support removes the penalty', () => {
    for (const k of ['braced', 'autoBraced', 'bulgingBiceps', 'suspensors']) {
        const s = B.support(heavyBolter, { [k]: true });
        assert.deepEqual([s.supported, s.by], [true, k]);
        assert.equal(B.penalty(s), 0);
    }
});

test('Semi-Auto and Full Auto are blocked while unsupported, other actions are not', () => {
    const open = B.support(heavyBolter, {});
    assert.equal(B.blocksAction(open, 'Semi-Auto Burst'), true);
    assert.equal(B.blocksAction(open, 'Full Auto Burst'), true);
    assert.equal(B.blocksAction(open, 'Standard Attack'), false);
    assert.equal(B.blocksAction(B.support(heavyBolter, { braced: true }), 'Full Auto Burst'), false);
    assert.equal(B.blocksAction(B.support(bolter, {}), 'Full Auto Burst'), false);
});

test('Heavy (X) and a missing support never add up: only -30 counts', () => {
    // SB 3 < 4 and not braced: -30, not -50
    assert.equal(weaponStatus(actor({ sb: 3 }), heavyBolter).penalty, -30);
    assert.equal(weaponStatus(actor({ sb: 3 }), heavyBolter).state, 'unbraced');
    // SB high enough, still unbraced: -30
    assert.equal(weaponStatus(actor({ sb: 6 }), heavyBolter).penalty, -30);
    // braced: Heavy (X) is ignored for a ranged weapon, so 0
    assert.equal(weaponStatus(actor({ sb: 3, braced: 'w1' }), heavyBolter).penalty, 0);
    assert.equal(weaponStatus(actor({ sb: 3, talents: ['Bulging Biceps'] }), heavyBolter).penalty, 0);
    // a melee Heavy (X) weapon keeps its own -20 and has no bracing rule
    assert.equal(weaponStatus(actor({ sb: 3 }), hammer).penalty, -20);
    // a Basic weapon with a Heavy (X) value below the Strength Bonus: nothing changes
    assert.equal(weaponStatus(actor({ sb: 3 }), bolter).penalty, 0);
});

test('the brace state belongs to the weapon and to its being drawn', () => {
    assert.equal(isBraced(actor({ braced: 'w1' }), heavyBolter), true);
    assert.equal(isBraced(actor({ braced: 'w1' }), { ...heavyBolter, system: { ...heavyBolter.system, equipped: false } }), false);
    assert.equal(isBraced(actor({ braced: 'other' }), heavyBolter), false);
    assert.equal(isBraced(actor({ braced: '' }), heavyBolter), false);
    assert.equal(weaponSupport(actor({ braced: 'w1' }), heavyBolter).by, 'braced');
});

test('armour with the op braced (Auto-Stabilised) counts only while worn', () => {
    const defaults = new Map([['Heavy Power Armour', [{ op: 'braced', equipped: true }]]]);
    const worn = { name: 'Heavy Power Armour', system: { equipped: true } };
    assert.deepEqual(grants([worn], defaults, 'braced'), ['Heavy Power Armour']);
    assert.deepEqual(grants([{ ...worn, system: { equipped: false } }], defaults, 'braced'), []);
    assert.deepEqual(validate({ op: 'braced', equipped: true }), []);
});

test('the combined melee exemptions of Heavy (X) accept the armour support', () => {
    assert.deepEqual(H.exemptions(heavyBolter, { autoBraced: true }), ['autoBraced']);
});
