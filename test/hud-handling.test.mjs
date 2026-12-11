import test from 'node:test';
import assert from 'node:assert/strict';
import { aimBonusFor, handlingCost, quickDrawApplies, storedAim } from '../src/module/rules/hud-handling.mjs';

const pistol = { isRanged: true, class: 'Pistol' };
const basic = { isRanged: true, class: 'Basic' };
const heavy = { isRanged: true, class: 'Heavy' };
const sword = { isMelee: true, specials: [] };
const greatsword = { isMelee: true, specials: ['Two-Handed'] };

test('aim bonus: half +10, full +20', () => {
    assert.equal(aimBonusFor('half'), 10);
    assert.equal(aimBonusFor('full'), 20);
    assert.equal(aimBonusFor('x'), 0);
    assert.equal(storedAim({ bonus: 20 }), 20);
    assert.equal(storedAim({ bonus: 15 }), 0);
    assert.equal(storedAim(null), 0);
});

test('Quick Draw covers pistols, basic ranged and one-handed melee weapons', () => {
    assert.ok(quickDrawApplies(pistol));
    assert.ok(quickDrawApplies(basic));
    assert.ok(quickDrawApplies(sword));
    assert.ok(!quickDrawApplies(heavy));
    assert.ok(!quickDrawApplies(greatsword));
});

test('drawing costs a Half Action, free with Quick Draw; holstering is always a Half Action', () => {
    assert.equal(handlingCost({ draw: true, quickDraw: false, weapon: pistol }), 1);
    assert.equal(handlingCost({ draw: true, quickDraw: true, weapon: pistol }), 0);
    assert.equal(handlingCost({ draw: true, quickDraw: true, weapon: heavy }), 1);
    assert.equal(handlingCost({ draw: false, quickDraw: true, weapon: pistol }), 1);
});
