import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { manualRefundCheck, rollbackChanges, rollbackPlan, viewWithout } from '../src/module/rules/xp-rollback.mjs';
import { rollbackFlow } from '../src/module/actions/xp-rollback-flow.mjs';

installI18n('en');

const entry = (id, t, purchase, extra = {}) => ({ id, timestamp: t, type: 'spend', label: id, cost: 100, purchase, ...extra });
const view = (over = {}) => ({
    chars: { agility: 45, strength: 30 },
    skills: { dodge: { label: 'Dodge', advance: 2, isSpecialist: false } },
    psyRating: 0,
    items: [],
    knownTalents: new Set(),
    ...over,
});
const fields = { 'system.skills.dodge': { advance: 2, cost: 300 }, 'system.characteristics.agility': { advance: 1, cost: 100 } };

test('a purchase without later dependants can be taken back and refunds the paid EP', () => {
    const log = [entry('a', 1, { kind: 'skill', key: 'dodge' }, { cost: 150 })];
    const plan = rollbackPlan({ log, entryId: 'a', view: view(), fields });
    assert.deepEqual([plan.ok, plan.status, plan.refund], [true, 'ok', 150]);
});

test('a later advance of the same skill blocks, the later one can be taken back first', () => {
    const log = [entry('a', 1, { kind: 'skill', key: 'dodge' }), entry('b', 2, { kind: 'skill', key: 'dodge' })];
    const plan = rollbackPlan({ log, entryId: 'a', view: view(), fields });
    assert.equal(plan.status, 'blocked');
    assert.deepEqual(plan.blockers.map((b) => [b.entry.id, b.why]), [['b', 'sameAdvance']]);
    assert.equal(rollbackPlan({ log, entryId: 'b', view: view(), fields }).ok, true);
    // once b is refunded, a is free
    log[1].refunded = { by: 'GM', at: 3 };
    assert.equal(rollbackPlan({ log, entryId: 'a', view: view(), fields }).ok, true);
});

test('an earlier purchase of another value does not block', () => {
    const log = [entry('a', 1, { kind: 'skill', key: 'dodge' }), entry('b', 2, { kind: 'char', key: 'strength' })];
    assert.equal(rollbackPlan({ log, entryId: 'a', view: view(), fields }).ok, true);
});

test('a later talent that needs the characteristic advance blocks; one that already did not meet it does not', () => {
    const talent = (id, t, pre) => entry(id, t, { kind: 'talent', key: id, name: id, itemId: id, prerequisites: pre });
    // Agility 45 now, 40 without the advance
    const log = [entry('adv', 1, { kind: 'char', key: 'agility' }), talent('t1', 2, 'Agility 45')];
    const view1 = view({ items: [{ id: 't1', type: 'talent', name: 't1' }] });
    const plan = rollbackPlan({ log, entryId: 'adv', view: view1, fields });
    assert.equal(plan.status, 'blocked');
    assert.equal(plan.blockers[0].why, 'prerequisite');
    // Agility 40 is still met without the advance
    log[1] = talent('t2', 2, 'Agility 40');
    assert.equal(rollbackPlan({ log, entryId: 'adv', view: view1, fields }).ok, true);
});

test('a later talent that needs an earlier talent blocks it', () => {
    const log = [
        entry('t1', 1, { kind: 'talent', key: 'Frenzy', name: 'Frenzy', itemId: 'i1', prerequisites: '' }),
        entry('t2', 2, { kind: 'talent', key: 'Berserk', name: 'Berserk', itemId: 'i2', prerequisites: 'Frenzy' }),
    ];
    const v = view({ knownTalents: new Set(['frenzy']), items: [{ id: 'i1', type: 'talent', name: 'Frenzy' }, { id: 'i2', type: 'talent', name: 'Berserk' }] });
    const plan = rollbackPlan({ log, entryId: 't1', view: v, fields });
    assert.equal(plan.status, 'blocked');
    assert.equal(plan.blockers[0].entry.id, 't2');
    assert.equal(rollbackPlan({ log, entryId: 't2', view: v, fields }).ok, true);
});

test('prerequisites that cannot be read never block', () => {
    const log = [
        entry('adv', 1, { kind: 'char', key: 'agility' }),
        entry('t', 2, { kind: 'talent', key: 'x', name: 'x', itemId: 'x', prerequisites: 'Weapon Training (any melee)' }),
    ];
    assert.equal(rollbackPlan({ log, entryId: 'adv', view: view(), fields }).ok, true);
});

test('an old entry without purchase record is never estimated: status manual', () => {
    const log = [entry('old', 1, undefined, { cost: 200 })];
    const plan = rollbackPlan({ log, entryId: 'old', view: view(), fields });
    assert.deepEqual([plan.ok, plan.status, plan.refund], [false, 'manual', 0]);
});

test('awards, refunds, already refunded and unknown entries cannot be taken back', () => {
    const log = [{ id: 'aw', type: 'award', cost: 500, timestamp: 1 }, entry('r', 2, { kind: 'skill', key: 'dodge' }, { refunded: { by: 'GM', at: 3 } })];
    assert.equal(rollbackPlan({ log, entryId: 'aw', view: view(), fields }).status, 'notSpend');
    assert.equal(rollbackPlan({ log, entryId: 'r', view: view(), fields }).status, 'refunded');
    assert.equal(rollbackPlan({ log, entryId: 'zz', view: view(), fields }).status, 'notFound');
});

