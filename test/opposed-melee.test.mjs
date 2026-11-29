import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';

installFoundryStubs();
const om = await import('../src/module/rules/opposed-melee.mjs');
const cr = await import('../src/module/rules/combat-resolution.mjs');

const hits = (n) => Array.from({ length: n }, (_, i) => ({ id: i, totalDamage: 5 }));
const attack = (ruleDos) => ({ roll: 30, target: 55, degrees: ruleDos, ruleDos });
const check = (success, ruleDos, total = 20) => ({ success, ruleDos, roll: { total } });
const row = (mode, n = 1, ruleDos = 2, extra = {}) => ({ mode, hits: hits(n), storm: false, attackRoll: attack(ruleDos), ...extra });

test('the mode: an unknown or missing value is Dark Heresy 2E (old worlds, old cards)', () => {
    assert.equal(om.meleeModeOf('opposed'), 'opposed');
    assert.equal(om.meleeModeOf('dh2'), 'dh2');
    for (const v of [undefined, null, '', 'x']) assert.equal(om.meleeModeOf(v), 'dh2');
    assert.equal(om.DEFAULT_MELEE_MODE, 'dh2');
});

test('only a melee attack uses the optional mode: ranged and psychic stay with DH2', () => {
    assert.equal(om.rowMode({ mode: 'opposed', melee: true }), 'opposed');
    assert.equal(om.rowMode({ mode: 'opposed', melee: false }), 'dh2');
    assert.equal(om.rowMode({ mode: 'dh2', melee: true }), 'dh2');
});

test('defence fails: the attack hits, nothing is prevented', () => {
    const r = cr.resolveRow(row('opposed', 1, 1), 'parry', check(false, 0), 45);
    assert.deepEqual([r.outcome.winner, r.outcome.prevented, r.outcome.missed, r.outcome.remaining.length], ['attacker', 0, false, 1]);
});

test('both succeed: more degrees for the attack hits; equal degrees (tie) and more for the defence avoid it', () => {
    assert.equal(cr.resolveRow(row('opposed', 1, 3), 'parry', check(true, 2), 45).outcome.winner, 'attacker');
    const tie = cr.resolveRow(row('opposed', 1, 2), 'parry', check(true, 2), 45);
    assert.deepEqual([tie.outcome.winner, tie.outcome.tie, tie.outcome.missed], ['defender', true, true]);
    assert.equal(cr.resolveRow(row('opposed', 1, 2), 'dodge', check(true, 3), 40).outcome.missed, true);
    assert.match(tie.compare.text, /tie: the defender wins/);
});

test('the tie rule is the one of the opposed tests of the project (the defender wins on equal degrees)', () => {
    // checkForOpposed: `opposedDos >= dos` makes the attack fail; the same comparison on the rule degrees (both are one higher)
    for (const [a, d] of [[1, 1], [2, 2], [3, 2], [2, 3]]) {
        const defenderWins = cr.resolveRow(row('opposed', 1, a), 'parry', check(true, d), 40).outcome.winner === 'defender';
        assert.equal(defenderWins, d >= a);
    }
});

test('a failed defence never turns a failed attack into a hit: the card only exists for a successful attack, a defence can only prevent', () => {
    const r = cr.resolveRow(row('opposed', 0, 1), 'parry', check(false, 0), 45);
    assert.equal(r.outcome.remaining.length, 0, 'no hits in, no hits out');
    assert.equal(r.outcome.missed, true);
});

test('Take the Hit: no defence, the attack stands in both modes', () => {
    for (const mode of ['dh2', 'opposed']) {
        const r = cr.resolveRow(row(mode, 2, 1), 'none', null, null);
        assert.deepEqual([r.outcome.prevented, r.outcome.remaining.length, r.outcome.missed, r.compare], [0, 2, false, null]);
    }
});

