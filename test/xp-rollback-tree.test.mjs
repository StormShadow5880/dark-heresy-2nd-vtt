import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';
import { rollbackChanges, rollbackPlan } from '../src/module/rules/xp-rollback.mjs';
import { rollbackFlow } from '../src/module/actions/xp-rollback-flow.mjs';

// REAL project data: the costs of the powers (compendium) and the real discipline tree (rules/psychic-tree.mjs)
const powers = new Map(yaml.loadAll(fs.readFileSync(new URL('../src/packs/psychic-powers/psychic-powers.yml', import.meta.url), 'utf8')).filter(Boolean).map((p) => [p.name, p]));
const costOf = (name) => Number(powers.get(name)?.system?.cost);

let t = 0;
const buy = (log, items, name) => {
    const cost = costOf(name);
    assert.ok(cost > 0, `${name} has a price in the project data`);
    const itemId = `item-${name.replace(/\W/g, '')}`;
    items.push({ id: itemId, type: 'psychicPower', name });
    log.push({ id: `buy-${itemId}`, timestamp: ++t, type: 'spend', cost, label: name, purchase: { kind: 'power', key: name, name, itemId, prerequisites: '' } });
    return log.at(-1);
};
const view = (items) => ({ chars: {}, skills: {}, psyRating: 3, items: [...items], knownTalents: new Set() });
const planFor = (log, items, name) => rollbackPlan({ log, entryId: log.find((e) => e.label === name).id, view: view(items) });

/** Takes a purchase back the way the UI does and updates the state for the next step */
function takeBack(state, name) {
    const plan = planFor(state.log, state.items, name);
    assert.equal(plan.ok, true, `${name}: ${plan.status}`);
    const c = rollbackChanges({ plan, state: { used: state.used, log: state.log, fields: {} }, by: 'GM', at: 1000 + ++t, id: `refund-${name}` });
    state.used = c.update['system.experience.used'];
    state.log = c.log;
    state.items = state.items.filter((i) => i.id !== plan.entry.purchase.itemId);
    return plan;
}

test('real tree: Manipulate Flame (A) and Spontaneous Combustion (B, needs A): A blocked by B; B refunded at its original cost; then A refunded', () => {
    const log = [];
    const items = [];
    const a = buy(log, items, 'Manipulate Flame');
    const b = buy(log, items, 'Spontaneous Combustion');
    const state = { log, items, used: a.cost + b.cost };

    const blocked = planFor(state.log, state.items, 'Manipulate Flame');
    assert.equal(blocked.status, 'blocked');
    assert.deepEqual(blocked.blockers.map((x) => [x.entry.label, x.why]), [['Spontaneous Combustion', 'prerequisite']]);

    const planB = takeBack(state, 'Spontaneous Combustion');
    assert.equal(planB.refund, b.cost, 'the original cost of B');
    assert.equal(state.used, a.cost);

    const planA = takeBack(state, 'Manipulate Flame');
    assert.equal(planA.refund, a.cost, 'the original cost of A');
    assert.equal(state.used, 0);
    assert.ok(state.log.filter((e) => e.type === 'refund').length === 2);
});

test('real tree: the order of purchases in the log does not matter, only the dependency (a later power A is not blocked by an earlier B)', () => {
    const log = [];
    const items = [];
    buy(log, items, 'Manipulate Flame');
    buy(log, items, 'Fire Shield');
    buy(log, items, 'Spontaneous Combustion');
    // Fire Shield and Spontaneous Combustion both need only Manipulate Flame: neither blocks the other
    assert.equal(planFor(log, items, 'Fire Shield').ok, true);
    assert.equal(planFor(log, items, 'Spontaneous Combustion').ok, true);
    assert.equal(planFor(log, items, 'Manipulate Flame').status, 'blocked');
    assert.equal(planFor(log, items, 'Manipulate Flame').blockers.length, 2);
});

test('real tree with alternative ways: Inferno is reached over Molten Beam OR over Flame Breath + Sunburst', () => {
    const log = [];
    const items = [];
    for (const n of ['Manipulate Flame', 'Spontaneous Combustion', 'Molten Beam', 'Flame Breath', 'Sunburst', 'Inferno']) buy(log, items, n);
    // both ways are owned: either one can go, Inferno stays reachable
    assert.equal(planFor(log, items, 'Molten Beam').ok, true);
    assert.equal(planFor(log, items, 'Sunburst').ok, true);
    // the shared parts are needed by both ways
    assert.equal(planFor(log, items, 'Spontaneous Combustion').status, 'blocked');
    // after Molten Beam is gone only the second way is left: Sunburst and Flame Breath now block
    const state = { log, items, used: log.reduce((s, e) => s + e.cost, 0) };
    takeBack(state, 'Molten Beam');
    const sunburst = planFor(state.log, state.items, 'Sunburst');
    assert.equal(sunburst.status, 'blocked');
    assert.ok(sunburst.blockers.some((b) => b.entry.label === 'Inferno'));
    // and Inferno itself can be taken back, then Sunburst
    takeBack(state, 'Inferno');
    assert.equal(planFor(state.log, state.items, 'Sunburst').ok, true);
});

test('the flow (the same plan as the interface uses): GM only, refunds the logged cost, an Elite Advance is never taken back', async () => {
    const log = [];
    const items = [];
    const a = buy(log, items, 'Manipulate Flame');
    const b = buy(log, items, 'Spontaneous Combustion');
    log.push({ id: 'elite1', timestamp: ++t, type: 'spend', cost: 500, label: 'Elite Advance: X', elite: 'x', auto: true });
    const run = (gm, id, st) => {
        const state = { log: st.log, items: st.items, used: st.used, notes: [], applied: 0 };
        const env = {
            isGM: () => gm, lock: () => true, unlock: () => {},
            read: () => ({ log: state.log, view: view(state.items), fields: {}, used: state.used }),
            confirm: async () => true, showBlocked: async () => {}, askManual: async () => null, notify: (k) => state.notes.push(k),
            now: () => 9, uid: () => 'r', who: () => 'GM',
            apply: async (plan, changes) => { state.applied++; state.log = changes.log; state.used = changes.update['system.experience.used']; st.items = st.items.filter((i) => i.id !== plan.entry.purchase.itemId); },
        };
        return rollbackFlow(env, id).then((r) => ({ r, state }));
    };
    const st = { log, items, used: a.cost + b.cost + 500 };
    assert.equal((await run(false, 'buy-item-SpontaneousCombustion', st)).r.status, 'gmOnly');
    const blockedRun = await run(true, 'buy-item-ManipulateFlame', st);
    assert.equal(blockedRun.r.status, 'blocked');
    const ok = await run(true, 'buy-item-SpontaneousCombustion', st);
    assert.deepEqual([ok.r.ok, ok.r.refund, ok.state.used], [true, b.cost, a.cost + 500]);
    // Elite Advance: no purchase record → only the manual correction, never an automatic rollback
    assert.equal(rollbackPlan({ log, entryId: 'elite1', view: view(items) }).status, 'manual');
});
