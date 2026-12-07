import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { claim, conditionIdOf, conditionView, expiredByTime, isClaimed, newCondition, tickTurn, turnDuties } from '../src/module/rules/conditions.mjs';
import { claimStore, tryEndFlow, turnStartFlow } from '../src/module/combat/condition-flows.mjs';

installI18n('en');

// ---------- ids and data ----------

test('a condition is recognised by its stable id, then by a core status, last by the old English name', () => {
    assert.equal(conditionIdOf({ flag: { id: 'burning' }, name: 'Fackel' }), 'burning');
    assert.equal(conditionIdOf({ statuses: ['stun'], name: 'Benommen' }), 'stunned');
    assert.equal(conditionIdOf({ name: ' Bleeding ' }), 'bleeding');
    assert.equal(conditionIdOf({ name: 'Brennend' }), null, 'a translated name alone is not an id');
    assert.equal(conditionIdOf({ flag: { id: 'nonsense' }, name: 'Something' }), null);
});

test('Burning and Bleeding end by a test, never by a fixed duration', () => {
    assert.deepEqual(newCondition({ id: 'burning', end: { type: 'fixed', unit: 'turns', amount: 1 } }).flag.end, { type: 'test', test: 'extinguish' });
    assert.deepEqual(newCondition({ id: 'bleeding' }).flag.end, { type: 'test', test: 'treat' });
});

test('Stunned takes its duration from the cause: no default, a missing duration stays open, 0 is refused', () => {
    const open = newCondition({ id: 'stunned', source: { kind: 'critical', label: 'Head 5' } });
    assert.deepEqual([open.ok, open.flag.end.type, open.flag.end.open], [true, 'manual', true]);
    assert.equal(newCondition({ id: 'stunned', end: { type: 'fixed', unit: 'turns', amount: 0 } }).ok, false);
    assert.equal(newCondition({ id: 'stunned', end: { type: 'fixed', unit: 'turns', amount: 'x' } }).ok, false);
    const fixed = newCondition({ id: 'stunned', source: { kind: 'stun-attack', label: 'Ana' }, end: { type: 'fixed', unit: 'turns', amount: 3 } });
    assert.deepEqual(fixed.flag.end, { type: 'fixed', unit: 'turns', amount: 3, remaining: 3 });
    assert.equal(fixed.flag.source.kind, 'stun-attack');
});

test('Unconscious: the duration of the cause, otherwise 10 minutes (on the game clock)', () => {
    const d = newCondition({ id: 'unconscious', now: { worldTime: 1000 } }).flag.end;
    assert.deepEqual([d.amount, d.endsAt, d.defaulted], [10, 1600, true]);
    const given = newCondition({ id: 'unconscious', end: { type: 'fixed', unit: 'minutes', amount: 4 }, now: { worldTime: 0 } }).flag.end;
    assert.deepEqual([given.amount, given.endsAt, given.defaulted], [4, 240, undefined]);
    assert.equal(expiredByTime({ end: given }, 239), false);
    assert.equal(expiredByTime({ end: given }, 240), true);
    assert.equal(expiredByTime({ end: { type: 'manual' } }, 9999), false);
});

test('a stun counts the own turns of the character: the turn is lost, the last one ends it, nothing expires after "one round" by itself', () => {
    let flag = newCondition({ id: 'stunned', end: { type: 'fixed', unit: 'turns', amount: 2 } }).flag;
    let t = tickTurn(flag);
    assert.deepEqual([t.lost, t.ended, t.flag.end.remaining], [true, false, 1]);
    t = tickTurn(t.flag);
    assert.deepEqual([t.lost, t.ended, t.flag.end.remaining], [true, true, 0]);
    // by hand and by test: no tick at all
    assert.equal(tickTurn({ id: 'burning', end: { type: 'test', test: 'extinguish' } }).applies, false);
    assert.equal(tickTurn({ id: 'stunned', end: { type: 'manual' } }).ended, false);
});

test('the view of a condition says how it ends', () => {
    const v = (flag) => conditionView({ effectId: 'e', id: flag.id, flag }, { worldTime: 100 });
    assert.equal(v(newCondition({ id: 'bleeding' }).flag).endKey, 'DH2.Conditions.End.Treat');
    assert.equal(v(newCondition({ id: 'burning' }).flag).endKey, 'DH2.Conditions.End.Extinguish');
    assert.equal(v(newCondition({ id: 'stunned' }).flag).endKey, 'DH2.Conditions.End.Open');
    const turns = v(newCondition({ id: 'stunned', end: { type: 'fixed', unit: 'turns', amount: 2 } }).flag);
    assert.deepEqual([turns.endKey, turns.endData], ['DH2.Conditions.End.Turns', { left: 2, amount: 2 }]);
    const min = v(newCondition({ id: 'unconscious', now: { worldTime: 100 } }).flag);
    assert.deepEqual(min.endData, { amount: 10, left: 10 });
});

