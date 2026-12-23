import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCritical, trueGritOf, criticalProfile, roleOfActor } from '../src/module/rules/npc-critical.mjs';

const hit = (role, wounds, dmg, tb, extra = {}) => resolveCritical({ role, woundsBefore: wounds, reducedDamage: dmg, toughnessBonus: tb, ...extra });

// the binding table of the task
test('exactly 0 wounds left is no critical damage (all roles)', () => {
    for (const role of ['troop', 'elite', 'master']) {
        const r = hit(role, 5, 5, 4);
        assert.equal(r.criticalRaw, 0);
        assert.equal(r.troopDeath, false);
        assert.equal(r.woundsAfter, 0);
    }
});
test('5 wounds, 6 damage, TB 4: troop dies, elite 1 crit, master 1 crit', () => {
    assert.equal(hit('troop', 5, 6, 4).troopDeath, true);
    assert.equal(hit('elite', 5, 6, 4).criticalApplied, 1);
    assert.equal(hit('master', 5, 6, 4).criticalApplied, 1);
});
test('3 wounds, 9 damage, TB 5: troop dead, elite 6, master 1', () => {
    assert.equal(hit('troop', 3, 9, 5).troopDeath, true);
    assert.equal(hit('elite', 3, 9, 5).criticalApplied, 6);
    const m = hit('master', 3, 9, 5);
    assert.equal(m.criticalApplied, 1);
    assert.equal(m.trueGrit.applied, true);
    assert.equal(m.trueGrit.source, 'master');
});
test('3 wounds, 13 damage, TB 5: elite 10, master 5', () => {
    assert.equal(hit('elite', 3, 13, 5).criticalApplied, 10);
    assert.equal(hit('master', 3, 13, 5).criticalApplied, 5);
});
test('0 wounds, 3 damage, TB 4: troop dead, elite 3, master 1', () => {
    assert.equal(hit('troop', 0, 3, 4).troopDeath, true);
    assert.equal(hit('elite', 0, 3, 4).criticalApplied, 3);
    assert.equal(hit('master', 0, 3, 4).criticalApplied, 1);
});
test('troop: the excess damage is recorded in full', () => {
    const r = hit('troop', 6, 17, 4);
    assert.equal(r.criticalRaw, 11);
    assert.equal(r.criticalApplied, 11);
});
test('elite with the talent uses True Grit once; master with talent is not reduced twice', () => {
    assert.equal(hit('elite', 3, 9, 5, { hasTalent: true }).criticalApplied, 1);
    const both = hit('master', 3, 13, 5, { hasTalent: true });
    assert.equal(both.criticalApplied, 5);
    assert.equal(both.trueGrit.source, 'talent');
    assert.equal(both.trueGrit.reduction, 5);
});
test('unnatural toughness counts through the given bonus; True Grit never goes below 1', () => {
    assert.equal(hit('master', 0, 4, 9).criticalApplied, 1); // TB 9 (e.g. 5 + 4 unnatural) > damage
    assert.equal(hit('elite', 0, 10, 6, { hasTalent: true }).criticalApplied, 4);
});
test('existing critical damage stays and is never reduced', () => {
    const r = hit('master', 0, 8, 5, { criticalBefore: 4 });
    assert.equal(r.criticalApplied, 3);
    assert.equal(r.criticalTotal, 7);
});
test('settings switch the house rules off', () => {
    const off = { troopInstantDeath: false, masterTrueGrit: false };
    assert.equal(hit('troop', 0, 3, 4, { settings: off }).troopDeath, false);
    assert.equal(hit('master', 0, 9, 5, { settings: off }).criticalApplied, 9);
    assert.deepEqual(trueGritOf({ role: 'master', settings: off }), { active: false, source: null, viaTalent: false, viaMaster: false });
});
test('player characters and unknown roles are treated like elites', () => {
    assert.equal(roleOfActor({ type: 'acolyte', system: { type: 'troop' } }), null);
    assert.equal(roleOfActor({ type: 'npc', system: { type: 'weird' } }), null);
    assert.equal(roleOfActor({ type: 'npc', system: { type: 'Master' } }), 'master');
    assert.equal(hit(null, 0, 3, 4).troopDeath, false);
});
test('Tactica profile reads the same rule', () => {
    assert.deepEqual(criticalProfile({ role: 'master' }), { role: 'master', instantDeath: false, trueGrit: true, trueGritSource: 'master' });
    assert.deepEqual(criticalProfile({ role: 'troop' }), { role: 'troop', instantDeath: true, trueGrit: false, trueGritSource: null });
});

test('isDeadByCritical: 10 kills everybody, a Troop dies from any critical damage (setting), others not', async () => {
    const { isDeadByCritical } = await import('../src/module/rules/npc-critical.mjs');
    assert.equal(isDeadByCritical({ role: 'troop', critical: 1 }), true);
    assert.equal(isDeadByCritical({ role: 'troop', critical: 0 }), false);
    assert.equal(isDeadByCritical({ role: 'troop', critical: 1, settings: { troopInstantDeath: false, masterTrueGrit: true } }), false);
    assert.equal(isDeadByCritical({ role: 'elite', critical: 9 }), false);
    assert.equal(isDeadByCritical({ role: 'elite', critical: 10 }), true);
    assert.equal(isDeadByCritical({ role: null, critical: 3 }), false);
});
