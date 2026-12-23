import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../src/module/rules/screamer.mjs';
import * as R from '../src/module/rules/rope-gear.mjs';

test('screamer set-up: a failure sounds the alarm and arms nothing; a success arms with zone, triggers and the degrees', () => {
    const fail = S.setup({ state: null, success: false });
    assert.deepEqual([fail.ok, fail.alarm, fail.state.status], [true, true, 'idle']);
    const ok = S.setup({ state: null, success: true, dos: 3, zone: 'corridor B', triggers: ['movement', 'nope'], now: 5 });
    assert.deepEqual(ok.state, { status: 'armed', zone: 'corridor B', triggers: ['movement'], degrees: 3, at: 5 });
    assert.equal(S.setup({ state: null, success: true, dos: 1, triggers: [] }).ok, false, 'a trigger is needed');
    assert.match(S.setup({ state: ok.state, success: true, dos: 1, triggers: ['sound'] }).reason, /already armed/);
});

test('screamer: the set-up degrees come off the intruder degrees (3 -> -3), the target number is never touched', () => {
    const armed = S.setup({ state: null, success: true, dos: 3, triggers: ['movement'] }).state;
    assert.equal(S.netDegrees({ success: true, dos: 5 }, 3), 2);
    assert.equal(S.detect({ state: armed, trigger: 'movement', stealth: { success: true, dos: 5 } }).detected, false);
    assert.equal(S.detect({ state: armed, trigger: 'movement', stealth: { success: true, dos: 3 } }).detected, false, 'exactly 0 net is not detected');
    assert.equal(S.detect({ state: armed, trigger: 'movement', stealth: { success: true, dos: 2 } }).detected, true);
    assert.equal(S.detect({ state: armed, trigger: 'movement', stealth: { success: false, dof: 1 } }).detected, true);
    assert.equal(S.detect({ state: armed, trigger: 'sound', stealth: { success: false } }).ignored, true, 'a trigger that is not set is not noticed');
    assert.equal(S.detect({ state: S.blank(), trigger: 'movement', stealth: { success: false } }).armed, false);
    assert.equal(S.triggered(armed, 9).status, 'triggered');
    assert.equal(S.detect({ state: S.triggered(armed, 9), trigger: 'movement', stealth: { success: false } }).armed, false, 'spent after the alarm');
});

test('harness: rig once with anchor and load; a fall into the line is braked up to 50 m', () => {
    const r = R.rig(null, { anchor: 'pipe', load: 'Brother Cain', now: 1 });
    assert.equal(r.ok, true);
    assert.equal(R.rig(r.state, { anchor: 'x', load: 'y' }).ok, false);
    assert.equal(R.rig(null, { anchor: '', load: 'y' }).ok, false);
    assert.deepEqual(R.catchFall(r.state, 30), { ok: true, braked: true, unbrakedMetres: 0 });
    assert.deepEqual(R.catchFall(r.state, 80), { ok: true, braked: false, unbrakedMetres: 30 });
    assert.equal(R.catchFall(null, 10).ok, false);
    assert.equal(R.unrig(r.state).rig, null);
    assert.equal(R.isHarness('Grapnel Launcher'), true);
});

test('launcher: anchors only after a success, within 50 m, once; a miss anchors nothing and costs nothing else', () => {
    assert.equal(R.shoot(null, { success: false, height: 20 }).anchored, false);
    assert.equal(R.shoot(null, { success: false, height: 20 }).state.anchor, null);
    assert.equal(R.shoot(null, { success: true, height: 51 }).ok, false);
    assert.equal(R.shoot(null, { success: true, height: 0 }).ok, false);
    const a = R.shoot(null, { success: true, height: 12, now: 3 });
    assert.deepEqual(a.state.anchor, { height: 12, at: 3 });
    assert.match(R.shoot(a.state, { success: true, height: 5 }).reason, /already anchored/);
});

test('lift: up to two loads, 5 m per whole round, never above the target height; the anchor stays when the lift ends', () => {
    const a = R.shoot(null, { success: true, height: 12 }).state;
    assert.equal(R.startLift(null, { loads: ['A'] }).ok, false, 'not anchored');
    assert.equal(R.startLift(a, { loads: [] }).ok, false);
    assert.equal(R.startLift(a, { loads: ['A', 'B', 'C'] }).ok, false, 'three loads are too many');
    const l = R.startLift(a, { loads: ['A', 'B'], now: 100 }).state;
    assert.equal(R.startLift(l, { loads: ['C'] }).ok, false, 'already lifting');
    assert.deepEqual([100, 105, 106, 112, 118, 130, 999].map((t) => R.liftedAt(l, t)), [0, 0, 5, 10, 12, 12, 12]);
    assert.equal(R.liftedAt(l, 50), 0, 'a clock set back lifts nothing');
    const e = R.endLift(l);
    assert.deepEqual([e.lift, e.anchor.height], [null, 12]);
    assert.deepEqual([R.releaseAnchor(l).anchor, R.releaseAnchor(l).lift], [null, null]);
});
