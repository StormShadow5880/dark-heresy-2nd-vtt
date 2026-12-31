import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, checkChoice, corruptionBonus, drawNew, emptyTrack, freeCharacteristics, malignancyModifier, mutationHappens, nextThresholds, thresholdsBetween, trackOf } from '../src/module/rules/corruption-track.mjs';

const kinds = (from, to) => thresholdsBetween(from, to).map((t) => `${t.cp}${t.kind[0]}${t.modifier ?? ''}`);

test('Corruption Track: the states of Table 8-14', () => {
    assert.equal(trackOf(0).id, 'uncorrupted');
    assert.equal(trackOf(30).id, 'tainted');
    assert.equal(trackOf(31).id, 'soiled');
    assert.equal(trackOf(60).id, 'soiled');
    assert.equal(trackOf(61).id, 'debased');
    assert.equal(trackOf(91).id, 'profane');
    assert.equal(trackOf(100).id, 'damned');
    assert.equal(malignancyModifier(20), 0);
    assert.equal(malignancyModifier(40), -10);
    assert.equal(malignancyModifier(70), -20);
    assert.equal(corruptionBonus(47), 4);
});
test('Corruption Track: the acceptance cases of the thresholds', () => {
    assert.deepEqual(kinds(9, 10), ['10m0']);
    assert.deepEqual(kinds(19, 21), ['20m0']);
    assert.deepEqual(kinds(29, 30), ['30m0', '30m0']);          // malignancy, then mutation
    assert.deepEqual(thresholdsBetween(29, 30).map((t) => t.kind), ['malignancy', 'mutation']);
    assert.deepEqual(kinds(30, 31), []);
    assert.deepEqual(kinds(39, 40), ['40m-10']);
    assert.deepEqual(thresholdsBetween(18, 42).map((t) => `${t.cp}:${t.kind}:${t.modifier}`), ['20:malignancy:0', '30:malignancy:0', '30:mutation:0', '40:malignancy:-10']);
    assert.deepEqual(thresholdsBetween(59, 60).map((t) => `${t.kind}:${t.modifier}`), ['malignancy:-10', 'mutation:0']);
    assert.deepEqual(thresholdsBetween(89, 90).map((t) => `${t.kind}:${t.modifier}`), ['malignancy:-20', 'mutation:0']);
    assert.deepEqual(thresholdsBetween(99, 100).map((t) => t.kind), ['damned']);
    assert.deepEqual(thresholdsBetween(95, 140).map((t) => t.kind), ['damned']);
});
test('Corruption Track: nothing repeats after a fall and a rise, a state keeps its open tests once', () => {
    let { state, added } = advance(emptyTrack(18), 42);
    assert.equal(added.length, 4);
    assert.equal(state.queue.length, 4);
    ({ state, added } = advance(state, 30));
    assert.equal(added.length, 0);
    ({ state, added } = advance(state, 42));
    assert.equal(added.length, 0);
    ({ state, added } = advance(state, 50));
    assert.equal(added.length, 1);
    assert.equal(advance(null, 5).added.length, 0);
    const d = advance(emptyTrack(95), 100);
    assert.equal(d.state.damned, true);
    assert.equal(d.state.queue.length, 0);
});
test('Corruption Track: next thresholds', () => {
    assert.deepEqual(nextThresholds(47), { malignancy: 50, mutation: 60 });
    assert.deepEqual(nextThresholds(30), { malignancy: 40, mutation: 60 });
});
test('Mutation test: two different free characteristics, one failure is one mutation', () => {
    assert.equal(checkChoice(['strength', 'strength'], []).ok, false);
    assert.equal(checkChoice(['strength', 'toughness'], ['toughness']).ok, false);
    assert.equal(checkChoice(['strength', 'toughness'], []).ok, true);
    assert.equal(freeCharacteristics(['strength']).includes('strength'), false);
    assert.equal(mutationHappens(true, true), false);
    assert.equal(mutationHappens(true, false), true);
    assert.equal(mutationHappens(false, false), true);
});
test('Table roll: an entry the character has is rolled again; nothing new left gives nothing', () => {
    const entries = [{ name: 'A', min: 1, max: 50 }, { name: 'B', min: 51, max: 100 }];
    const seq = [10, 20, 80];
    const r = drawNew(entries, ['a'], () => seq.shift());
    assert.equal(r.entry.name, 'B');
    assert.deepEqual(r.rolls, [10, 20, 80]);
    assert.equal(drawNew(entries, ['A', 'B'], () => 1).entry, null);
});

import { entryPlan, effectOf, traitLevel } from '../src/module/rules/corruption-effects.mjs';
test('Corruption effects: dice are rolled once into a number, traits follow the Corruption Bonus', () => {
    const p = entryPlan('Palsy', { dice: () => 7 });
    assert.deepEqual(p.stat, { agility: -7 });
    assert.deepEqual(entryPlan('Swollen Brute').stat, { strength: 10, toughness: 10 });
    assert.equal(traitLevel({ cb: 2 }, 47), 8);
    assert.equal(traitLevel({ cbHalf: true }, 47), 2);
    assert.equal(traitLevel({ base: 2 }, 47), 2);
    const w = entryPlan('Wings', { corruption: 35 });
    assert.deepEqual(w.traits.map((t) => [t.name, t.level]), [['Flyer', 6]]);
    assert.equal(effectOf('Witch-mark'), null);
    assert.equal(entryPlan('Witch-mark').auto, false);
});
