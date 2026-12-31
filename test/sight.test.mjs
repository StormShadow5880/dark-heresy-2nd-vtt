import test from 'node:test';
import assert from 'node:assert/strict';
import { sightModifier } from '../src/module/rules/sight.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));
const base = { melee: true, ranged: false, talents: [], traits: new Set() };

test('without talents the chosen visibility is the penalty', () => {
    assert.equal(sightModifier({ ...base, choice: 'none' }).value, 0);
    assert.equal(sightModifier({ ...base, choice: 'dim' }).value, -10);
    assert.equal(sightModifier({ ...base, choice: 'smoke' }).value, -20);
});

test('Blind Fighting lifts the sight penalty in melee only', () => {
    const talents = t('Blind Fighting');
    assert.equal(sightModifier({ ...base, talents, choice: 'smoke' }).value, 0);
    assert.equal(sightModifier({ ...base, melee: false, ranged: true, talents, choice: 'smoke' }).value, -20);
});

test('Dark-sight lifts darkness, not smoke', () => {
    const talents = t('Dark-sight');
    assert.equal(sightModifier({ ...base, melee: false, ranged: true, talents, choice: 'dark' }).value, 0);
    assert.equal(sightModifier({ ...base, melee: false, ranged: true, talents, choice: 'smoke' }).value, -20);
});

test('Blind: melee -30 (-15 with Blind Fighting), ranged fails, the chosen visibility is ignored', () => {
    const traits = new Set(['blind']);
    assert.equal(sightModifier({ ...base, traits, choice: 'smoke' }).value, -30);
    assert.equal(sightModifier({ ...base, traits, talents: t('Blind Fighting') }).value, -15);
    const shot = sightModifier({ ...base, melee: false, ranged: true, traits });
    assert.deepEqual([shot.value, shot.blocked], [0, true]);
});