// ---------- once per round ----------

test('several Bleeding or Burning effects are one duty at the start of the turn', () => {
    const c = (id, effectId) => ({ id, effectId, flag: newCondition({ id }).flag });
    const duties = turnDuties([c('bleeding', 'a'), c('bleeding', 'b'), c('burning', 'c'), c('burning', 'd')]);
    assert.deepEqual([duties.bleed, duties.burn, duties.stunned.length], [true, true, 0]);
    assert.deepEqual(turnDuties([]), { bleed: false, burn: false, stunned: [] });
});

test('claims: the second claim of the same duty in the same round is refused, the next round is free, old rounds are dropped', () => {
    const a = claim({}, 'bleed', 3, 'c1');
    assert.equal(a.ok, true);
    assert.equal(claim(a.claims, 'bleed', 3, 'c1').ok, false);
    assert.equal(claim(a.claims, 'burn', 3, 'c1').ok, true, 'another duty');
    assert.equal(claim(a.claims, 'bleed', 3, 'c2').ok, true, 'another character');
    const next = claim(a.claims, 'bleed', 5, 'c1');
    assert.equal(next.ok, true);
    assert.equal(isClaimed(next.claims, 'bleed', 3, 'c1'), false, 'round 3 is gone');
});

// ---------- turn start flow ----------

function turnEnv({ conditions, round = 2 }) {
    let claims = {};
    const store = claimStore({ get: () => claims, set: async (c) => { claims = c; }, round });
    const log = { bleed: 0, burn: 0, lost: [], updated: [], removed: [] };
    const env = {
        conditions,
        takeClaim: (kind) => store.take(kind, 'cmb1'),
        bleed: async () => { log.bleed++; },
        burn: async () => { log.burn++; },
        loseTurn: async (x) => { log.lost.push(x); },
        updateEffect: async (id, flag) => { log.updated.push([id, flag.end.remaining]); },
        removeEffect: async (id) => { log.removed.push(id); },
    };
    return { env, log, store };
}
const cond = (id, effectId, end) => ({ id, effectId, flag: newCondition({ id, end }).flag });

test('turn start: two Bleeding effects cost 1 Fatigue once, two Burning effects burn once', async () => {
    const { env, log } = turnEnv({ conditions: [cond('bleeding', 'a'), cond('bleeding', 'b'), cond('burning', 'c'), cond('burning', 'd')] });
    assert.deepEqual(await turnStartFlow(env), ['bleed', 'burn']);
    assert.deepEqual([log.bleed, log.burn], [1, 1]);
});

test('turn start twice in the same round (turn moved back and forth, two clients) applies nothing the second time', async () => {
    const { env, log } = turnEnv({ conditions: [cond('bleeding', 'a'), cond('burning', 'c'), cond('stunned', 's', { type: 'fixed', unit: 'turns', amount: 3 })] });
    assert.deepEqual(await turnStartFlow(env), ['bleed', 'burn', 'stun']);
    assert.deepEqual(await turnStartFlow(env), []);
    assert.deepEqual([log.bleed, log.burn, log.lost.length, log.updated.length], [1, 1, 1, 1]);
});

test('turn start: a stun of 2 turns loses two turns and then ends, in two different rounds', async () => {
    const s = cond('stunned', 's', { type: 'fixed', unit: 'turns', amount: 2 });
    let claims = {};
    const log = { removed: [], lost: [] };
    let current = s;
    for (const round of [2, 3, 4]) {
        const store = claimStore({ get: () => claims, set: async (c) => { claims = c; }, round });
        const gone = log.removed.length > 0;
        if (gone) break;
        await turnStartFlow({
            conditions: [current], takeClaim: (k) => store.take(k, 'cmb1'), bleed: async () => {}, burn: async () => {},
            loseTurn: async (x) => log.lost.push(x.lost),
            updateEffect: async (id, flag) => { current = { ...current, flag }; },
            removeEffect: async (id) => { log.removed.push(id); },
        });
    }
    assert.deepEqual(log.lost, [true, true]);
    assert.deepEqual(log.removed, ['s']);
});

test('several stun effects run side by side: each counts down once, the turn is lost once', async () => {
    const { env, log } = turnEnv({ conditions: [cond('stunned', 's1', { type: 'fixed', unit: 'turns', amount: 1 }), cond('stunned', 's2', { type: 'fixed', unit: 'turns', amount: 3 })] });
    await turnStartFlow(env);
    assert.deepEqual(log.removed, ['s1']);
    assert.deepEqual(log.updated, [['s2', 2]]);
    assert.equal(log.lost.length, 1);
    assert.equal(log.lost[0].lost, true);
});

