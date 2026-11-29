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

test('several suitable weapons: the defender chooses, each option has its own modifiers; one weapon is used automatically', () => {
    const two = entry(defender([{ ...sword(['Balanced']), id: 'w1' }, { ...sword(['Unbalanced']), id: 'w2', name: 'Axe' }]));
    const parries = two.choices.filter((c) => c.id === 'parry');
    assert.deepEqual(parries.map((c) => [c.weaponId, c.target, c.label]), [['w1', 55, 'Parry (Sword)'], ['w2', 35, 'Parry (Axe)']]);
    assert.ok(two.notes.some((n) => /chooses the weapon/.test(n)));
    const one = entry(defender([{ ...sword(['Balanced']), id: 'w1' }]));
    assert.deepEqual(one.choices.filter((c) => c.id === 'parry').map((c) => [c.weaponId, c.target, c.label]), [['w1', 55, 'Parry']]);
    // dodge needs no weapon choice
    assert.equal(two.choices.filter((c) => c.id === 'dodge').length, 1);
    assert.equal(two.choices.find((c) => c.id === 'dodge').weaponId, undefined);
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


/* ---- the decisions: locks, weapon choice, Natural Weapons, Feint, Stance ---- */
const feint = await import('../src/module/rules/feint.mjs');
const unarmed = await import('../src/module/rules/unarmed.mjs');

const withIds = (items) => items.map((i, n) => ({ ...i, id: i.id ?? `w${n}` }));

test('GM locks: Parry and/or Dodge can be locked for one attack, Take the Hit stays; locked answers are refused', () => {
    let locks = om.toggleLock(entry(defender([sword()])).locks, 'parry');
    assert.deepEqual([locks.parry, locks.dodge], [true, false]);
    assert.equal(om.isLocked(locks, 'parry'), true);
    assert.equal(om.isLocked(locks, 'dodge'), false);
    assert.equal(om.isLocked(locks, 'none'), false, 'Take the Hit is never locked');
    locks = om.toggleLock(locks, 'all');
    assert.deepEqual([locks.parry, locks.dodge], [true, true]);
    locks = om.toggleLock(locks, 'all');
    assert.deepEqual([locks.parry, locks.dodge], [false, false]);
    locks = om.toggleLock(locks, 'dodge');
    assert.deepEqual([locks.manual.parry, locks.manual.dodge], [false, true]);
    assert.match(locks.reasons.dodge, /GM: Dodge is locked/);
    assert.equal(om.toggleLock(null, 'parry').parry, true, 'also on a row without locks');
});

test('the card shows locked defences as not executable, with the reason; DH2 rows have no locks', () => {
    const e = entry(defender([sword()]));
    e.locks = om.toggleLock(e.locks, 'parry');
    const view = cr.attackCardView({ label: 'Attack', weaponName: 'Sword', attackerName: 'A', targets: [e] });
    const t = view.targets[0];
    assert.equal(t.choices.find((c) => c.id === 'parry').locked, true);
    assert.equal(t.choices.find((c) => c.id === 'dodge').locked, false);
    assert.equal(t.choices.find((c) => c.id === 'none').locked, false);
    assert.equal(t.gmLockable, true);
    assert.match(t.lockedNote, /Parry is locked/);
    const dh2 = cr.newTargetEntry({ target: defender([sword()]), hits: hits(1), melee: true });
    assert.equal(dh2.locks, null);
    assert.equal(cr.attackCardView({ label: 'x', weaponName: 'y', attackerName: 'z', targets: [dh2] }).targets[0].gmLockable, false);
});

test('a lock is checked again when the answer arrives (not only hidden on the card)', () => {
    const e = entry(defender([sword()]));
    e.locks = om.toggleLock(e.locks, 'all');
    // the answer of the server side refuses both; Take the Hit is not locked
    assert.deepEqual(['parry', 'dodge', 'none'].map((c) => om.isLocked(e.locks, c)), [true, true, false]);
});

test('Feint: an attack after a Feint cannot be Evaded; stored with the row; DH2 rows are not touched', () => {
    const e = entry(defender([sword()]), { feint: true });
    assert.deepEqual([e.locks.parry, e.locks.dodge, e.locks.feint], [true, true, true]);
    assert.ok(e.notes.some((n) => /follows a successful Feint/.test(n)));
    assert.equal(cr.newTargetEntry({ target: defender([sword()]), hits: hits(1), melee: true, feint: true }).locks, null);
    // the GM can mark it by hand when the system could not record the Feint
    const marked = om.toggleLock(entry(defender([sword()])).locks, 'feint');
    assert.deepEqual([marked.parry, marked.dodge, marked.feint], [true, true, true]);
});

test('Feint record: only for the same target, combat, round and turn; used by a melee Standard Attack only', () => {
    const rec = feint.feintRecord({ targetUuid: 't1', combatId: 'c', round: 2, turn: 1 });
    assert.equal(feint.feintApplies(rec, { targetUuid: 't1', combatId: 'c', round: 2, turn: 1 }), true);
    for (const other of [{ targetUuid: 't2' }, { combatId: 'x' }, { round: 3 }, { turn: 2 }]) {
        assert.equal(feint.feintApplies(rec, { targetUuid: 't1', combatId: 'c', round: 2, turn: 1, ...other }), false);
    }
    assert.equal(feint.feintApplies(null, {}), false);
    assert.equal(feint.feintAttack({ melee: true, action: 'Standard Attack' }), true);
    assert.equal(feint.feintAttack({ melee: true, action: 'All Out Attack' }), false);
    assert.equal(feint.feintAttack({ melee: false, action: 'Standard Attack' }), false, 'a ranged attack does not use it');
});

/** The Foundry side: a combatant that stores flags */
const combatant = (actorId) => {
    const flags = {};
    return { actorId, isDefeated: false, getFlag: (s, k) => flags[k], async setFlag(s, k, v) { flags[k] = v; }, async unsetFlag(s, k) { delete flags[k]; } };
};
async function feintWorld() {
    const c = combatant('a1');
    globalThis.game.combat = { id: 'c', started: true, round: 1, turn: 0, combatants: { find: (fn) => [c].find(fn) } };
    globalThis.game.settings = { get: () => true };
    const f = await import('../src/module/combat/feint.mjs');
    return { f, c };
}

test('Feint is consumed only by the matching attack, once; another target keeps it; a new turn drops it', async () => {
    const { f } = await feintWorld();
    const attacker = { id: 'a1', uuid: 'A.a1' };
    const t1 = { uuid: 'T.t1' };
    const t2 = { uuid: 'T.t2' };
    assert.equal(await f.recordFeint(attacker, t1), true);
    assert.equal(await f.consumeFeint(attacker, t2), false, 'another target');
    assert.equal(await f.consumeFeint(attacker, t1), true, 'the right target');
    assert.equal(await f.consumeFeint(attacker, t1), false, 'used up: only the attack that belongs to it');
    await f.recordFeint(attacker, t1);
    game.combat.turn = 1; // the turn is over
    assert.equal(await f.consumeFeint(attacker, t1), false);
    game.combat.turn = 0;
    assert.equal(await f.consumeFeint(attacker, t1), false, 'the stale Feint was removed');
});

test('no combat, no recorded Feint: nothing is assumed', async () => {
    await feintWorld();
    game.combat = null;
    const f = await import('../src/module/combat/feint.mjs');
    assert.equal(await f.recordFeint({ id: 'a1' }, { uuid: 'x' }), false);
});

test('Defensive Stance counts for the round it was taken', () => {
    assert.equal(feint.stanceActive(feint.stanceRecord(3), 3), true);
    assert.equal(feint.stanceActive(feint.stanceRecord(3), 4), false);
    assert.equal(feint.stanceActive(null, 3), false);
    const e = entry(defender([sword()]), { stance: true });
    assert.ok(e.notes.some((n) => /Defensive Stance/.test(n) && /by hand/.test(n)));
    assert.equal(entry(defender([sword()])).notes.some((n) => /Defensive Stance/.test(n)), false);
});

test('Frenzy: a note for the GM (the state is not tracked); Battle Rage allows Parry while Frenzied', () => {
    const frenzy = { type: 'acolyte', items: [{ type: 'talent', name: 'Frenzy' }], skills: { dodge: { current: 40 }, parry: { current: 45 } } };
    assert.ok(entry(frenzy).notes.some((n) => /Frenzy/.test(n) && /locks Parry/.test(n)));
    const rage = { ...frenzy, items: [{ type: 'talent', name: 'Frenzy' }, { type: 'talent', name: 'Battle Rage' }] };
    assert.equal(entry(rage).notes.some((n) => /Frenzy/.test(n)), false);
});

test('Natural Weapons: no Parry with them, Dodge stays, Parry with an additional suitable weapon stays', () => {
    const natural = (extra = []) => ({ type: 'acolyte', items: [{ type: 'trait', name: 'Natural Weapons' }, ...extra], skills: { dodge: { current: 40 }, parry: { current: 45 } } });
    const bare = entry(natural());
    assert.equal(target(bare, 'parry'), undefined);
    assert.equal(target(bare, 'dodge'), 40);
    assert.ok(bare.notes.some((n) => /Natural weapons cannot be used to Parry/.test(n)));
    const armed = entry(natural([{ ...sword(['Balanced']), id: 'w1' }]));
    assert.equal(target(armed, 'parry'), 55);
    const deadly = { type: 'acolyte', items: [{ type: 'trait', name: 'Deadly Natural Weapons' }], skills: { dodge: { current: 40 }, parry: { current: 45 } } };
    assert.equal(target(entry(deadly), 'parry'), undefined, 'Deadly Natural Weapons gain all benefits (and limits) of Natural Weapons');
    // the DH2 mode keeps its behaviour
    assert.equal(target(entry(natural(), { meleeMode: 'dh2' }), 'parry'), 45);
    // the unarmed attack of the Unarmed Specialist is not a natural weapon trait: unarmed Parry stays possible
    const specialist = { type: 'acolyte', items: [{ type: 'talent', name: 'Unarmed Specialist' }], skills: { dodge: { current: 40 }, parry: { current: 45 } } };
    assert.equal(target(entry(specialist), 'parry'), 45);
});

test('Natural Weapons count as armed for the unarmed attack rule in the optional mode only', () => {
    const f = unarmed.fighterOf({ type: 'acolyte', items: [{ type: 'trait', name: 'Natural Weapons' }] });
    assert.equal(unarmed.targetArmedState(f, { naturalCountsAsArmed: true }), 'armed');
    assert.equal(unarmed.targetArmedState(f), 'unknown', 'DH2: unchanged');
    const deadly = unarmed.fighterOf({ type: 'acolyte', items: [{ type: 'trait', name: 'Deadly Natural Weapons' }] });
    assert.equal(unarmed.targetArmedState(deadly, { naturalCountsAsArmed: true }), 'armed');
});

test('the weapon is checked when the answer arrives: put away, changed or removed weapons are refused, the number is the current one', () => {
    const d = defender(withIds([sword(['Balanced']), { ...sword(['Defensive']), name: 'Shield' }]));
    const e = entry(d);
    assert.equal(cr.freshChoice(d, e, 'parry', 'w0').target, 55);
    assert.equal(cr.freshChoice(d, e, 'parry', 'w1').target, 60);
    // the sword is put away meanwhile
    d.items[0].system.equipped = false;
    assert.equal(cr.freshChoice(d, e, 'parry', 'w0'), null);
    assert.equal(cr.freshChoice(d, e, 'parry', 'w1').target, 60, 'the other weapon is still fine');
    // the defender becomes unwieldy-only / gives up the Reaction
    d.items[1].items = [{ type: 'attackSpecial', name: 'Unwieldy', system: { enabled: true } }];
    assert.equal(cr.freshChoice(d, e, 'parry', 'w1'), null);
    assert.equal(cr.freshChoice(defender(withIds([sword()])), e, 'dodge', null, { forfeited: true }), null, 'Reaction given up meanwhile');
    assert.ok(cr.freshChoice(defender(withIds([sword()])), e, 'none', null), 'Take the Hit stays');
    // DH2: the choice of the card, unchanged
    const old = cr.newTargetEntry({ target: d, hits: hits(1), melee: true });
    assert.ok(cr.freshChoice(d, old, 'parry', null));
});

/* ---- a failed melee attack: the opposed test is still made ---- */
const failedRow = (extra = {}) => ({ ...row('opposed', 0, 0), attackRoll: { roll: 88, target: 55, degrees: 0, ruleDos: 0, failed: true, failedDegrees: 3 }, ...extra });

test('failed attack: the defence is still rolled and compared, but the attack never hits', () => {
    const win = cr.resolveRow(failedRow(), 'parry', check(true, 2, 14), 45);
    assert.deepEqual([win.outcome.winner, win.outcome.missed, win.outcome.remaining.length, win.outcome.prevented], ['defender', true, 0, 0]);
    assert.match(win.compare.text, /Attack 88 vs 55 failed · Parry 14 vs 45 \(2 degrees\) → the defence succeeds; the attack missed and cannot hit/);
    const lose = cr.resolveRow(failedRow(), 'dodge', check(false, 0, 90), 40);
    assert.deepEqual([lose.outcome.winner, lose.outcome.missed, lose.outcome.remaining.length], ['none', true, 0]);
    assert.match(lose.compare.text, /both tests failed/);
});

test('a failed defence does not make the failed attack a hit (also with hits in the row by mistake)', () => {
    const r = cr.resolveRow(failedRow({ hits: hits(2) }), 'parry', check(false, 0), 45);
    assert.equal(r.outcome.remaining.length, 0);
    assert.equal(r.outcome.missed, true);
});

test('Take the Hit is not an option after a failed attack while a defence is possible', () => {
    const e = { ...entry(defender([sword()])), hits: [], attackRoll: failedRow().attackRoll };
    assert.equal(om.defenceRequired(e), true);
    const view = cr.attackCardView({ label: 'Attack', weaponName: 'Sword', attackerName: 'A', targets: [e] }).targets[0];
    assert.deepEqual(view.choices.map((c) => c.id), ['dodge', 'parry']);
    assert.equal(view.attackFailed, true);
    // locked: only when no defence can be done at all, the row can be closed
    e.locks = om.toggleLock(e.locks, 'all');
    assert.equal(om.defenceRequired(e), false);
    assert.ok(cr.attackCardView({ label: 'Attack', weaponName: 'Sword', attackerName: 'A', targets: [e] }).targets[0].choices.some((c) => c.id === 'none'));
    // a successful attack and the DH2 mode keep Take the Hit
    const hit = entry(defender([sword()]));
    assert.equal(om.defenceRequired(hit), false);
    assert.equal(om.defenceRequired({ ...e, mode: 'dh2' }), false);
    assert.ok(cr.attackCardView({ label: 'a', weaponName: 'b', attackerName: 'c', targets: [hit] }).targets[0].choices.some((c) => c.id === 'none'));
});

test('failed attack: the DH2 mode is unchanged (no card, no test: the row logic only exists for the optional mode)', () => {
    const dh2 = cr.newTargetEntry({ target: defender([sword()]), hits: hits(1), melee: true });
    assert.equal(dh2.mode, 'dh2');
    assert.equal(om.defenceRequired(dh2), false);
    assert.equal(cr.usesReaction({ mode: 'dh2', choice: 'parry' }), true);
});
