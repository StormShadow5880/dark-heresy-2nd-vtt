import test from 'node:test';
import assert from 'node:assert/strict';
import * as t from '../src/module/tactica/tt.mjs';

const pcs = (xps) => xps.map((xp, i) => ({ id: `a${i}`, name: `SC${i}`, xp }));
const cathedral = () => t.summarizeGroup(pcs([4500, 4800, 4200, 4600, 4400]));

test('all 14 XP levels: every lower limit and the value just below are right', () => {
    t.TT_TABLE.forEach(([from, factor], i) => {
        assert.equal(t.factorFor(from), factor, `at ${from}`);
        if (i > 0) assert.equal(t.factorFor(from - 0.01), t.TT_TABLE[i - 1][1], `just below ${from}`);
        assert.equal(t.factorFor(from + 1), factor);
    });
    assert.equal(t.factorFor(99999), 35);
});

test('average 4,499.8 / 4,500: factor 8 / 10, no rounding over a limit', () => {
    assert.equal(t.summarizeGroup([{ id: 1, name: 'a', xp: 4499.8 }]).factor, 8);
    assert.equal(t.summarizeGroup([{ id: 1, name: 'a', xp: 4500 }]).factor, 10);
    // 22,499 / 5 = 4,499.8 must not round up to 4,500
    const g = t.summarizeGroup(pcs([4500, 4800, 4200, 4600, 4399]));
    assert.equal(g.average, 4499.8);
    assert.equal(g.factor, 8);
});

test('Machine Cathedral: 5 PCs, 22,500 XP, average 4,500, factor 10, TT 50', () => {
    const g = cathedral();
    assert.deepEqual([g.count, g.totalXp, g.average, g.factor, g.tt], [5, 22500, 4500, 10, 50]);
});

test('deselecting the Ex-Militarium: 4 PCs, 17,700 XP, average 4,425, factor 8, TT 32, enemy value stays 50', () => {
    const g = t.summarizeGroup(pcs([4500, 4200, 4600, 4400]));
    assert.deepEqual([g.count, g.totalXp, g.average, g.factor, g.tt], [4, 17700, 4425, 8, 32]);
    const b = t.budgetOf(g, { mode: 'dm', percent: 100 }, 0, { known: 50, unrated: 0 });
    assert.equal(b.spent.known, 50);
    assert.equal(b.ttPercent, (50 / 32) * 100);
});

test('empty group or missing XP: no misleading budget, no division by zero', () => {
    const empty = t.summarizeGroup([]);
    assert.equal(empty.status, 'empty');
    assert.equal(empty.tt, null);
    assert.equal(t.targetFor(empty, { mode: 'dm', percent: 100 }).valid, false);
    const missing = t.summarizeGroup([{ id: 1, name: 'A', xp: 4000 }, { id: 2, name: 'B', xp: undefined }]);
    assert.equal(missing.status, 'missing-xp');
    assert.deepEqual(missing.missing, ['B']);
    assert.equal(missing.factor, null);
    const b = t.budgetOf(missing, { mode: 'dm', percent: 100 }, 0, { known: 10, unrated: 0 });
    assert.equal(b.utilisation, null);
    assert.equal(b.difficulty, null);
    // a real 0 XP is accepted
    assert.equal(t.summarizeGroup([{ id: 1, name: 'New', xp: 0 }]).factor, 4);
});

test('manual XP overrides only in the plan and is marked; the sheet value stays', () => {
    const g = t.summarizeGroup([{ id: 1, name: 'A', xp: 1000, manualXp: 5000 }]);
    assert.equal(g.members[0].xp, 5000);
    assert.equal(g.members[0].sheetXp, 1000);
    assert.equal(g.members[0].manual, true);
});

test('two tokens of the same PC are one group member', () => {
    const g = t.summarizeGroup([{ id: 'x', name: 'A', xp: 4500 }, { id: 'x', name: 'A', xp: 4500 }]);
    assert.equal(g.count, 1);
});

