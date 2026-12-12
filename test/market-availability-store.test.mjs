import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAvailability, entryKey, lookup, planCheck, record, reset, rolledEntry } from '../src/module/rules/market/availability-store.mjs';
import { WEEK } from '../src/module/rules/market/retry.mjs';

const ev = (o = {}) => ({ ok: true, blocked: false, chance: 45, always: false, exotic: false, tier: 'scarce', ...o });
const base = { now: 1000, visitId: 'v1', routesOpen: true };

test('plan: item data missing, blocked, always, exotic', () => {
    assert.equal(planCheck({ ...base, evaluation: null }).action, 'missing');
    assert.equal(planCheck({ ...base, evaluation: { ok: false } }).action, 'missing');
    assert.equal(planCheck({ ...base, evaluation: ev({ blocked: true }) }).action, 'blocked');
    assert.equal(planCheck({ ...base, evaluation: ev({ chance: 0 }) }).action, 'blocked');
    assert.equal(planCheck({ ...base, evaluation: ev({ chance: 100, always: true }) }).action, 'always');
    assert.equal(planCheck({ ...base, evaluation: ev({ exotic: true, chance: null }) }).action, 'exotic');
});

test('plan: first check rolls with the chance; a found item stays found, also in a later visit', () => {
    assert.deepEqual(planCheck({ ...base, evaluation: ev() }), { action: 'roll', chance: 45, retry: null });
    const found = { success: true, visitId: 'v0' };
    assert.equal(planCheck({ ...base, evaluation: ev(), entry: found }).action, 'found');
});

test('plan: a failure waits a week in the same visit, a new visit allows a roll at once', () => {
    const failed = { success: false, visitId: 'v1', attemptedAt: 1000 };
    const wait = planCheck({ ...base, now: 2000, evaluation: ev(), entry: failed });
    assert.equal(wait.action, 'wait');
    assert.equal(wait.retry.remaining, WEEK - 1000);
    assert.equal(planCheck({ ...base, visitId: 'v2', evaluation: ev(), entry: failed }).action, 'roll');
    assert.equal(planCheck({ ...base, now: 1000 + WEEK, evaluation: ev(), entry: failed }).action, 'roll');
    assert.equal(planCheck({ ...base, now: 1000 + WEEK, routesOpen: false, evaluation: ev(), entry: failed }).action, 'wait');
});

test('plan: a clock set back is no second chance', () => {
    const failed = { success: false, visitId: 'v1', attemptedAt: 5000 };
    assert.equal(planCheck({ ...base, now: 100, evaluation: ev(), entry: failed }).action, 'wait');
});

test('records: per area and variant, not per character; reset by item, area, all', () => {
    let s = emptyAvailability();
    const kA = entryKey('Compendium.x.a', 'standard');
    const kB = entryKey('Compendium.x.a', 'good');
    assert.notEqual(kA, kB);
    s = record(s, 'w1', kA, rolledEntry({ roll: 40, chance: 45, tier: 'scarce', visitId: 'v1', now: 1, by: 'u' }));
    s = record(s, 'w1', kB, rolledEntry({ roll: 60, chance: 15, tier: 'rare', visitId: 'v1', now: 1, by: 'u' }));
    assert.equal(lookup(s, 'w1', kA).success, true);
    assert.equal(lookup(s, 'w1', kB).success, false);
    assert.equal(lookup(s, 'w2', kA), null);
    const before = JSON.stringify(s);
    const r1 = reset(s, { areaId: 'w1', key: kA });
    assert.equal(lookup(r1, 'w1', kA), null);
    assert.equal(lookup(r1, 'w1', kB).success, false);
    assert.equal(JSON.stringify(s), before); // the old state is untouched
    assert.deepEqual(reset(s, { areaId: 'w1' }).areas, {});
    assert.deepEqual(reset(s), emptyAvailability());
});

test('rolledEntry: the roll equal to the chance succeeds', () => {
    assert.equal(rolledEntry({ roll: 45, chance: 45 }).success, true);
    assert.equal(rolledEntry({ roll: 46, chance: 45 }).success, false);
});
