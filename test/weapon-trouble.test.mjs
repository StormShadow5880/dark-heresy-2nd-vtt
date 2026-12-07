import test from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
installI18n();
import * as W from '../src/module/rules/weapon-trouble.mjs';

const t = (roll, action = 'Standard Attack', specials = []) => W.attackTrigger({ roll, action, specials }).kind;

test('jam thresholds: 96 normal, 94 automatic fire, Reliable only 100, Unreliable 91', () => {
    assert.equal(t(95), null);
    assert.equal(t(96), 'jam');
    assert.equal(t(100), 'jam');
    for (const a of W.AUTO_FIRE_ACTIONS) {
        assert.equal(t(93, a), null, a);
        assert.equal(t(94, a), 'jam', a);
    }
    assert.equal(t(99, 'Standard Attack', ['Reliable']), null);
    assert.equal(t(100, 'Standard Attack', ['Reliable']), 'jam');
    assert.equal(t(99, 'Full Auto Burst', ['Reliable']), null);
    assert.equal(t(90, 'Standard Attack', ['Unreliable']), null);
    assert.equal(t(91, 'Standard Attack', ['Unreliable']), 'jam');
    assert.equal(t(91, 'Full Auto Burst', ['Unreliable']), 'jam');
    assert.equal(t(90, 'Full Auto Burst', ['Unreliable']), null);
});

test('Reliable together with Unreliable is a data conflict: no automatic jam', () => {
    const r = W.attackTrigger({ roll: 100, action: 'Standard Attack', specials: ['Reliable', 'Unreliable'] });
    assert.equal(r.kind, null);
    assert.equal(r.conflict, true);
    assert.equal(W.jamThreshold({ action: 'x', specials: ['Reliable', 'Unreliable'] }), null);
});

test('Overheats: from 91, and every other trigger becomes an overheat, never both', () => {
    assert.equal(t(90, 'Standard Attack', ['Overheats']), null);
    assert.equal(t(91, 'Standard Attack', ['Overheats']), 'overheat');
    assert.equal(t(100, 'Standard Attack', ['Overheats']), 'overheat');
    assert.equal(t(94, 'Full Auto Burst', ['Overheats']), 'overheat');
    assert.equal(t(91, 'Standard Attack', ['Overheats', 'Reliable']), 'overheat');
});

test('Spray has no attack roll: a natural 9 on a damage die, not with Reliable', () => {
    assert.equal(W.attackTrigger({ roll: 100, action: 'Standard Attack', specials: ['Spray'] }).kind, null);
    assert.equal(W.attackTrigger({ roll: 50, action: 'x', specials: [], hasAttackRoll: false }).kind, null);
    assert.equal(W.sprayTrigger({ dice: [3, 9], specials: ['Spray'] }).kind, 'jam');
    assert.equal(W.sprayTrigger({ dice: [3, 8, 10], specials: ['Spray'] }).kind, null);
    assert.equal(W.sprayTrigger({ dice: [9], specials: ['Spray', 'Reliable'] }).kind, null);
    assert.equal(W.sprayTrigger({ dice: [9], specials: ['Spray', 'Overheats'] }).kind, 'overheat');
    assert.equal(W.sprayTrigger({ dice: [9], specials: ['Reliable'] }).kind, null);
    assert.equal(W.sprayTrigger({ dice: [9], specials: ['Spray', 'Reliable', 'Unreliable'] }).conflict, true);
});

test('overheat in round 3: locked in round 4, free from round 5; a jam stays until cleared', () => {
    const s = W.newState('overheat', { round: 3, combatId: 'c1' });
    assert.match(W.fireBlock(s, { round: 3, combatId: 'c1' }), /round 5/);
    assert.match(W.fireBlock(s, { round: 4, combatId: 'c1' }), /round 5/);
    assert.equal(W.fireBlock(s, { round: 5, combatId: 'c1' }), null);
    assert.equal(W.overheatEnded(s, { round: 6, combatId: 'c1' }), true);
    // no combat or another combat: only by hand
    assert.match(W.fireBlock(s, { round: 9, combatId: 'c2' }), /cooled/);
    assert.match(W.fireBlock(W.newState('overheat'), {}), /cooled/);
    assert.match(W.fireBlock(W.newState('jam', { round: 1, combatId: 'c1' }), { round: 50, combatId: 'c1' }), /jammed/);
    assert.equal(W.fireBlock(null, {}), null);
});

test('clearing a jam: one try per round, failure keeps the jam, success removes it, an overheat cannot be cleared this way', () => {
    const jam = W.newState('jam', { round: 2, combatId: 'c1' });
    assert.equal(W.canAttemptClear(jam, { round: 2, combatId: 'c1' }).ok, true);
    const failed = W.afterAttempt(jam, { success: false, round: 2, combatId: 'c1' });
    assert.equal(failed.kind, 'jam');
    assert.equal(W.canAttemptClear(failed, { round: 2, combatId: 'c1' }).ok, false);
    assert.equal(W.canAttemptClear(failed, { round: 3, combatId: 'c1' }).ok, true);
    assert.equal(W.afterAttempt(jam, { success: true }), null);
    assert.equal(W.canAttemptClear(W.newState('overheat'), {}).ok, false);
});

test('the overheat text carries damage, penetration, the arm and the way out', () => {
    const one = W.overheatText({ damage: '1d10+3', twoHanded: false });
    assert.match(one, /1d10\+3/);
    assert.match(one, /Penetration 0/);
    assert.match(one, /arm that holds/);
    assert.match(one, /Free Action/);
    assert.match(W.overheatText({ damage: '1d10', twoHanded: true }), /random arm/);
});

test('threshold limits: just below and at every trigger', async () => {
    const { attackTrigger } = await import('../src/module/rules/weapon-trouble.mjs');
    const k = (roll, action, specials = []) => attackTrigger({ roll, action, specials, hasAttackRoll: true }).kind;
    assert.deepEqual([k(95, 'Standard Attack'), k(96, 'Standard Attack')], [null, 'jam']);
    assert.deepEqual([k(93, 'Semi-Auto Burst'), k(94, 'Semi-Auto Burst')], [null, 'jam']);
    assert.deepEqual([k(93, 'Full Auto Burst'), k(94, 'Full Auto Burst')], [null, 'jam']);
    assert.deepEqual([k(99, 'Standard Attack', ['Reliable']), k(100, 'Standard Attack', ['Reliable'])], [null, 'jam']);
    assert.deepEqual([k(90, 'Full Auto Burst', ['Unreliable']), k(91, 'Full Auto Burst', ['Unreliable'])], [null, 'jam']);
    assert.deepEqual([k(90, 'Standard Attack', ['Overheats']), k(91, 'Standard Attack', ['Overheats'])], [null, 'overheat']);
    assert.equal(k(97, 'Standard Attack', ['Overheats']), 'overheat');
    assert.equal(attackTrigger({ roll: 100, action: 'Standard Attack', specials: ['Reliable', 'Unreliable'], hasAttackRoll: true }).conflict, true);
});