test('no Reaction is used by Parry / Dodge against a melee attack in the optional mode; DH2 and other answers are unchanged', () => {
    assert.equal(cr.usesReaction({ mode: 'opposed', choice: 'parry' }), false);
    assert.equal(cr.usesReaction({ mode: 'opposed', choice: 'dodge' }), false);
    assert.equal(cr.usesReaction({ mode: 'dh2', choice: 'parry' }), true);
    assert.equal(cr.usesReaction({ mode: 'dh2', choice: 'dodge' }), true);
    assert.equal(cr.usesReaction({ mode: 'dh2', choice: 'none' }), false);
    assert.equal(cr.usesReaction({ mode: 'opposed', choice: 'none' }), false);
});

test('several hits: no defence = all hits; a winning defence prevents one hit per degree, at most all; the rest is applied', () => {
    const none = cr.resolveRow(row('opposed', 3, 1), 'parry', check(false, 0), 45).outcome;
    assert.deepEqual([none.prevented, none.remaining.length], [0, 3]);
    const partial = cr.resolveRow(row('opposed', 3, 2), 'parry', check(true, 2), 45).outcome; // tie, 2 degrees
    assert.deepEqual([partial.winner, partial.prevented, partial.remaining.length, partial.missed], ['defender', 2, 1, false]);
    const full = cr.resolveRow(row('opposed', 3, 1), 'dodge', check(true, 5), 40).outcome;
    assert.deepEqual([full.prevented, full.remaining.length, full.missed], [3, 0, true]);
    const lost = cr.resolveRow(row('opposed', 3, 4), 'parry', check(true, 2), 45).outcome; // the attacker wins the comparison: all hits stay
    assert.deepEqual([lost.winner, lost.prevented, lost.remaining.length], ['attacker', 0, 3]);
});

test('DH2 mode: the evasion rules are untouched (a success prevents one hit per degree regardless of the attack)', () => {
    const r = cr.resolveRow(row('dh2', 3, 5), 'dodge', check(true, 1), 40);
    assert.deepEqual([r.outcome.prevented, r.outcome.remaining.length, r.compare], [1, 2, null]);
    const direct = cr.evasionOutcome({ success: true, ruleDos: 1, hits: hits(3), storm: false });
    assert.deepEqual(r.outcome, direct);
    const miss = cr.resolveRow(row('dh2', 1, 5), 'dodge', check(true, 1), 40);
    assert.equal(miss.outcome.missed, true, 'DH2: any success avoids a single hit, however high the attack was');
});

test('the card shows the mode, both tests, the degrees, the comparison and the remaining hits', () => {
    const r = cr.resolveRow(row('opposed', 3, 2, { attackRoll: { roll: 21, target: 60, degrees: 2, ruleDos: 2 } }), 'parry', check(true, 2, 14), 45);
    assert.equal(r.compare.text, 'Attack 21 vs 60 (2 degrees) · Parry 14 vs 45 (2 degrees) → defence wins (tie: the defender wins) · 2 of 3 hits parried or dodged, 1 remain');
    const fail = cr.resolveRow(row('opposed', 1, 1, { attackRoll: attack(1) }), 'dodge', check(false, 0, 88), 30);
    assert.match(fail.compare.text, /Dodge 88 vs 30 failed → defence failed: the attack hits/);
});

/* ---- which defences are offered ---- */

const defender = (items = [], skills = { dodge: { current: 40 }, parry: { current: 45 } }) => ({ type: 'acolyte', uuid: 'd', name: 'Def', items, skills });
const sword = (specials = [], equipped = true) => ({ type: 'weapon', name: 'Sword', system: { class: 'Melee', equipped }, items: specials.map((n) => ({ type: 'attackSpecial', name: n, system: { enabled: true } })) });
const entry = (t, o = {}) => cr.newTargetEntry({ target: t, hits: hits(1), melee: true, meleeMode: 'opposed', attackerSpecials: [], attackRoll: attack(1), ...o });
const target = (e, id) => e.choices.find((c) => c.id === id)?.target;

