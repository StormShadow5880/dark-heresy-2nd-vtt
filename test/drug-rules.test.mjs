import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../src/module/rules/drug-rules.mjs';
import { DRUGS } from '../src/module/rules/drug-data.mjs';

const T = 1_000_000;
const withDoses = (id, times) => ({ log: times.map((t) => ({ id, t })), locks: [], addictions: [] });

test('Core and MRG names of one drug share one drugId', () => {
    assert.equal(R.drugIdOf({ name: 'De-Tox' }), 'detox');
    assert.equal(R.drugIdOf({ name: 'De-tox (MRG)' }), 'detox');
    assert.equal(R.drugIdOf({ name: 'Stimm (MRG)' }), 'stimm');
    assert.equal(R.drugIdOf({ name: 'Stimm' }), 'stimm');
    assert.equal(R.drugIdOf({ name: 'Something else' }), null);
    assert.equal(R.drugIdOf({ name: 'x', flagId: 'slaught' }), 'slaught');
    assert.equal(R.drugIdOf({ name: 'x', flagId: 'nonsense' }), null);
});

test('excess: the table of the rulebook (normal drugs)', () => {
    const mods = [1, 2, 3, 4, 5].map((n) => R.excessCheck({ id: 'slaught', state: withDoses('slaught', Array(n - 1).fill(T - 100)), now: T }));
    assert.equal(mods[0].kind, 'auto');
    assert.deepEqual(mods.slice(1).map((m) => m.modifier), [0, -10, -20, -30]);
});

test('excess: Recaf has a step of 20', () => {
    const mods = [2, 3, 4, 5].map((n) => R.excessCheck({ id: 'recaf', state: withDoses('recaf', Array(n - 1).fill(T - 100)), now: T }));
    assert.deepEqual(mods.map((m) => m.raw), [-10, -30, -50, -70]);
    assert.deepEqual(mods.map((m) => m.modifier), [-10, -30, -50, -60]); // capped at -60
});

test('excess: only the last 24 hours count; another drug does not count', () => {
    const state = { log: [{ id: 'slaught', t: T - R.DAY - 1 }, { id: 'stimm', t: T - 10 }], locks: [], addictions: [] };
    assert.equal(R.excessCheck({ id: 'slaught', state, now: T }).kind, 'auto');
    assert.equal(R.dosesWithin(state, 'slaught', T, R.DAY), 0);
});

test('excess: flavour drugs have no test; a lock makes the drug useless for 24 hours', () => {
    assert.equal(R.excessCheck({ id: 'amasec', state: withDoses('amasec', [T - 1, T - 2, T - 3]), now: T }).kind, 'auto');
    const locked = R.addLock(R.emptyState(), 'stimm', T + R.DAY);
    assert.deepEqual(R.excessCheck({ id: 'stimm', state: locked, now: T }), { kind: 'locked', until: T + R.DAY });
    assert.equal(R.excessCheck({ id: 'stimm', state: locked, now: T + R.DAY + 1 }).kind, 'auto');
});

test('addiction: Willpower +20, -5 per dose of the last seven days', () => {
    const at = (doses) => R.addictionCheck({ id: 'stimm', state: withDoses('stimm', Array(doses).fill(T - 10)), now: T }).modifier;
    assert.deepEqual([1, 2, 3, 4, 5, 8, 12].map(at), [15, 10, 5, 0, -5, -20, -40]);
    // eight days ago does not count
    assert.equal(R.addictionCheck({ id: 'stimm', state: withDoses('stimm', [T - R.WEEK - 1, T - 5]), now: T }).doses, 1);
});

test('prune: doses older than seven days and finished locks go, addictions stay', () => {
    const state = { log: [{ id: 'a', t: T - R.WEEK - 5 }, { id: 'a', t: T - 5 }], locks: [{ id: 'a', until: T - 1 }, { id: 'b', until: T + 5 }], addictions: [{ id: 'stimm' }] };
    const p = R.prune(state, T);
    assert.equal(p.log.length, 1);
    assert.deepEqual(p.locks, [{ id: 'b', until: T + 5 }]);
    assert.equal(p.addictions.length, 1);
    assert.deepEqual(R.prune(null, T), R.emptyState());
});

test('withdrawal: one try a day, one Fatigue after twelve hours without a dose', () => {
    let s = R.addAddiction(R.emptyState(), 'stimm', T);
    let a = R.addictionOf(s, 'stimm');
    assert.equal(R.withdrawal(a, T).canAttempt, true);
    assert.equal(R.withdrawal(a, T + 12 * R.HOUR - 1).fatigueDue, false);
    assert.equal(R.withdrawal(a, T + 12 * R.HOUR).fatigueDue, true);
    s = R.patchAddiction(s, 'stimm', { fatigueFor: T, lastAttempt: T + 13 * R.HOUR });
    a = R.addictionOf(s, 'stimm');
    assert.equal(R.withdrawal(a, T + 20 * R.HOUR).fatigueDue, false); // once per last dose
    assert.deepEqual(R.withdrawal(a, T + 14 * R.HOUR), { canAttempt: false, nextAt: T + 13 * R.HOUR + R.DAY, fatigueDue: false });
    assert.equal(R.withdrawal(a, T + 13 * R.HOUR + R.DAY).canAttempt, true);
    assert.equal(R.dropAddiction(s, 'stimm').addictions.length, 0);
    assert.equal(R.withdrawal(null, T).canAttempt, false);
});

