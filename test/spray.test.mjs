import test from 'node:test';
import assert from 'node:assert/strict';
import { SPRAY_ANGLE, coneDirection, inCone, sprayAvoid, sprayAvoidOutcome } from '../src/module/rules/spray.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));
const cone = { origin: { x: 0, y: 0 }, aim: { x: 100, y: 0 }, length: 200 };

test('Spray cone: straight ahead is in, behind and beyond the length are out, the edge angle counts', () => {
    assert.equal(inCone({ ...cone, point: { x: 150, y: 0 } }), true);
    assert.equal(inCone({ ...cone, point: { x: -50, y: 0 } }), false);
    assert.equal(inCone({ ...cone, point: { x: 250, y: 0 } }), false);
    const half = (SPRAY_ANGLE / 2) * (Math.PI / 180);
    assert.equal(inCone({ ...cone, point: { x: 100 * Math.cos(half * 0.99), y: 100 * Math.sin(half * 0.99) } }), true);
    assert.equal(inCone({ ...cone, point: { x: 100 * Math.cos(half * 1.2), y: 100 * Math.sin(half * 1.2) } }), false);
    assert.equal(inCone({ ...cone, point: { x: 0, y: 0 } }), true);
});

test('Spray cone: direction in degrees, east 0, south 90', () => {
    assert.equal(coneDirection({ x: 0, y: 0 }, { x: 10, y: 0 }), 0);
    assert.equal(coneDirection({ x: 0, y: 0 }, { x: 0, y: 10 }), 90);
});

test('Avoid Spray: Agility; with Leaping Dodge the Dodge skill when it is better', () => {
    assert.deepEqual(sprayAvoid({ talents: t(), agility: 40, dodge: 60 }), { skill: 'agility', target: 40, label: 'Avoid Spray (Ag)' });
    assert.equal(sprayAvoid({ talents: t('Leaping Dodge'), agility: 40, dodge: 60 }).skill, 'dodge');
    assert.equal(sprayAvoid({ talents: t('Leaping Dodge'), agility: 40, dodge: 60 }).target, 60);
    assert.equal(sprayAvoid({ talents: t('Leaping Dodge'), agility: 50, dodge: 30 }).skill, 'agility');
    assert.equal(sprayAvoid({ talents: t(), agility: 0, dodge: 60 }), null);
});

test('Avoid Spray: a success avoids every hit', () => {
    assert.deepEqual(sprayAvoidOutcome(3), { prevented: 3, remaining: [], missed: true });
});
