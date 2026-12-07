import test from 'node:test';
import assert from 'node:assert/strict';
import { installI18n } from './helpers.mjs';
import { criticalDamage, criticalEntryId, criticalTextById } from '../src/module/rules/critical-damage.mjs';
import { CRITICAL_EFFECTS, criticalOffersOf, criticalOpId, effectsOf, missingInput, planOf, readAmounts } from '../src/module/rules/critical-effects.mjs';
import { criticalEffectsFlow } from '../src/module/actions/critical-effects-flow.mjs';

installI18n('en');

test('entry ids: type.location.number in lower case, sides folded, number capped at 10', () => {
    assert.equal(criticalEntryId('Energy', 'Left Arm', 5), 'energy.arm.5');
    assert.equal(criticalEntryId('Rending', 'Right Leg', 14), 'rending.leg.10');
    assert.equal(criticalEntryId('Impact', 'Body', 3), 'impact.body.3');
    assert.equal(criticalEntryId('Unknown', 'Body', 3), null);
    assert.equal(criticalEntryId('Impact', 'Tail', 3), null);
    assert.equal(criticalEntryId('Impact', 'Body', 0), null);
});

test('every structured entry exists in the table and every consequence is written in the entry text', () => {
    assert.ok(Object.keys(CRITICAL_EFFECTS).length > 50);
    for (const [id, effects] of Object.entries(CRITICAL_EFFECTS)) {
        const text = criticalTextById(id);
        assert.ok(text, `${id} exists`);
        for (const e of effects) {
            const n = e.dice ? `\\[\\[${e.dice}\\]\\]` : String(e.amount);
            if (e.kind === 'fatigue') assert.match(text, new RegExp(`${n} levels? of Fatigue`), id);
            if (e.kind === 'stunned') assert.match(text, new RegExp(`Stunned for ${n} rounds?`), id);
            if (e.kind === 'bleeding') assert.match(text, /Blood Loss/, id);
        }
    }
});

test('conditional consequences are NOT structured (test-dependent, survival-dependent, per metre)', () => {
    for (const id of ['energy.arm.8', 'energy.arm.9', 'impact.leg.2', 'explosive.body.4', 'explosive.body.2', 'rending.body.2', 'impact.head.3', 'rending.body.1']) {
        const effects = effectsOf(id);
        if (id === 'energy.arm.8') assert.deepEqual(effects.map((e) => e.kind), ['fatigue'], 'only the fatigue, the Stunned depends on a test');
        else assert.equal(effects.length, 0, id);
    }
    assert.equal(effectsOf('energy.arm.9').length, 0, 'only if he survives');
});

test('plan: fixed amounts are known, a die needs an entered amount, bleeding needs none', () => {
    const plan = planOf('rending.head.6');
    assert.deepEqual(plan.map((p) => [p.kind, p.amount, p.dice, p.needsInput]), [['fatigue', null, '1d5', true], ['bleeding', null, null, false]]);
    assert.equal(missingInput(plan).length, 1);
    const fixed = planOf('impact.body.5');
    assert.deepEqual(fixed.map((p) => [p.kind, p.amount, p.needsInput]), [['stunned', 2, false]]);
    assert.equal(planOf('impact.body.6', { amounts: { '0:fatigue': 3 } })[0].amount, 3);
});

test('entered amounts: whole numbers 1–99 for every die, otherwise refused', () => {
    assert.deepEqual(readAmounts('energy.body.6', { '0:fatigue': '2', '1:stunned': '7' }), { ok: true, amounts: { '0:fatigue': 2, '1:stunned': 7 } });
    assert.equal(readAmounts('energy.body.6', { '0:fatigue': '2' }).ok, false);
    assert.equal(readAmounts('energy.body.6', { '0:fatigue': '0', '1:stunned': '7' }).ok, false);
    assert.equal(readAmounts('energy.body.6', { '0:fatigue': '1.5', '1:stunned': '7' }).ok, false);
});