test('durations: rounds of a running combat, clock as a fallback, rebase when the combat ends', () => {
    const end = R.makeEnd({ amount: 5, unit: 'rounds', now: T, round: 3, combatId: 'c1' });
    assert.deepEqual(end, { kind: 'rounds', combatId: 'c1', until: 8, at: T + 30 });
    const run = { now: T, round: 7, combatId: 'c1', combatRunning: true };
    assert.equal(R.isOver(end, run), false);
    assert.equal(R.isOver(end, { ...run, round: 8 }), true);
    assert.deepEqual(R.remaining(end, run), { unit: 'rounds', value: 1 });
    // another combat or none: the clock decides
    assert.equal(R.isOver(end, { now: T + 29, combatRunning: false }), false);
    assert.equal(R.isOver(end, { now: T + 30, combatRunning: false }), true);
    assert.deepEqual(R.rebase(end, { now: T + 100, round: 7 }), { kind: 'time', at: T + 106 });
    assert.deepEqual(R.rebase({ kind: 'time', at: 5 }, { now: 1, round: 1 }), { kind: 'time', at: 5 });
    // no combat when it starts: the clock
    assert.deepEqual(R.makeEnd({ amount: 2, unit: 'rounds', now: T }), { kind: 'time', at: T + 12 });
    assert.deepEqual(R.makeEnd({ amount: 3, unit: 'minutes', now: T }), { kind: 'time', at: T + 180 });
    assert.deepEqual(R.makeEnd({ amount: 2, unit: 'hours', now: T }), { kind: 'time', at: T + 7200 });
    assert.deepEqual(R.remaining({ kind: 'time', at: T + 90 }, { now: T }), { unit: 'seconds', value: 90 });
    assert.equal(R.formatSeconds(3725), '1 h 2 min');
});

test('mods: effects add up, a processed effect and a used inversion are gone', () => {
    const m = R.aggregateMods([
        { mods: { bonus: { agility: 3, perception: 3 } } },
        { mods: { bonus: { agility: 3 }, ignoreFatigue: true, stunImmune: true } },
        { mods: { testPenalty: { strength: 20 } }, processed: true },
        { mods: { inversion: true }, inversionUsed: true },
        { mods: { psyRating: 1 } },
    ]);
    assert.deepEqual(m.bonus, { agility: 6, perception: 3 });
    assert.deepEqual(m.testPenalty, {});
    assert.equal(m.ignoreFatigue, true);
    assert.equal(m.stunImmune, true);
    assert.equal(m.inversion, false);
    assert.equal(m.psyRating, 1);
    assert.equal(R.aggregateMods([{ mods: { inversion: true } }]).inversion, true);
    assert.equal(R.aggregateMods(null).ignoreFatigue, false);
});

test('action: Half Action from a loaded injector, Full Action by mouth, injection needs the injector, nothing outside a combat', () => {
    assert.deepEqual(R.administration({ id: 'stimm', loadedIn: 'Inhaler/Injector' }), { ok: true, cost: 1, key: 'half' });
    assert.equal(R.administration({ id: 'slaught' }).cost, 2);
    assert.equal(R.administration({ id: 'stimm' }).ok, false);
    assert.equal(R.administration({ id: 'slaught', inCombat: false }).cost, null);
    assert.equal(R.administration({ id: 'stimm', loadedIn: 'x', inCombat: false }).cost, null);
    assert.equal(R.administration({ id: null, type: 'consumable' }).cost, null);
    assert.equal(R.isInhaler({ type: 'tool', name: 'Inhaler/Injector' }), true);
    assert.equal(R.isInhaler({ type: 'consumable', name: 'Auto-coagulant Injector' }), false);
});

test('small rules: dice text, De-Tox stun, inversion of the d100', () => {
    assert.deepEqual(R.parseDice('2d10'), { count: 2, sides: 10 });
    assert.deepEqual(R.parseDice('3'), { count: 0, sides: 0, flat: 3 });
    assert.equal(R.parseDice('abc'), null);
    assert.equal(R.stunRounds(7, 4), 3);
    assert.equal(R.stunRounds(3, 4), 0);
    assert.deepEqual([73, 91, 5, 50, 100, 1, 0].map(R.invertD100), [37, 19, 50, 5, 100, 10, null]);
    assert.equal(R.targetOf(42, -10), 32);
});

test('the catalogue: every drug that is not flavour has a known shape', () => {
    for (const [id, d] of Object.entries(DRUGS)) {
        assert.ok(d.names.length, id);
        if (d.duration) assert.ok(R.parseDice(d.duration.dice) && ['rounds', 'minutes', 'hours'].includes(d.duration.unit), id);
        for (const f of [d.after?.effect, d.after?.failEffect]) if (f) assert.ok(R.parseDice(f.duration.dice), id);
    }
    // the addictive drugs of the rulebook
    assert.deepEqual(Object.keys(DRUGS).filter((k) => DRUGS[k].addictive).sort(), ['frenzon', 'obscura', 'slaught', 'spook', 'stimm']);
});