test('a sheet that no longer shows the advance is inconsistent, not guessed', () => {
    const log = [entry('a', 1, { kind: 'skill', key: 'dodge' })];
    const plan = rollbackPlan({ log, entryId: 'a', view: view(), fields: { 'system.skills.dodge': { advance: 0, cost: 0 } } });
    assert.equal(plan.status, 'inconsistent');
});

test('viewWithout does not change the original view', () => {
    const v = view();
    const w = viewWithout(v, { kind: 'char', key: 'agility' });
    assert.equal(w.chars.agility, 40);
    assert.equal(v.chars.agility, 45);
});

test('manual refund: positive whole amount, not more than the entry cost, once', () => {
    const log = [entry('old', 1, undefined, { cost: 200 })];
    assert.equal(manualRefundCheck({ log, entryId: 'old', amount: '150' }).amount, 150);
    for (const bad of ['', '0', '-5', '1.5', 'abc', '201']) assert.equal(manualRefundCheck({ log, entryId: 'old', amount: bad }).ok, false, bad);
    log[0].refunded = {};
    assert.equal(manualRefundCheck({ log, entryId: 'old', amount: 10 }).reason, 'refunded');
});

test('rollbackChanges: refunds EP, lowers advance and cost, marks the entry and logs the refund', () => {
    const log = [entry('a', 1, { kind: 'skill', key: 'dodge' }, { cost: 150 })];
    const plan = rollbackPlan({ log, entryId: 'a', view: view(), fields });
    const c = rollbackChanges({ plan, state: { used: 400, log, fields }, by: 'GM', at: 9, id: 'r1' });
    assert.equal(c.update['system.experience.used'], 250);
    assert.equal(c.update['system.skills.dodge.advance'], 1);
    assert.equal(c.update['system.skills.dodge.cost'], 150);
    assert.deepEqual(c.log[0].refunded, { by: 'GM', at: 9, amount: 150, manual: false });
    assert.deepEqual([c.log[1].type, c.log[1].cost, c.log[1].refundOf], ['refund', 150, 'a']);
    assert.equal(log[0].refunded, undefined, 'the input is not changed');
});

// ---------- the process ----------

function makeEnv(log, { gm = true, confirm = true, manual = null, fail = false, vw = view() } = {}) {
    const state = { used: 400, log, applied: [], notes: [], locks: 0 };
    const env = {
        isGM: () => gm,
        lock: () => (state.locks ? false : ++state.locks > 0),
        unlock: () => { state.locks = 0; },
        read: () => ({ log: state.log, view: vw, fields, used: state.used }),
        confirm: async () => confirm,
        showBlocked: async (p) => state.notes.push(`blocked:${p.blockers.map((b) => b.entry.id)}`),
        askManual: async () => manual,
        notify: (k) => state.notes.push(k),
        now: () => 10, uid: () => 'r1', who: () => 'GM',
        apply: async (plan, changes) => {
            if (fail) throw new Error('boom');
            state.applied.push(changes);
            state.log = changes.log;
            state.used = changes.update['system.experience.used'];
        },
    };
    return { env, state };
}

test('flow: only the GM; a player changes nothing', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' })], { gm: false });
    assert.equal((await rollbackFlow(env, 'a')).status, 'gmOnly');
    assert.equal(state.applied.length, 0);
});

test('flow: success refunds once; a second run finds it refunded', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' })]);
    const r = await rollbackFlow(env, 'a');
    assert.deepEqual([r.ok, r.refund, state.used], [true, 100, 300]);
    const again = await rollbackFlow(env, 'a');
    assert.deepEqual([again.ok, again.status], [false, 'refunded']);
    assert.equal(state.applied.length, 1);
});

test('flow: blocked shows the blockers and changes nothing', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' }), entry('b', 2, { kind: 'skill', key: 'dodge' })]);
    const r = await rollbackFlow(env, 'a');
    assert.equal(r.status, 'blocked');
    assert.deepEqual(state.notes, ['blocked:b']);
    assert.equal(state.applied.length, 0);
});

test('flow: cancel in the dialog changes nothing', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' })], { confirm: false });
    assert.equal((await rollbackFlow(env, 'a')).status, 'cancelled');
    assert.equal(state.applied.length, 0);
});

test('flow: a failed write reports failure and the lock is free again', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' })], { fail: true });
    assert.equal((await rollbackFlow(env, 'a')).status, 'failed');
    assert.equal(state.locks, 0);
});

test('flow: a running rollback blocks a second one', async () => {
    const { env, state } = makeEnv([entry('a', 1, { kind: 'skill', key: 'dodge' })]);
    state.locks = 1;
    assert.equal((await rollbackFlow(env, 'a')).status, 'busy');
});

test('flow: old entry → GM enters the amount by hand, only EP change', async () => {
    const { env, state } = makeEnv([entry('old', 1, undefined, { cost: 200 })], { manual: { amount: '120', note: 'typo' } });
    const r = await rollbackFlow(env, 'old');
    assert.deepEqual([r.ok, r.refund, state.used], [true, 120, 280]);
    assert.equal(Object.keys(state.applied[0].update).length, 1, 'no advance is touched');
    assert.equal(state.log.at(-1).manual, true);
});

test('flow: manual dialog cancelled or invalid amount changes nothing', async () => {
    const a = makeEnv([entry('old', 1, undefined, { cost: 200 })], { manual: null });
    assert.equal((await rollbackFlow(a.env, 'old')).status, 'cancelled');
    const b = makeEnv([entry('old', 1, undefined, { cost: 200 })], { manual: { amount: '999' } });
    assert.equal((await rollbackFlow(b.env, 'old')).status, 'invalid');
    assert.equal(a.state.applied.length + b.state.applied.length, 0);
});