test('normal group, plus / minus half a PC: goal 55 / 45 at TT 50 and factor 10', () => {
    const g = cathedral();
    assert.equal(t.targetFor(g, { mode: 'dh2', step: 0 }, 0.5).target, 55);
    assert.equal(t.targetFor(g, { mode: 'dh2', step: 0 }, -0.5).target, 45);
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 100 }, 0.5).target, 55);
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 100 }, -0.5).target, 45);
});

test('DH2 level lower / higher: goal 40 / 60 at average 4,500 and five PCs; the ends of the table are disabled', () => {
    const g = cathedral();
    assert.equal(t.targetFor(g, { mode: 'dh2', step: -1 }).target, 40);
    assert.equal(t.targetFor(g, { mode: 'dh2', step: 1 }).target, 60);
    assert.equal(t.targetFor(g, { mode: 'dh2', step: -1 }).factor, 8);
    const low = t.summarizeGroup(pcs([0, 0]));
    assert.equal(t.targetFor(low, { mode: 'dh2', step: -1 }).valid, false);
    assert.equal(t.dh2StepsAvailable(low)[0].allowed, false);
    const top = t.summarizeGroup(pcs([40000]));
    assert.equal(t.dh2StepsAvailable(top)[2].allowed, false);
});

test('percent goals of the Dark Maledictum mode and the two modes never combine', () => {
    const g = cathedral();
    const goals = { trivial: 15, light: 25, moderate: 38, balanced: 50, hard: 60, veryHard: 70, extreme: 80 };
    for (const [key, target] of Object.entries(goals)) assert.equal(t.targetFor(g, { mode: 'dm', percent: t.DM_TARGETS[key] }).target, target, key);
    // in DH2 mode a stored percentage has no effect, in DM mode a stored step has none
    assert.equal(t.targetFor(g, { mode: 'dh2', step: 0, percent: 140 }).target, 50);
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 100, step: 1 }).target, 50);
});

test('only the final result is rounded (commercial); goal <= 0 is an invalid combination', () => {
    const g = t.summarizeGroup(pcs([1000]));
    assert.equal(g.tt, 6);
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 75 }).target, 5); // 4.5 -> 5
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 30 }).target, 2); // 1.8
    const bad = t.targetFor(g, { mode: 'dm', percent: 30 }, -1);
    assert.equal(bad.valid, false);
    assert.equal(bad.reason, 'non-positive');
    assert.equal(t.targetFor(g, { mode: 'dm', percent: 0 }).valid, false);
});

test('Hard, TV 60, TT 50: 100 % of the goal, 120 % of the group TT, "hard"', () => {
    const g = cathedral();
    const b = t.budgetOf(g, { mode: 'dm', percent: 120 }, 0, { known: 60, unrated: 0 });
    assert.equal(b.target.target, 60);
    assert.equal(b.utilisation, 100);
    assert.equal(b.ttPercent, 120);
    assert.equal(b.difficulty, 'hard');
    assert.equal(b.rest, 0);
});

test('over budget: the real percentage and the points over the goal', () => {
    const g = cathedral();
    const b = t.budgetOf(g, { mode: 'dm', percent: 100 }, 0, { known: 65, unrated: 0 });
    assert.equal(b.utilisation, 130);
    assert.equal(b.over, 15);
    assert.equal(b.rest, -15);
});

test('comparison limits (unrounded values)', () => {
    const d = t.difficultyOf;
    assert.deepEqual([39.99, 40, 64.99, 65, 84.99, 85, 105, 105.01, 125, 125.01, 150, 150.01].map(d),
        ['trivial', 'light', 'light', 'moderate', 'moderate', 'balanced', 'balanced', 'hard', 'hard', 'veryHard', 'veryHard', 'extreme']);
});

test('unrated enemies: no verdict (no green total) for an incomplete sum', () => {
    const g = cathedral();
    const b = t.budgetOf(g, { mode: 'dm', percent: 100 }, 0, { known: 38, unrated: 2 });
    assert.equal(b.reliable, false);
    assert.equal(b.difficulty, null);
});
