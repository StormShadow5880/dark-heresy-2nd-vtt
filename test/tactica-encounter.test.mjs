import test from 'node:test';
import assert from 'node:assert/strict';
import * as e from '../src/module/tactica/encounter.mjs';

const ref = (uuid, name, role, tv, origin = 'campaign') => ({ uuid, name, role, tv, origin });
const cathedral = () => {
    const p = e.newPlan('p1', 'Maschinenkathedrale');
    const s = ref('A.s', 'Wartungsservitor', 'troop', 5);
    for (let i = 0; i < 4; i++) e.addEntry(p, s);
    const k = ref('A.k', 'Kampfservitor', 'elite', 9);
    e.addEntry(p, k); e.addEntry(p, k);
    e.addEntry(p, ref('A.t', 'Techpriester', 'elite', 12));
    return p;
};

test('Machine Cathedral: 7 enemies, TV 50; same UUID in the same wave is one line', () => {
    const p = cathedral();
    assert.equal(p.entries.length, 3);
    const t = e.totalsOf(p.entries);
    assert.deepEqual([t.enemies, t.known, t.unrated, t.complete], [7, 50, 0, true]);
    assert.deepEqual([t.byRole.troop.count, t.byRole.troop.sum, t.byRole.elite.count, t.byRole.elite.sum], [4, 20, 3, 30]);
});

test('three enemies of the same template: triple TV', () => {
    const p = e.newPlan('p');
    const r = ref('A.x', 'X', 'troop', 4);
    e.addEntry(p, r); e.addEntry(p, r); e.addEntry(p, r);
    assert.equal(e.totalsOf(p.entries).known, 12);
});

test('quantities: only positive whole numbers', () => {
    const p = cathedral();
    assert.equal(e.setCount(p, 'A.s', 'w1', 0), false);
    assert.equal(e.setCount(p, 'A.s', 'w1', 2.5), false);
    assert.equal(e.setCount(p, 'A.s', 'w1', -1), false);
    assert.equal(e.setCount(p, 'A.s', 'w1', 'x'), false);
    assert.equal(p.entries[0].count, 4);
    assert.equal(e.setCount(p, 'A.s', 'w1', 6), true);
    assert.equal(e.removeEntry(p, 'A.s', 'w1'), true);
});

test('missing TV stays open, an explicit 0 is kept', () => {
    const p = e.newPlan('p');
    e.addEntry(p, ref('A.n', 'Unrated', 'troop', null));
    e.addEntry(p, ref('A.n', 'Unrated', 'troop', null));
    e.addEntry(p, ref('A.z', 'Zero', 'troop', 0, 'manual'));
    e.addEntry(p, ref('A.k', 'Known', 'troop', '38'));
    const t = e.totalsOf(p.entries);
    assert.equal(p.entries[0].tv, null);
    assert.equal(p.entries[1].tv, 0);
    assert.deepEqual([t.known, t.unrated, t.complete], [38, 2, false]);
    assert.equal(e.describeTotal(t, { known: 'known points', unrated: 'unrated enemies' }), '38 known points + 2 unrated enemies');
    assert.equal(e.normalizeTv(undefined), null);
    assert.equal(e.normalizeTv(''), null);
    assert.equal(e.normalizeTv(-3), null);
    assert.equal(e.normalizeTv(0), 0);
});

test('warnings: many enemies, single heavy, only elites, estimates, no source; they never remove anything', () => {
    const p = e.newPlan('p');
    e.addEntry(p, ref('A.m', 'Master', 'master', 30, 'estimate'));
    let codes = e.warningsOf(p, { pcs: 5, target: 50 }).map((w) => w.code);
    assert.deepEqual(codes.sort(), ['estimated', 'only-elite', 'single-heavy']);
    const q = e.newPlan('q');
    for (let i = 0; i < 11; i++) e.addEntry(q, ref('A.t', 'T', 'troop', 1, null));
    codes = e.warningsOf(q, { pcs: 5, target: 50 }).map((w) => w.code);
    assert.ok(codes.includes('many-enemies') && codes.includes('no-source'));
    assert.equal(q.entries[0].count, 11);
    const r = e.newPlan('r');
    for (const n of ['a', 'b', 'c', 'd']) e.addEntry(r, ref(n, n, 'elite', 5));
    assert.ok(e.warningsOf(r, { pcs: 8, target: 100 }).some((w) => w.code === 'elite-guide'));
});

