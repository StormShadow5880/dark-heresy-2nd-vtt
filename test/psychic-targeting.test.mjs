import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetingOf, planTargets, rangeCheck, phenomenaTriggered, originSnapshot, targetingNotes } from '../src/module/rules/psychic-targeting.mjs';

const power = (system) => ({ system });
const T = (system) => targetingOf(power(system));
const target = { id: 'Actor.B', name: 'B' };

test('kinds: only from data or evidence, never a general "1 target"', () => {
    assert.equal(T({ targeting: { kind: 'self' } }).kind, 'self');
    assert.deepEqual([T({ attackType: 'Psychic Bolt', subtype: 'Attack, Concentration' }).kind, T({ attackType: 'Psychic Bolt', subtype: 'Attack, Concentration' }).source], ['single', 'derived']);
    assert.equal(T({ attackType: 'Psychic Barrage', subtype: 'Attack' }).kind, 'barrage');
    assert.equal(T({ attackType: 'Psychic Storm', subtype: 'Attack' }).kind, 'storm');
    assert.equal(T({ attackType: 'Psychic Blast', subtype: 'Attack' }).kind, 'blast');
    assert.equal(T({ attackType: 'Psychic Bolt', subtype: 'Concentration' }).kind, 'unspecified', 'the filler type of a non-attack power says nothing');
    assert.equal(T({ attackType: 'Psychic Bolt', subtype: 'Concentration', target: { isOpposed: true } }).kind, 'single', 'an opposed test needs exactly one opponent');
    assert.equal(T({}).known, false);
});
test('missing structured data stays visibly open', () => {
    const blast = T({ attackType: 'Psychic Blast', subtype: 'Attack' });
    assert.deepEqual(blast.open, ['radius']);
    assert.equal(blast.radius, null, 'no invented radius');
    assert.equal(T({ attackType: 'Psychic Blast', subtype: 'Attack', special: { blast: '@pr/2' } }).radius, '@pr/2');
    assert.equal(T({ targeting: { kind: 'blast', radius: 3 } }).radius, 3);
    assert.deepEqual(T({ targeting: { kind: 'blast', radius: 3, shape: 'cone' } }).open, ['shape']);
});
test('Self: the psyker is the target, nothing else needed', () => {
    const plan = planTargets({ targeting: T({ targeting: { kind: 'self' } }) });
    assert.equal(plan.blocking, false);
    assert.equal(plan.origin.type, 'self');
});
test('single target: token needed, range is a hard limit, line of sight is not claimed when unknown', () => {
    const t = T({ attackType: 'Psychic Bolt', subtype: 'Attack' });
    const none = planTargets({ targeting: t, maxRange: 20 });
    assert.equal(none.blocking, true);
    const far = planTargets({ targeting: t, target, distance: 30, maxRange: 20, los: 'clear' });
    assert.equal(far.blocking, true);
    assert.equal(far.checks.find((c) => c.id === 'range').status, 'fail');
    const ok = planTargets({ targeting: t, target, distance: 10, maxRange: 20, los: 'clear' });
    assert.equal(ok.blocking, false);
    const unknown = planTargets({ targeting: t, target, distance: 10, maxRange: 20, los: 'unknown' });
    assert.equal(unknown.blocking, false);
    assert.equal(unknown.checks.find((c) => c.id === 'los').status, 'unknown');
    assert.equal(planTargets({ targeting: t, target, distance: 10, maxRange: 20, los: 'blocked' }).blocking, true);
    assert.equal(planTargets({ targeting: t, target, distance: NaN, maxRange: 20, los: 'clear' }).checks.find((c) => c.id === 'range').status, 'unknown');
});
test('barrage and storm: starting target before the roll', () => {
    for (const attackType of ['Psychic Barrage', 'Psychic Storm']) {
        const t = T({ attackType, subtype: 'Attack' });
        assert.equal(planTargets({ targeting: t }).blocking, true);
        assert.equal(planTargets({ targeting: t, target, distance: 5, maxRange: 20, los: 'clear' }).blocking, false);
    }
});
test('blast: a chosen point is the centre (a targeted token alone is not); range and line of sight go to the point', () => {
    const t = T({ attackType: 'Psychic Blast', subtype: 'Attack', special: { blast: 3 } });
    assert.equal(planTargets({ targeting: t }).blocking, true);
    assert.equal(planTargets({ targeting: t, target, distance: 5, maxRange: 20, los: 'clear' }).blocking, true, 'the token is only a preset');
    const plan = planTargets({ targeting: t, point: { x: 100, y: 200 }, distance: 12, maxRange: 20, los: 'clear' });
    assert.equal(plan.blocking, false);
    assert.deepEqual(plan.origin, { type: 'point', point: { x: 100, y: 200 } });
    assert.equal(planTargets({ targeting: t, point: { x: 1, y: 1 }, distance: 40, maxRange: 20, los: 'clear' }).blocking, true);
});
test('an opposed power without structured data still needs its target; others are a marked manual check', () => {
    const opposed = T({ attackType: 'Psychic Bolt', subtype: 'Concentration', target: { isOpposed: true } });
    assert.equal(planTargets({ targeting: opposed, opposed: true }).blocking, true);
    const plain = planTargets({ targeting: T({ subtype: 'Concentration' }) });
    assert.equal(plain.blocking, false);
    assert.equal(plain.checks[0].status, 'manual');
    assert.ok(targetingNotes(plain)[0].startsWith('Manual rules check'));
});
test('manual GM resolution: only for a GM, never reports an unverified check as passed', () => {
    const t = T({ attackType: 'Psychic Bolt', subtype: 'Attack' });
    const player = planTargets({ targeting: t, manual: true, isGM: false });
    assert.equal(player.blocking, true, 'a player cannot skip the checks');
    const gm = planTargets({ targeting: t, manual: true, isGM: true });
    assert.equal(gm.blocking, false);
    assert.equal(gm.manual, true);
    assert.equal(gm.origin.type, 'manual');
    assert.ok(gm.checks.every((c) => c.status !== 'ok'));
    const far = planTargets({ targeting: t, target, distance: 50, maxRange: 20, los: 'blocked', manual: true, isGM: true });
    assert.equal(far.blocking, false);
    assert.ok(far.checks.filter((c) => c.id !== 'target').every((c) => c.status !== 'ok'));
});
test('range rule', () => {
    assert.equal(rangeCheck({ distance: 20, maxRange: 20 }).status, 'ok');
    assert.equal(rangeCheck({ distance: 21, maxRange: 20 }).status, 'fail');
    assert.equal(rangeCheck({ distance: 5, maxRange: 0 }).status, 'unknown');
});
test('Psychic Phenomena do not depend on the success of the test', () => {
    assert.equal(phenomenaTriggered({ available: 3, pr: 5, rollTotal: 87 }), true, 'pushed, failed or not');
    assert.equal(phenomenaTriggered({ available: 5, pr: 5, rollTotal: 44 }), true, 'a double');
    assert.equal(phenomenaTriggered({ available: 5, pr: 5, rollTotal: 45 }), false);
    assert.equal(phenomenaTriggered({ available: 3, pr: 5, rollTotal: 55 }), false, 'handled by the double rule');
});
test('snapshot keeps the origin, the PR, the roll and what was not verified', () => {
    const plan = planTargets({ targeting: T({ attackType: 'Psychic Bolt', subtype: 'Attack' }), target, distance: 5, maxRange: 20, los: 'unknown' });
    const s = originSnapshot({ plan, pr: 4, roll: 33, success: true });
    assert.deepEqual([s.kind, s.pr, s.roll, s.origin.id], ['single', 4, 33, 'Actor.B']);
    assert.ok(s.checks.some((c) => c.id === 'los' && c.status === 'unknown'));
});

