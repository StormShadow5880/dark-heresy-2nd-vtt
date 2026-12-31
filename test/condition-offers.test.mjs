import test from 'node:test';
import assert from 'node:assert/strict';
import { prosanguineStatus, prosanguineOutcome, neverDieStart, neverDieActive, WEEK_SECONDS } from '../src/module/rules/condition-offers.mjs';
import { applyFatigue, effectiveFatigue } from '../src/module/rules/fatigue.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));

test('Prosanguine: heals on a success, a roll of 96 or more loses it for a week', () => {
    assert.deepEqual(prosanguineOutcome({ success: true, roll: 40, now: 1000 }), { heal: true, lock: false, lockedUntil: null });
    assert.deepEqual(prosanguineOutcome({ success: false, roll: 70, now: 1000 }), { heal: false, lock: false, lockedUntil: null });
    const lost = prosanguineOutcome({ success: false, roll: 96, now: 1000 });
    assert.deepEqual([lost.heal, lost.lock, lost.lockedUntil], [false, true, 1000 + WEEK_SECONDS]);
    const talents = t('Prosanguine');
    assert.equal(prosanguineStatus({ talents, lockedUntil: 1000 + WEEK_SECONDS, now: 5000 }).ok, false);
    assert.equal(prosanguineStatus({ talents, lockedUntil: 1000 + WEEK_SECONDS, now: 2000 + WEEK_SECONDS }).ok, true);
    assert.equal(prosanguineStatus({ talents: t(), now: 0 }).ok, false);
});

test('Never Die: one Fate Point, only in a combat, once; it ends with that combat', () => {
    const talents = t('Never Die');
    assert.equal(neverDieStart({ talents, fate: 1, inCombat: true }).ok, true);
    assert.equal(neverDieStart({ talents, fate: 0, inCombat: true }).ok, false);
    assert.equal(neverDieStart({ talents, fate: 2, inCombat: false }).ok, false);
    assert.equal(neverDieStart({ talents, fate: 2, inCombat: true, active: true }).ok, false);
    assert.equal(neverDieStart({ talents: t(), fate: 2, inCombat: true }).ok, false);
    assert.equal(neverDieActive({ record: { combatId: 'c1' }, combatId: 'c1', started: true }), true);
    assert.equal(neverDieActive({ record: { combatId: 'c1' }, combatId: 'c2', started: true }), false);
    assert.equal(neverDieActive({ record: { combatId: 'c1' }, combatId: 'c1', started: false }), false);
    assert.equal(neverDieActive({ record: null, combatId: 'c1', started: true }), false);
});

test('Never Die: the fatigue penalty is gone while it runs, the stored fatigue stays, and it counts again afterwards', () => {
    const fresh = () => ({ total: 40, bonus: 4, unnatural: 0 });
    const off = fresh();
    applyFatigue(off, effectiveFatigue(6, Infinity));
    assert.equal(off.total, 40, 'no halving while Never Die runs');
    const on = fresh();
    applyFatigue(on, effectiveFatigue(6, 0));
    assert.equal(on.total, 20, 'halved again once it has ended');
});
