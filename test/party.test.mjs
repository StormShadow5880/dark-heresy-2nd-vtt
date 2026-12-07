import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampModifier, parseTest, partyRow, signedDegrees, summarise, targetNumber } from '../src/module/rules/party.mjs';
import { groupRollFlow } from '../src/module/actions/group-roll-flow.mjs';

test('row: whole numbers, percentage, fatigue over the limit, missing data is 0', () => {
    const r = partyRow({ id: 'a', name: 'A', wounds: { value: 5, max: 20 }, fatigue: { value: 4, max: 3 }, fate: { value: 2, max: 3 }, corruption: '7', insanity: null, solar: 12.9 });
    assert.deepEqual([r.wounds.pct, r.fatigue.over, r.corruption, r.insanity, r.solar, r.xp], [25, true, 7, 0, 12, 0]);
    assert.equal(partyRow({ id: 'b', name: 'B' }).wounds.pct, 0);
    assert.equal(partyRow({ id: 'c', name: 'C', fatigue: { value: 1, max: 0 } }).fatigue.over, false);
});

test('modifier is limited to ±60 and whole; the target is never below 0', () => {
    assert.deepEqual([clampModifier(75), clampModifier(-75), clampModifier('abc'), clampModifier(12.7)], [60, -60, 0, 12]);
    assert.equal(targetNumber(40, -60), 0);
    assert.equal(targetNumber(40, 20), 60);
    assert.equal(targetNumber('x', 0), null);
});

test('test keys', () => {
    assert.deepEqual(parseTest('char:agility'), { kind: 'char', key: 'agility' });
    assert.deepEqual(parseTest('skill:dodge'), { kind: 'skill', key: 'dodge' });
    for (const bad of ['', 'agility', 'item:x', 'char:', null]) assert.equal(parseTest(bad), null, String(bad));
});

test('summary counts successes and names best and worst (ties: all)', () => {
    const rs = [
        { name: 'A', success: true, dos: 3, dof: 0 },
        { name: 'B', success: true, dos: 3, dof: 0 },
        { name: 'C', success: false, dos: 0, dof: 2 },
        { name: 'D', success: false, dos: 0, dof: 4 },
    ];
    const s = summarise(rs);
    assert.deepEqual([s.total, s.succeeded, s.failed, s.allSucceeded, s.noneSucceeded], [4, 2, 2, false, false]);
    assert.deepEqual([s.best, s.worst], [['A', 'B'], ['D']]);
    assert.equal(signedDegrees(rs[3]), -4);
    assert.equal(summarise(rs.slice(0, 2)).allSucceeded, true);
    assert.equal(summarise(rs.slice(2)).noneSucceeded, true);
    assert.deepEqual(summarise([]).best, []);
});

function env({ gm = true, bases = {}, rolls = {} } = {}) {
    const out = { posted: [], notes: [], rolled: [] };
    return {
        out,
        isGM: () => gm,
        targetOf: (a, t) => (a.id in bases ? { base: bases[a.id], label: t.key } : null),
        roll: async (a, target) => { out.rolled.push([a.id, target]); return { roll: { total: rolls[a.id] ?? 50 }, ...(((rolls[a.id] ?? 50) <= target) ? { success: true, dos: 1, dof: 0 } : { success: false, dos: 0, dof: 1 }) }; },
        post: async (c) => out.posted.push(c),
        notify: (k) => out.notes.push(k),
    };
}
const A = { id: 'a', name: 'A' }, B = { id: 'b', name: 'B' }, C = { id: 'c', name: 'C' };

test('group test: each rolls once against own value + the same modifier, one card', async () => {
    const e = env({ bases: { a: 40, b: 30 }, rolls: { a: 35, b: 60 } });
    const r = await groupRollFlow(e, { actors: [A, B], test: 'char:agility', modifier: 10 });
    assert.deepEqual(e.out.rolled, [['a', 50], ['b', 40]]);
    assert.equal(e.out.posted.length, 1);
    assert.deepEqual([r.summary.succeeded, r.summary.failed], [1, 1]);
});

test('group test: a character that cannot take the test is listed as skipped, not rolled', async () => {
    const e = env({ bases: { a: 40 } });
    const r = await groupRollFlow(e, { actors: [A, C], test: 'skill:dodge' });
    assert.deepEqual(r.skipped, ['C']);
    assert.deepEqual(e.out.rolled.map((x) => x[0]), ['a']);
});

test('group test: players, no test, nobody, nobody able → nothing rolled or posted', async () => {
    for (const [opts, args] of [
        [{ gm: false, bases: { a: 40 } }, { actors: [A], test: 'char:x' }],
        [{ bases: { a: 40 } }, { actors: [A], test: 'bad' }],
        [{ bases: { a: 40 } }, { actors: [], test: 'char:x' }],
        [{ bases: {} }, { actors: [A], test: 'char:x' }],
    ]) {
        const e = env(opts);
        assert.equal((await groupRollFlow(e, args)).ok, false);
        assert.deepEqual([e.out.rolled.length, e.out.posted.length], [0, 0]);
    }
});