import { furtherTargetCheck } from '../src/module/rules/psychic-targeting.mjs';
test('further targets of a barrage: distance, range and line of sight; not clear = the GM decides', () => {
    const base = { name: 'C', distanceFromAttacker: 10, distanceFromFirst: 1, maxRange: 20, spreadRange: 2 };
    assert.deepEqual([furtherTargetCheck({ ...base, los: 'clear' }).ok, furtherTargetCheck({ ...base, los: 'clear' }).needsGm], [true, false]);
    const unknown = furtherTargetCheck({ ...base, los: 'unknown' });
    assert.deepEqual([unknown.ok, unknown.needsGm, unknown.hard.length], [false, true, 0]);
    assert.equal(furtherTargetCheck({ ...base, los: 'blocked' }).needsGm, true);
    const far = furtherTargetCheck({ ...base, distanceFromFirst: 3, los: 'clear' });
    assert.deepEqual([far.ok, far.needsGm, far.hard.length], [false, false, 1], 'too far from the first target: no GM override');
    assert.equal(furtherTargetCheck({ ...base, distanceFromAttacker: 25, los: 'clear' }).hard.length, 1, 'out of range');
    assert.equal(furtherTargetCheck({ ...base, distanceFromAttacker: NaN, los: 'clear' }).hard.length, 1);
    assert.equal(furtherTargetCheck({ ...base, distanceFromFirst: 0, los: 'clear' }).ok, true, 'the first target again');
});

import { withExitPoint, radiusChoice } from '../src/module/rules/psychic-targeting.mjs';

test('a blast with a chosen maximum radius is not missing data; the choice is limited by the maximum', () => {
    const t = T({ targeting: { kind: 'blast', radiusMax: '@pr' } });
    assert.deepEqual(t.open, []);
    assert.equal(t.radiusMax, '@pr');
    assert.equal(T({ targeting: { kind: 'blast' } }).open[0], 'radius');
    assert.equal(radiusChoice({ chosen: 3, max: 4 }).ok, true);
    assert.equal(radiusChoice({ chosen: 5, max: 4 }).ok, false);
    assert.equal(radiusChoice({ chosen: 0, max: 4 }).ok, false);
    assert.equal(radiusChoice({ chosen: 5, max: null }).ok, true);
});

test('the exit point of a gate: own checks, prefixed, blocks when it fails', () => {
    const targeting = T({ targeting: { kind: 'blast', radius: '@pr', exit: true, entryRange: '5*@pr' } });
    assert.equal(targeting.exit, true);
    assert.equal(targeting.entryRange, '5*@pr');
    const first = planTargets({ targeting, point: { x: 1, y: 1 }, distance: 5, maxRange: 10, los: 'clear' });
    const good = planTargets({ targeting, point: { x: 9, y: 9 }, distance: 50, maxRange: 100, los: 'clear' });
    const bad = planTargets({ targeting, point: { x: 9, y: 9 }, distance: 500, maxRange: 100, los: 'clear' });
    assert.equal(withExitPoint(first, good, { x: 9, y: 9 }).blocking, false);
    const merged = withExitPoint(first, bad, { x: 9, y: 9 });
    assert.equal(merged.blocking, true);
    assert.ok(merged.checks.some((c) => c.id === 'exit-range' && c.status === 'fail' && c.text.startsWith('Exit:')));
    assert.deepEqual(merged.origin.exit, { x: 9, y: 9 });
});