test('a stun that is by hand or open is not counted', async () => {
    const { env, log } = turnEnv({ conditions: [cond('stunned', 's', { type: 'manual' })] });
    assert.deepEqual(await turnStartFlow(env), []);
    assert.equal(log.lost.length, 0);
});

// ---------- treat and extinguish ----------

function tryEnv({ kind, conditions, roll = { success: true, total: 10 }, charge = true, round = 2, claims = {} }) {
    let held = claims;
    const store = claimStore({ get: () => held, set: async (c) => { held = c; }, round });
    const log = { charged: [], rolls: [], ended: [], told: [], warned: [] };
    return {
        log,
        env: {
            key: 'actor1', kind, actorName: 'Ana', conditions, round, store, subject: 'actor1',
            charge: async (n) => { log.charged.push(n); return charge; },
            target: () => 40,
            roll: async (t) => { log.rolls.push(t); return typeof roll === 'function' ? roll() : roll; },
            endAll: async (id) => { log.ended.push(id); },
            tell: async (title) => { log.told.push(title); },
            warn: (t) => log.warned.push(t),
        },
    };
}
const bleeding = [cond('bleeding', 'a'), cond('bleeding', 'b')];
const burning = [cond('burning', 'c'), cond('burning', 'd')];

test('treating Bleeding: one try per round for all effects; success ends all of them; a free action charges nothing', async () => {
    const { env, log } = tryEnv({ kind: 'treat', conditions: bleeding });
    assert.equal((await tryEndFlow(env)).status, 'success');
    assert.deepEqual(log.ended, ['bleeding']);
    assert.equal(log.charged.length, 0);
    assert.equal(log.rolls.length, 1);
});

test('a failed treatment blocks a second try in the same round, the next round allows one', async () => {
    const { env, log } = tryEnv({ kind: 'treat', conditions: bleeding, roll: { success: false, total: 88 } });
    assert.equal((await tryEndFlow(env)).status, 'failure');
    assert.equal((await tryEndFlow(env)).status, 'refused');
    assert.equal(log.rolls.length, 1);
    assert.equal(log.ended.length, 0);
    env.round = 3;
    env.store = claimStore({ get: () => ({ 'treat|2|actor1': true }), set: async () => {}, round: 3 });
    assert.equal((await tryEndFlow(env)).status, 'failure');
    assert.equal(log.rolls.length, 2);
});

test('putting out the fire is a full action: charged once, once per round, success ends all Burning effects', async () => {
    const { env, log } = tryEnv({ kind: 'extinguish', conditions: burning });
    assert.equal((await tryEndFlow(env)).status, 'success');
    assert.equal(log.charged.length, 1);
    assert.deepEqual(log.ended, ['burning']);
    assert.equal((await tryEndFlow(env)).status, 'refused');
    assert.equal(log.charged.length, 1, 'no second charge');
});

test('no action left: the fire attempt is not rolled and not claimed', async () => {
    const { env, log } = tryEnv({ kind: 'extinguish', conditions: burning, charge: false });
    assert.equal((await tryEndFlow(env)).status, 'no-action');
    assert.equal(log.rolls.length, 0);
    assert.equal(env.store.peek('extinguish', 'actor1'), false);
});

test('double click at the same moment: one roll, one claim, one charge', async () => {
    let release;
    const gate = new Promise((res) => { release = res; });
    const { env, log } = tryEnv({ kind: 'extinguish', conditions: burning });
    env.charge = async (n) => { log.charged.push(n); await gate; return true; };
    const first = tryEndFlow(env);
    assert.equal((await tryEndFlow(env)).status, 'busy');
    release();
    assert.equal((await first).status, 'success');
    assert.equal(log.rolls.length, 1);
    assert.equal(log.charged.length, 1);
});

test('nothing to end: refused without roll', async () => {
    const { env, log } = tryEnv({ kind: 'treat', conditions: burning });
    assert.equal((await tryEndFlow(env)).status, 'refused');
    assert.equal(log.rolls.length, 0);
});

test('without a combat there is no round and no claim: the try works, the action account is the only limit', async () => {
    const { env, log } = tryEnv({ kind: 'treat', conditions: bleeding, roll: { success: false, total: 90 }, round: null });
    assert.equal((await tryEndFlow(env)).status, 'failure');
    assert.equal((await tryEndFlow(env)).status, 'failure');
    assert.equal(log.rolls.length, 2);
});