test('group test: an out-of-range modifier is limited', async () => {
    const e = env({ bases: { a: 40 } });
    await groupRollFlow(e, { actors: [A], test: 'char:x', modifier: 500 });
    assert.deepEqual(e.out.rolled[0], ['a', 100]);
});

import { targetOf } from '../src/module/rules/party.mjs';
import { ROLL_MODES, mayView, visibilityOf } from '../src/module/rules/roll-visibility.mjs';

const lore = (specs) => ({ isSpecialist: true, label: 'Common Lore', specialities: specs });
const person = (specs) => ({ system: { characteristics: { agility: { total: 40, label: 'Agility' } }, skills: { commonLore: lore(specs), dodge: { label: 'Dodge', current: 35 } } } });

test('speciality test: exactly this speciality, taken; a similar one or an untaken one is not used', () => {
    const test = parseTest('spec:commonLore.imperium');
    assert.deepEqual(test, { kind: 'spec', key: 'commonLore.imperium', skill: 'commonLore', spec: 'imperium' });
    const a = person({ imperium: { label: 'Imperium', taken: true, current: 45 }, imperialGuard: { label: 'Imperial Guard', taken: true, current: 60 } });
    assert.deepEqual(targetOf(a, test), { base: 45, label: 'Common Lore: Imperium' });
    // the other speciality is NOT a stand-in
    const b = person({ imperialGuard: { label: 'Imperial Guard', taken: true, current: 60 } });
    assert.equal(targetOf(b, test), null);
    // known but not taken: the system has no untrained rule for it, so it is not available
    const c = person({ imperium: { label: 'Imperium', taken: false, current: 20 } });
    assert.equal(targetOf(c, test), null);
    for (const bad of ['spec:commonLore', 'spec:.x', 'spec:a.b.c']) assert.equal(parseTest(bad), null, bad);
    assert.equal(targetOf(a, parseTest('skill:commonLore')), null, 'a specialist skill is not rolled without a speciality');
    assert.deepEqual(targetOf(a, parseTest('skill:dodge')), { base: 35, label: 'Dodge' });
});

test('the group flow skips a character without the speciality and lists it', async () => {
    const actors = [{ id: 'a', name: 'A', ...person({ imperium: { label: 'Imperium', taken: true, current: 45 } }) }, { id: 'b', name: 'B', ...person({}) }];
    const posted = [];
    const r = await groupRollFlow({
        isGM: () => true, targetOf, roll: async (a, t) => ({ roll: { total: 10 }, success: true, dos: 3, dof: 0 }), post: async (c) => posted.push(c), notify: () => {},
    }, { actors, test: 'spec:commonLore.imperium', modifier: 0 });
    assert.deepEqual([r.rows.map((x) => x.name), r.skipped], [['A'], ['B']]);
    assert.equal(posted.length, 1);
});

test('visibility: public, GM roll, blind roll, self roll; the same data for rolls, summary and later changes', () => {
    const ctx = { authorId: 'gm1', gmIds: ['gm1', 'gm2'] };
    assert.deepEqual(ROLL_MODES, ['publicroll', 'gmroll', 'blindroll', 'selfroll']);
    assert.deepEqual(visibilityOf('publicroll', ctx), { whisper: null, blind: false });
    assert.deepEqual(visibilityOf('gmroll', ctx), { whisper: ['gm1', 'gm2'], blind: false });
    assert.deepEqual(visibilityOf('blindroll', ctx), { whisper: ['gm1', 'gm2'], blind: true });
    assert.deepEqual(visibilityOf('selfroll', ctx), { whisper: ['gm1'], blind: false });
    // players see nothing of a hidden test; every GM client sees the whole overview in gm and blind mode
    for (const mode of ['gmroll', 'blindroll', 'selfroll']) assert.equal(mayView(visibilityOf(mode, ctx), { userId: 'player', authorId: 'gm1' }), false, mode);
    assert.equal(mayView(visibilityOf('publicroll', ctx), { userId: 'player', authorId: 'gm1' }), true);
    assert.equal(mayView(visibilityOf('blindroll', ctx), { userId: 'gm2', authorId: 'gm1' }), true);
    assert.equal(mayView(visibilityOf('selfroll', ctx), { userId: 'gm2', authorId: 'gm1' }), false);
    assert.deepEqual(visibilityOf('nonsense', ctx), { whisper: ['gm1', 'gm2'], blind: false }, 'an unknown mode fails closed');
});
