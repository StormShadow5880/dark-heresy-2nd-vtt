import test from 'node:test';
import assert from 'node:assert/strict';
import { flagellantActive, flagellantFatigue, flagellantOffer, flagellantRecord, flagellantStart, frenzyCost } from '../src/module/rules/flagellant.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));

test('Flagellant: 1d5-2 Fatigue, at least 1', () => {
    assert.deepEqual([1, 2, 3, 4, 5].map(flagellantFatigue), [1, 1, 1, 2, 3]);
});

test('Flagellant: start needs the talent, Willpower 30, no second activation', () => {
    assert.equal(flagellantStart({ talents: t('Flagellant'), willpower: 30 }).ok, true);
    assert.equal(flagellantStart({ talents: t(), willpower: 40 }).ok, false);
    assert.equal(flagellantStart({ talents: t('Flagellant'), willpower: 29 }).ok, false);
    assert.equal(flagellantStart({ talents: t('Flagellant'), willpower: 40, active: true }).ok, false);
});

test('Flagellant: runs one hour, in a combat only while that combat runs', () => {
    const free = flagellantRecord({ now: 100 });
    assert.equal(flagellantActive({ record: free, now: 3699 }), true);
    assert.equal(flagellantActive({ record: free, now: 3700 }), false);
    const inFight = flagellantRecord({ now: 0, combatId: 'c1' });
    assert.equal(flagellantActive({ record: inFight, now: 10, combatId: 'c1', started: true }), true);
    assert.equal(flagellantActive({ record: inFight, now: 10, combatId: null, started: false }), false);
    assert.equal(flagellantActive({ record: null }), false);
});

test('Flagellant: +10 only on a plain Willpower test, never on a skill or another characteristic', () => {
    assert.equal(flagellantOffer({ active: true, charKey: 'willpower' })[0].modifier, 10);
    assert.deepEqual(flagellantOffer({ active: true, charKey: 'willpower', skillKey: 'command' }), []);
    assert.deepEqual(flagellantOffer({ active: true, charKey: 'strength' }), []);
    assert.deepEqual(flagellantOffer({ active: false, charKey: 'willpower' }), []);
});

test('Flagellant: Frenzy preparation is free meanwhile', () => {
    assert.equal(frenzyCost({ flagellant: true }), 0);
    assert.equal(frenzyCost({ flagellant: false }), 2);
});