test('waves: Hangar Bay 30 / 15 / 20 = 65; start 30 active, 35 reserve; after losses and wave 2: 35 active, 20 reserve, 65 total', () => {
    const p = e.newPlan('h', 'Hangarbucht');
    e.addEntry(p, ref('A.a', 'A', 'troop', 30));
    const w2 = e.addWave(p, 'Zwei', { type: 'round', round: 3 });
    const w3 = e.addWave(p, 'Drei', { type: 'manual' });
    e.addEntry(p, ref('A.b', 'B', 'troop', 15), w2.id);
    e.addEntry(p, ref('A.c', 'C', 'troop', 20), w3.id);
    let w = e.waveTotals(p);
    assert.deepEqual([w.planned, w.active, w.reserve], [65, 30, 35]);
    w = e.waveTotals(p, 10);
    assert.deepEqual([w.planned, w.active, w.reserve], [65, 20, 35]);
    assert.deepEqual(e.wavesDueAtRound(p, 3).map((x) => x.id), [w2.id]);
    assert.equal(e.wavesDueAtRound(p, 2).length, 0);
    w2.activated = true; // only after the GM confirmed
    w = e.waveTotals(p, 10);
    assert.deepEqual([w.planned, w.active, w.reserve], [65, 35, 20]);
});

test('save, duplicate and import: separate ids, same content, missing UUIDs visible, no overwrite', () => {
    const p = cathedral();
    p.sceneUuid = 'Scene.x';
    const copy = e.duplicatePlan(p, 'p2');
    assert.notEqual(copy.id, p.id);
    assert.deepEqual({ ...copy, id: 0 }, { ...p, id: 0 });
    const r = e.importPlan(e.exportPlan(p), 'p3', (uuid) => uuid !== 'A.t');
    assert.ok(r.ok);
    assert.equal(r.plan.id, 'p3');
    assert.deepEqual(r.plan.entries, p.entries);
    assert.deepEqual(r.missing, ['A.t']);
    assert.deepEqual(r.plan.unresolved, ['A.t']);
    assert.equal(r.plan.name, p.name);
});

test('import checks: format, version, numbers', () => {
    assert.equal(e.importPlan('nonsense', 'x').ok, false);
    assert.equal(e.importPlan(JSON.stringify({ format: 'other' }), 'x').ok, false);
    assert.deepEqual(e.importPlan(JSON.stringify({ format: 'tactica-imperialis', version: 99 }), 'x').errors, ['version']);
    const bad = e.importPlan(JSON.stringify({ format: 'tactica-imperialis', version: 1, name: 'n', entries: [{ uuid: 'a', count: -2, tv: 5 }, { uuid: 'b', count: 2, tv: -4, role: 'elite' }, { count: 1 }] }), 'x');
    assert.ok(bad.ok);
    assert.equal(bad.plan.entries.length, 1);
    assert.equal(bad.plan.entries[0].tv, null);
    assert.ok(bad.warnings.length >= 2);
});

test('loading shows changes against the stored state; recalculating is a deliberate act', () => {
    const p = cathedral();
    p.xpSnapshot = { 'A.p1': 4500 };
    const current = { xp: { 'A.p1': 4800 }, tv: { 'A.s': { tv: 6, origin: 'campaign', role: 'troop' }, 'A.k': { tv: 9 }, 'A.t': { tv: 12 } } };
    const ch = e.changesSince(p, current);
    assert.deepEqual(ch.map((c) => c.kind).sort(), ['tv', 'xp']);
    assert.equal(p.entries[0].tv, 5);
    e.refreshEntries(p, current.tv);
    assert.equal(p.entries[0].tv, 6);
});

test('goal: one method; old plans (percent, table level, circumstances) map to a fixed level', () => {
    assert.deepEqual(e.newPlan('p', 'x').goal, { key: 'balanced' });
    assert.deepEqual(e.normalizeGoal({ mode: 'dm', percent: 120, key: 'hard', step: 0 }), { key: 'hard' });
    assert.deepEqual(e.normalizeGoal({ mode: 'dm', percent: 75, key: '' }), { key: 'moderate' });
    assert.deepEqual(e.normalizeGoal({ mode: 'dm', percent: 133, key: 'custom' }), { key: 'balanced' });
    assert.deepEqual(e.normalizeGoal({ mode: 'dh2', percent: 140, step: 1 }), { key: 'balanced' });
    assert.deepEqual(e.normalizeGoal(undefined), { key: 'balanced' });
    const imported = e.importPlan(JSON.stringify({ format: 'tactica-imperialis', version: 1, name: 'old', goal: { mode: 'dm', percent: 50 }, circumstances: 1 }), 'n');
    assert.equal(imported.plan.goal.key, 'light');
    assert.equal(imported.plan.circumstances, undefined);
});
