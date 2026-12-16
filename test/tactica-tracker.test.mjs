import test from 'node:test';
import assert from 'node:assert/strict';
import { trackerSummary } from '../src/module/tactica/tracker.mjs';
import * as e from '../src/module/tactica/encounter.mjs';

const plan = () => {
    const p = e.newPlan('p');
    e.addEntry(p, { uuid: 'A.s', name: 'S', role: 'troop', tv: 5 });
    e.setCount(p, 'A.s', 'w1', 4);
    const w2 = e.addWave(p, 'two', { type: 'manual' });
    e.addEntry(p, { uuid: 'A.k', name: 'K', role: 'elite', tv: 9 }, w2.id);
    return p;
};
const tok = (i, o = {}) => ({ planId: 'p', wave: 'w1', entryUuid: 'A.s', tv: 5, defeated: false, pc: false, ...o });

test('tracker row: active TV counts every token on its own, defeated tokens are left out and counted again on return', () => {
    const p = plan();
    const cs = [tok(1), tok(2), tok(3), tok(4, { defeated: true }), { pc: true }, { pc: true }];
    let s = trackerSummary(p, cs, { groupTT: 50 });
    assert.deepEqual([s.groupTT, s.start, s.active, s.reserve, s.pcs, s.npcs], [50, 20, 15, 9, 2, 3]);
    cs[3].defeated = false; // returns
    s = trackerSummary(p, cs, { groupTT: 50 });
    assert.deepEqual([s.active, s.npcs], [20, 4]);
});

test('tracker row: tokens of other fights and wounded but able enemies', () => {
    const p = plan();
    const s = trackerSummary(p, [tok(1), tok(2, { planId: 'other' }), tok(3, { tv: null })], {});
    assert.equal(s.active, 5 + 5); // a missing token TV falls back to the plan entry, other plans are ignored
    assert.equal(s.npcs, 2);
});

test('same actor on two tokens counts twice (separate tokens)', () => {
    const s = trackerSummary(plan(), [tok(1), tok(2)], {});
    assert.equal(s.active, 10);
});

test('an enemy without any TV is reported as unrated, not counted as zero', () => {
    const p = e.newPlan('p');
    e.addEntry(p, { uuid: 'A.x', name: 'X', tv: null });
    const s = trackerSummary(p, [{ planId: 'p', wave: 'w1', entryUuid: 'A.x', tv: null, defeated: false, pc: false }], {});
    assert.deepEqual([s.active, s.unrated], [0, 1]);
});