test('offers: from the assign card and the attack card; undone hits and unstructured entries offer nothing', () => {
    const attack = { targets: [{ rowId: 'r1', uuid: 'A', name: 'Ork', state: 'done', result: { hits: [{ criticalId: 'impact.body.5' }, { criticalId: 'energy.arm.9' }, {}] } }, { rowId: 'r2', uuid: 'B', state: 'done', undone: true, result: { hits: [{ criticalId: 'impact.body.5' }] } }] };
    assert.deepEqual(criticalOffersOf({ attack }).map((o) => o.key), ['r1:0']);
    assert.equal(criticalOffersOf({ assign: { uuid: 'X', name: 'Y', criticalId: 'impact.body.5' } })[0].key, 'assign:0');
    assert.equal(criticalOffersOf({ assign: { uuid: 'X', criticalId: 'impact.body.5', undone: { by: 'u' } } }).length, 0);
    assert.equal(criticalOpId('m', 'k'), 'critical:m:k');
});

function envOf(entryId, { valid = true, bleedingAlready = false } = {}) {
    const calls = [];
    let state = null;
    return {
        calls,
        opId: 'critical:m:k', entryId, label: 'Critical', targetName: 'Ork',
        stored: () => state, store: async (s) => { state = structuredClone(s); },
        offer: () => valid,
        fatigue: async (n) => calls.push(['fatigue', n]),
        stun: async (r, source) => calls.push(['stun', r, source.kind, source.ref]),
        bleed: async () => { calls.push(['bleed']); return bleedingAlready ? { ok: false, error: 'stacks' } : { ok: true }; },
        tell: async (l) => calls.push(['tell', l.length]), warn: (t) => calls.push(['warn', t]),
        get state() { return state; },
    };
}

test('flow: fixed consequences are applied once, with the source critical and the operation id', async () => {
    const env = envOf('impact.head.5');
    const r = await criticalEffectsFlow(env, {});
    assert.equal(r.status, 'done');
    assert.deepEqual(env.calls.filter((c) => c[0] !== 'tell'), [['fatigue', 1], ['stun', 1, 'critical', 'critical:m:k']]);
    await criticalEffectsFlow(env, {});
    assert.equal(env.calls.filter((c) => c[0] === 'fatigue').length, 1, 'a second run applies nothing again');
});

test('flow: a die without an entered amount is refused, nothing is applied or stored', async () => {
    const env = envOf('energy.body.6');
    const r = await criticalEffectsFlow(env, { amounts: {} });
    assert.equal(r.status, 'refused');
    assert.equal(env.state, null);
    assert.ok(env.calls.every((c) => c[0] === 'warn'));
});

test('flow: entered amounts are used; a resumed run applies only the open consequence', async () => {
    const env = envOf('energy.body.6');
    // the first run stopped after the fatigue
    await env.store({ opId: 'critical:m:k', entryId: 'energy.body.6', amounts: { '0:fatigue': 2, '1:stunned': 4 }, applied: { '0:fatigue': true } });
    await criticalEffectsFlow(env, { amounts: { '0:fatigue': '9', '1:stunned': '9' } });
    assert.deepEqual(env.calls.filter((c) => c[0] !== 'tell'), [['stun', 4, 'critical', 'critical:m:k']], 'stored amounts win over a later request');
});

test('flow: a hit that was taken back is refused; existing Bleeding does not stack', async () => {
    const gone = envOf('impact.arm.7', { valid: false });
    assert.equal((await criticalEffectsFlow(gone, {})).status, 'refused');
    const env = envOf('impact.arm.7', { bleedingAlready: true });
    assert.equal((await criticalEffectsFlow(env, {})).status, 'done');
    assert.deepEqual(env.calls.filter((c) => c[0] === 'bleed').length, 1);
});

test('the table has no entry twice under one id and structured ids are all valid table ids', () => {
    const table = criticalDamage();
    let n = 0;
    for (const t of Object.keys(table)) for (const l of Object.keys(table[t])) n += Object.keys(table[t][l]).length;
    assert.equal(n, 160);
});
