import test from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { offersOf, shockingOffer, shockingOpId, shockingOutcome } from '../src/module/rules/shocking.mjs';
import { shockingCorrectFlow, shockingFlow } from '../src/module/actions/shocking-flow.mjs';

installI18n('en');

test('no damage after the reductions (0): no Shocking offer; 1 or more: offer; critical damage counts as suffered', () => {
    assert.equal(shockingOffer({ specials: ['shocking'], wounds: 0, critical: 0 }), false);
    assert.equal(shockingOffer({ specials: ['shocking'], wounds: 1 }), true);
    assert.equal(shockingOffer({ specials: ['shocking'], wounds: 0, critical: 2 }), true);
    assert.equal(shockingOffer({ specials: [], wounds: 5 }), false);
});

test('outcome: success nothing; 1 or 2 degrees of failure → 1 round; 3 → 2 rounds; always 1 Fatigue on failure', () => {
    assert.deepEqual(shockingOutcome({ success: true, dof: 0 }), { resisted: true, fatigue: 0, rounds: 0 });
    for (const [dof, rounds] of [[1, 1], [2, 1], [3, 2], [4, 2], [5, 3]]) assert.deepEqual(shockingOutcome({ success: false, dof }), { resisted: false, fatigue: 1, rounds }, String(dof));
    assert.equal(shockingOutcome({ success: false, dof: 0 }).rounds, 1, 'a failure is at least 1 rule degree');
});

test('offers: only hits with actual damage; one per hit; undone cards offer nothing', () => {
    const attack = { weaponName: 'Shock Maul', targets: [{ rowId: 'r1', uuid: 'A', name: 'Ork', state: 'done', result: { hits: [{ shocking: true, wounds: 3, critical: 0 }, { shocking: true, wounds: 0, critical: 0 }, { shocking: false, wounds: 4 }] } }, { rowId: 'r2', uuid: 'B', state: 'open', result: null }] };
    const offers = offersOf({ attack });
    assert.deepEqual(offers.map((o) => o.key), ['r1:0']);
    assert.equal(offersOf({ attack: { ...attack, targets: [{ ...attack.targets[0], undone: true }] } }).length, 0);
    assert.equal(offersOf({ assign: { uuid: 'X', name: 'Y', shocking: { weapon: 'W' } } })[0].key, 'assign:0');
    assert.equal(offersOf({ assign: { uuid: 'X', shocking: { weapon: 'W' }, undone: { by: 'u' } } }).length, 0);
    assert.equal(shockingOpId('m1', 'r1:0'), 'shocking:m1:r1:0');
});

function env(test = { success: false, dof: 3, roll: 80, target: 40 }, over = {}) {
    const s = { stored: null, fatigue: [], stuns: [], told: [], warned: [], fatigueBy: [], replaced: [] };
    return {
        s, opId: 'op1', weapon: 'Shock Maul', targetName: 'Ork', isGM: () => true,
        stored: () => s.stored, store: async (r) => { s.stored = r; }, offer: () => true,
        resist: async () => test,
        fatigue: async (n) => s.fatigue.push(n), stun: async (r, src) => s.stuns.push([r, src]),
        fatigueBy: async (d) => s.fatigueBy.push(d), replaceStun: async (r, src) => s.replaced.push([r, src]),
        tell: async (l) => s.told.push(l), warn: (t) => s.warned.push(t), ...over,
    };
}

test('a passed test: no Fatigue, no Stunned', async () => {
    const e = env({ success: true, dof: 0, roll: 10, target: 40 });
    assert.equal((await shockingFlow(e)).status, 'done');
    assert.deepEqual([e.s.fatigue, e.s.stuns], [[], []]);
});

test('a failed test with 1, 2 and 3 degrees: stunned for 1, 1 and 2 rounds, 1 Fatigue, source = weapon and operation', async () => {
    for (const [dof, rounds] of [[1, 1], [2, 1], [3, 2]]) {
        const e = env({ success: false, dof, roll: 80, target: 40 });
        await shockingFlow(e);
        assert.deepEqual(e.s.fatigue, [1]);
        assert.deepEqual(e.s.stuns, [[rounds, { kind: 'weapon', label: 'Shock Maul', ref: 'op1' }]]);
    }
});

test('the same operation twice: the consequences happen once', async () => {
    const e = env();
    await shockingFlow(e);
    const second = await shockingFlow(e);
    assert.equal(second.status, 'done');
    assert.deepEqual([e.s.fatigue.length, e.s.stuns.length], [1, 1]);
});

test('a crash after the roll resumes without rolling again and without applying twice', async () => {
    const e = env();
    let calls = 0;
    e.stun = async (r, src) => { if (++calls === 1) throw new Error('boom'); e.s.stuns.push([r, src]); };
    await assert.rejects(() => shockingFlow(e), /boom/);
    assert.equal(e.s.fatigue.length, 1);
    let rolled = 0;
    e.resist = async () => { rolled++; return { success: true, dof: 0, roll: 1, target: 40 }; };
    await shockingFlow(e);
    assert.deepEqual([rolled, e.s.fatigue.length, e.s.stuns.length], [0, 1, 1]);
});

test('no valid offer (damage was taken back): nothing is rolled', async () => {
    const e = env(undefined, { offer: () => false });
    assert.equal((await shockingFlow(e)).status, 'refused');
    assert.equal(e.s.stored, null);
});

test('GM correction replaces the result: fatigue given back, stun changed; players cannot', async () => {
    const e = env();
    await shockingFlow(e);
    assert.equal((await shockingCorrectFlow(env(undefined, { isGM: () => false, stored: () => e.s.stored }), { fatigue: 0, rounds: 0 })).status, 'refused');
    const r = await shockingCorrectFlow(e, { fatigue: 0, rounds: 3 });
    assert.equal(r.status, 'done');
    assert.deepEqual(e.s.fatigueBy, [-1]);
    assert.deepEqual(e.s.replaced[0][0], 3);
    assert.deepEqual([e.s.stored.fatigue, e.s.stored.rounds, e.s.stored.corrected], [0, 3, true]);
    assert.equal((await shockingCorrectFlow(e, { fatigue: 2, rounds: 1 })).status, 'refused');
});
