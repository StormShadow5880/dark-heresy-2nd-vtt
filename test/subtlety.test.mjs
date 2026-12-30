import test from 'node:test';
import assert from 'node:assert/strict';
import { change, clampSubtlety, coverUpFormula, coverUpStatus, emptyState, lossResult, starSystemChange, subtletyTest, tierOf, undo } from '../src/module/rules/subtlety.mjs';
import { TIERS, tierKeyOf } from '../src/module/rules/subtlety-tiers.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));

test('Subtlety: 0-100, start 50, clamped', () => {
    assert.equal(emptyState().value, 50);
    assert.equal(clampSubtlety(130), 100);
    assert.equal(clampSubtlety(-4), 0);
    assert.equal(clampSubtlety('x'), 0);
});

test('Subtlety tiers: the special level 0 and ten bands; 100 belongs to the last', () => {
    assert.equal(TIERS.length, 11);
    assert.equal(tierOf(0).key, 0);
    assert.equal(tierOf(1).from, 1);
    assert.equal(tierOf(10).to, 10);
    assert.equal(tierOf(11).from, 11);
    assert.equal(tierOf(100).to, 100);
    assert.equal(tierOf(100).key, 10);
    assert.equal(tierKeyOf(3), 'DH2.Subtlety.Tier3');
});

test('Subtlety tiers: every level has a name and a text in both language files', async () => {
    const { readFileSync } = await import('node:fs');
    for (const lang of ['en', 'de']) {
        const json = JSON.parse(readFileSync(new URL(`../src/lang/${lang}.json`, import.meta.url), 'utf8'));
        for (const tier of TIERS) {
            const entry = json.DH2.Subtlety[`Tier${tier.key}`];
            assert.ok(entry?.Name && entry?.Text, `${lang} level ${tier.key}`);
        }
    }
});

test('Subtlety change: a log entry, a repeated operation is found done', () => {
    const s0 = emptyState();
    const a = change(s0, { to: 62, reason: 'quiet job', opId: 'x1', now: 1 });
    assert.equal(a.state.value, 62);
    assert.equal(a.entry.delta, 12);
    const b = change(a.state, { to: 70, opId: 'x1', now: 2 });
    assert.equal(b.duplicate, true);
    assert.equal(b.state.value, 62);
    assert.equal(change(a.state, { to: 500, now: 3 }).state.value, 100);
});

test('Subtlety undo: relative to the current value, only once', () => {
    let s = change(emptyState(), { to: 60, now: 1, id: 'e1' }).state;
    s = change(s, { to: 55, now: 2, id: 'e2' }).state;
    const u = undo(s, 'e1', { now: 3 });
    assert.equal(u.state.value, 45);
    assert.equal(u.original.delta, 10);
    assert.equal(undo(u.state, 'e1', { now: 4 }).entry, null);
    assert.equal(undo(u.state, u.entry.id, { now: 5 }).entry, null);
});

test('Subtlety loss: Quarantine 2 less (at least 1); Delicate Interrogation 1d5 less, a negative result gains 1', () => {
    assert.equal(lossResult({ amount: 10 }).delta, -10);
    assert.equal(lossResult({ amount: 10, quarantine: true }).delta, -8);
    assert.equal(lossResult({ amount: 2, quarantine: true }).delta, -1);
    assert.equal(lossResult({ amount: 8, delicate: true, delicateRoll: 3 }).delta, -5);
    assert.equal(lossResult({ amount: 2, delicate: true, delicateRoll: 5 }).delta, 1);
    assert.equal(lossResult({ amount: 8, delicate: true, delicateRoll: 3, quarantine: true }).delta, -3);
});

test('Star system change: 2d10 towards 50, never past it', () => {
    assert.deepEqual(starSystemChange(80, 12), { to: 68, moved: -12 });
    assert.deepEqual(starSystemChange(45, 12), { to: 50, moved: 5 });
    assert.deepEqual(starSystemChange(20, 7), { to: 27, moved: 7 });
    assert.deepEqual(starSystemChange(50, 9), { to: 50, moved: 0 });
});

test('Cover-Up: needs the talent and enough Influence, nothing is spent at 100; 1d5 per point', () => {
    assert.equal(coverUpStatus({ talents: t('Cover-Up'), points: 2, influence: 30, subtlety: 50 }).ok, true);
    assert.equal(coverUpStatus({ talents: t(), points: 2, influence: 30, subtlety: 50 }).ok, false);
    assert.equal(coverUpStatus({ talents: t('Cover-Up'), points: 2, influence: 30, subtlety: 100 }).ok, false);
    assert.equal(coverUpStatus({ talents: t('Cover-Up'), points: 5, influence: 3, subtlety: 50 }).ok, false);
    assert.equal(coverUpStatus({ talents: t('Cover-Up'), points: 0, influence: 3, subtlety: 50 }).ok, false);
    assert.equal(coverUpFormula(3), '3d5');
});

test('Subtlety test: a percentile roll at or under the value', () => {
    assert.deepEqual(subtletyTest({ value: 50, roll: 50 }), { target: 50, passed: true });
    assert.equal(subtletyTest({ value: 50, roll: 51 }).passed, false);
    assert.equal(subtletyTest({ value: 50, roll: 40, modifier: 20 }).target, 70);
    assert.equal(subtletyTest({ value: 100, roll: 100 }).passed, false);
});
