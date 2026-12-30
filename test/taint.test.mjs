import test from 'node:test';
import assert from 'node:assert/strict';
import { book, emptyLog, logLine, reducersFor, resistBonus, resolveGain, takeBack } from '../src/module/rules/taint.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));

test('Taint: resistance outcome none / half (rounded up) / value', () => {
    assert.deepEqual(resolveGain({ corruption: 4, insanity: 2, success: true, onSuccess: 'none' }), { corruption: 0, insanity: 0, notes: ['resisted: nothing'] });
    const half = resolveGain({ corruption: 5, insanity: 3, success: true, onSuccess: 'half' });
    assert.equal(half.corruption, 3);
    assert.equal(half.insanity, 2);
    const val = resolveGain({ corruption: 5, insanity: 0, success: true, onSuccess: 'value', successValue: 1 });
    assert.equal(val.corruption, 1);
    assert.equal(val.insanity, 0);
    assert.equal(resolveGain({ corruption: 5, success: false, onSuccess: 'none' }).corruption, 5);
});

test('Taint: Aegis of Contempt -1 Corruption, Indomitable Conviction -1 Insanity, never below 0', () => {
    assert.equal(resolveGain({ corruption: 3, aegis: true }).corruption, 2);
    assert.equal(resolveGain({ corruption: 0, aegis: true }).corruption, 0);
    assert.equal(resolveGain({ insanity: 3, conviction: true }).insanity, 2);
    assert.equal(resolveGain({ insanity: 0, conviction: true }).insanity, 0);
});

test('Taint: Harden Soul turns half of the Corruption (rounded up) into Insanity, after Aegis, before Conviction', () => {
    assert.deepEqual(resolveGain({ corruption: 5, hardenSoul: true }), { corruption: 2, insanity: 3, notes: ['Harden Soul: 3 Corruption became Insanity'] });
    const all = resolveGain({ corruption: 5, hardenSoul: true, aegis: true, conviction: true });
    assert.equal(all.corruption, 2);
    assert.equal(all.insanity, 1);
    assert.equal(resolveGain({ corruption: 1, hardenSoul: true }).insanity, 1);
    assert.equal(resolveGain({ corruption: 1, hardenSoul: true }).corruption, 0);
});

test('Taint: Flagellant +10 only against Corruption; reducers from own talents and from allies in reach', () => {
    assert.equal(resistBonus({ flagellant: true, corruption: 2 }), 10);
    assert.equal(resistBonus({ flagellant: true, corruption: 0 }), 0);
    assert.equal(resistBonus({ flagellant: false, corruption: 2 }), 0);
    assert.deepEqual(reducersFor({ own: t(), near: [t('Aegis of Contempt')] }), { aegis: true, conviction: false });
    assert.deepEqual(reducersFor({ own: t('Indomitable Conviction'), near: [] }), { aegis: false, conviction: true });
});

test('Taint log: a booking is an entry, a repeated operation is found done, a take-back is relative and happens once', () => {
    const a = book(emptyLog(), { corruption: 3, insanity: 1, current: { corruption: 10, insanity: 4 }, cause: 'Ritual', opId: 'o1', now: 1, id: 'e1' });
    assert.deepEqual(a.after, { corruption: 13, insanity: 5 });
    assert.equal(book(a.log, { corruption: 1, current: { corruption: 13, insanity: 5 }, opId: 'o1' }).duplicate, true);
    const back = takeBack(a.log, 'e1', { corruption: 15, insanity: 5 });
    assert.deepEqual(back.after, { corruption: 12, insanity: 4 });
    assert.equal(takeBack(back.log, 'e1', back.after).entry, null);
    assert.equal(logLine(a.entry), '+3 Corruption, +1 Insanity');
    const c = book(emptyLog(), { corruption: -20, current: { corruption: 5, insanity: 0 } });
    assert.equal(c.entry.corruption, -5);
});