test('relevant weapon qualities change the Parry number (Balanced +10, Defensive +15, Unbalanced −10); Dodge is untouched', () => {
    assert.equal(target(entry(defender([sword()])), 'parry'), 45);
    assert.equal(target(entry(defender([sword(['Balanced'])])), 'parry'), 55);
    assert.equal(target(entry(defender([sword(['Defensive'])])), 'parry'), 60);
    assert.equal(target(entry(defender([sword(['Unbalanced'])])), 'parry'), 35);
    assert.equal(target(entry(defender([sword(['Balanced', 'Defensive'])])), 'parry'), 70);
    assert.equal(target(entry(defender([sword(['Balanced'])])), 'dodge'), 40);
    // DH2 mode: the existing behaviour, no weapon modifier
    assert.equal(target(entry(defender([sword(['Balanced'])]), { meleeMode: 'dh2' }), 'parry'), 45);
});

test('not allowed: an Unwieldy weapon cannot Parry; a Flexible weapon cannot be Parried; a character that gave up its Reaction cannot evade', () => {
    assert.equal(target(entry(defender([sword(['Unwieldy'])])), 'parry'), undefined);
    assert.equal(target(entry(defender([sword(['Unwieldy'])])), 'dodge'), 40, 'Dodge stays');
    const flexible = entry(defender([sword()]), { attackerSpecials: [{ name: 'Flexible' }] });
    assert.equal(target(flexible, 'parry'), undefined);
    assert.ok(flexible.notes.some((n) => /Flexible/.test(n)));
    const blocked = entry(defender([sword()]), { blockedReason: 'Def has given up the Reaction this round (All Out Attack): no Evasion.' });
    assert.deepEqual(blocked.choices.map((c) => c.id), ['none']);
    assert.ok(blocked.notes.some((n) => /All Out Attack/.test(n)));
});

test('several wielded melee weapons: no modifier is guessed, the GM is told', () => {
    const e = entry(defender([sword(['Balanced']), { ...sword(['Unbalanced']), name: 'Axe' }]));
    assert.equal(target(e, 'parry'), 45);
    assert.ok(e.notes.some((n) => /Several melee weapons/.test(n)));
});

test('an unarmed defender against an armed attacker: the existing -20 stays in the optional mode', () => {
    const e = entry(defender([]), { attackerArmed: true });
    assert.equal(target(e, 'parry'), 25);
    assert.equal(target(entry(defender([]), { attackerArmed: false }), 'parry'), 45);
});

test('ranged and psychic attacks keep the DH2 handling even in the optional mode', () => {
    const e = cr.newTargetEntry({ target: defender([]), hits: hits(1), melee: false, meleeMode: 'opposed', attackRoll: attack(2) });
    assert.equal(e.mode, 'dh2');
    assert.equal(e.attackRoll, null);
    assert.equal(e.notes.some((n) => /Opposed Melee/.test(n)), false);
    assert.equal(cr.usesReaction({ mode: e.mode, choice: 'dodge' }), true);
});

test('a running card keeps its mode: the row stores it, a changed setting does not touch it', () => {
    const made = entry(defender([sword()]));
    assert.equal(made.mode, 'opposed');
    // the world is switched to DH2 afterwards: the stored row is still resolved as opposed
    const r = cr.resolveRow(made, 'parry', check(true, 1), 45);
    assert.ok(r.compare);
    const old = cr.newTargetEntry({ target: defender([sword()]), hits: hits(1), melee: true });
    assert.equal(old.mode, 'dh2', 'a card made in DH2 mode (or an old card) stays DH2');
    assert.equal(cr.resolveRow({ ...old, attackRoll: attack(1) }, 'parry', check(true, 1), 45).compare, null);
    // a card without any stored mode (made before this feature) is DH2
    const legacy = { hits: hits(2), storm: false };
    assert.deepEqual(cr.resolveRow(legacy, 'dodge', check(true, 1), 40).outcome, cr.evasionOutcome({ success: true, ruleDos: 1, hits: hits(2), storm: false }));
});

test('the card view marks the optional mode and carries the comparison text', () => {
    const e = entry(defender([sword()]));
    e.state = 'done';
    e.compare = { text: 'Attack ... → defence wins' };
    e.outcome = { prevented: 1, missed: true };
    const view = cr.attackCardView({ label: 'Attack', weaponName: 'Sword', attackerName: 'A', targets: [e] });
    assert.equal(view.targets[0].opposedMelee, true);
    assert.match(view.targets[0].compareText, /defence wins/);
});
