import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ruleDegreesOf, tierOf, unnaturalDegrees } from '../src/module/rules/tactical/degrees.mjs';
import { compareTests } from '../src/module/rules/tactical/compare.mjs';
import { EFFECTS, newEffectRecord, targetFree, candidatesFor, resolveModifier, endsAt, sweep, valueOf } from '../src/module/rules/tactical/effects.mjs';
import { checkAction, chargeAction, undoAction, alreadyBooked, migrateLog } from '../src/module/rules/tactical/account-rules.mjs';
import { degreesOfSuccess, toRuleDegrees } from '../src/module/rules/degrees.mjs';
import * as hw from '../src/module/rules/tactical/haywire.mjs';
import * as sc from '../src/module/rules/tactical/screech.mjs';

const test1 = (target, roll) => {
    const success = roll === 1 || (roll <= target && roll !== 100);
    const dos = success ? degreesOfSuccess(roll, target) : 0;
    return { success, dos, ruleDos: success ? toRuleDegrees(dos) : 0 };
};

test('A04: target 45, roll 44: shown 0, rule 1, level 1; roll 46 fails', () => {
    const ok = ruleDegreesOf(test1(45, 44));
    assert.deepEqual([ok.shown, ok.rule, tierOf(ok.rule)], [0, 1, 1]);
    const bad = ruleDegreesOf(test1(45, 46));
    assert.deepEqual([bad.success, bad.rule, tierOf(bad.rule)], [false, 0, 0]);
});

test('A05: rule degrees 1,2,3,4,5,8 give 10,10,15,15,20,20 and 1,1,2,2,3,3', () => {
    const l = [1, 2, 3, 4, 5, 8];
    assert.deepEqual(l.map((d) => Math.abs(valueOf('weakness', tierOf(d)))), [10, 10, 15, 15, 20, 20]);
    assert.deepEqual(l.map((d) => valueOf('armour', tierOf(d))), [1, 1, 2, 2, 3, 3]);
    assert.deepEqual(l.map((d) => valueOf('distract', tierOf(d))), [-10, -10, -15, -15, -20, -20]);
});

test('K04: Unnatural (3) with 1 rule degree gives 3; X=1/3/4 add 1/2/2; a failure stays a failure', () => {
    assert.equal(ruleDegreesOf({ success: true, dos: 0, ruleDos: 1 }, { unnatural: 3 }).rule, 3);
    assert.deepEqual([1, 3, 4].map(unnaturalDegrees), [1, 2, 2]);
    assert.equal(ruleDegreesOf({ success: false, dos: 0 }, { unnatural: 3 }).rule, 0);
});

test('K05: Scholastic Lore with 2 rule degrees and Infused Knowledge: 3 and level 2; Forbidden Lore stays 2', () => {
    assert.equal(tierOf(ruleDegreesOf({ success: true, dos: 1, ruleDos: 2 }, { extra: 1 }).rule), 2);
    assert.equal(tierOf(ruleDegreesOf({ success: true, dos: 1, ruleDos: 2 }).rule), 1);
});

test('A06: comparison 5 against 2 successful rule degrees: net 3, level 2', () => {
    const r = compareTests({ success: true, ruleDos: 5, bonus: 4, roll: 10 }, { success: true, ruleDos: 2, bonus: 4, roll: 30 });
    assert.deepEqual([r.winner, r.net, tierOf(r.net)], ['a', 3, 2]);
});

test('K03: both fail -> GM decides; two equal successes: bonus, then the lower roll; all equal -> GM', () => {
    assert.deepEqual(compareTests({ success: false }, { success: false }).options, ['draw', 'repeat']);
    assert.equal(compareTests({ success: true, ruleDos: 2, bonus: 3, roll: 40 }, { success: true, ruleDos: 2, bonus: 5, roll: 10 }).winner, 'b');
    const low = compareTests({ success: true, ruleDos: 2, bonus: 4, roll: 40 }, { success: true, ruleDos: 2, bonus: 4, roll: 31 });
    assert.deepEqual([low.winner, low.reason, low.net], ['b', 'lower-roll', 1]);
    assert.equal(compareTests({ success: true, ruleDos: 2, bonus: 4, roll: 31 }, { success: true, ruleDos: 2, bonus: 4, roll: 31 }).needsGm, true);
    // a winner against a failure counts the failure 0; at least 1
    assert.equal(compareTests({ success: true, ruleDos: 1, bonus: 3, roll: 5 }, { success: false }).net, 1);
});

const rec = (effect, tier, target = 'A', recipients = ['P1', 'P2'], source = 'P1') => newEffectRecord({ id: `${effect}-${target}`, combatUuid: 'C', effect, tier, source: { combatantId: source }, target: { combatantId: target }, recipients: recipients.map((c) => ({ combatantId: c })), round: 1, turn: 0 });

test('A07: A is distracted: Dodge and Parry of A -level; no malus for B or for A at the attack', () => {
    const e = [rec('distract', 2, 'A', [])];
    assert.equal(resolveModifier(e, { kind: 'defence', roller: { combatantId: 'A' }, opponent: { combatantId: 'P1' } }).value, -15);
    assert.equal(resolveModifier(e, { kind: 'defence', roller: { combatantId: 'B' }, opponent: { combatantId: 'P1' } }).value, 0);
    assert.equal(resolveModifier(e, { kind: 'attack', roller: { combatantId: 'A' }, opponent: { combatantId: 'P1' } }).value, 0);
});

test('A08: A hindered: its attacks (WS and BS alike) -level, nothing on other kinds of tests', () => {
    const e = [rec('hinder', 1, 'A', [])];
    assert.equal(resolveModifier(e, { kind: 'attack', roller: { combatantId: 'A' }, opponent: { combatantId: 'P1' } }).value, -10);
    assert.equal(resolveModifier(e, { kind: 'penetration', roller: { combatantId: 'A' }, opponent: { combatantId: 'P1' } }).value, 0);
});

test('A09: analysis for two characters: only the recipients profit against A; no bonus against B', () => {
    const e = [rec('weakness', 2, 'A', ['P1', 'P2'])];
    const atk = (who, vs) => resolveModifier(e, { kind: 'attack', roller: { combatantId: who }, opponent: { combatantId: vs } }).value;
    assert.deepEqual([atk('P1', 'A'), atk('P2', 'A'), atk('P3', 'A'), atk('P1', 'B')], [15, 15, 0, 0]);
});

test('A10: predict: Dodge and Parry only against A, whoever is selected in the UI', () => {
    const e = [rec('predict', 3, 'A', ['P1'])];
    const def = (vs) => resolveModifier(e, { kind: 'defence', roller: { combatantId: 'P1' }, opponent: { combatantId: vs } }).value;
    assert.deepEqual([def('A'), def('B')], [20, 0]);
});

test('A11: armour analysis +2 against Base-DS 3, AP 4, TB 3, damage 10: penetration 5, rest AP 0, 7 wounds; no leak to a second target', () => {
    const e = [rec('armour', 3, 'A', ['P1'])];
    const pen = resolveModifier(e, { kind: 'penetration', roller: { combatantId: 'P1' }, opponent: { combatantId: 'A' } }).value;
    assert.equal(pen, 3);
    const e2 = [rec('armour', 2, 'A', ['P1'])];
    const p2 = resolveModifier(e2, { kind: 'penetration', roller: { combatantId: 'P1' }, opponent: { combatantId: 'A' } }).value;
    assert.equal(p2, 2);
    const ap = Math.max(0, 4 - (3 + p2));
    assert.equal(ap, 0);
    assert.equal(10 - ap - 3, 7);
    assert.equal(resolveModifier(e2, { kind: 'penetration', roller: { combatantId: 'P1' }, opponent: { combatantId: 'B' } }).value, 0);
});

test('A13/K: one effect per enemy; two marked tokens in one roll never add up and need a choice', () => {
    const one = [rec('weakness', 1, 'A')];
    assert.equal(targetFree(one, { combatantId: 'A' }).ok, false);
    assert.equal(targetFree(one, { combatantId: 'B' }).ok, true);
    const both = [rec('hinder', 1, 'P1', []), rec('weakness', 3, 'A', ['P1'])];
    const ctx = { kind: 'attack', roller: { combatantId: 'P1' }, opponent: { combatantId: 'A' } };
    const r = resolveModifier(both, ctx);
    assert.deepEqual([r.needsChoice, r.value, r.candidates.length], [true, 0, 2]);
    assert.equal(resolveModifier(both, ctx, 'weakness-A').value, 20);
});

test('A14: expiry only at the next turn start of the SOURCE, once; removal of source or target ends it', () => {
    const e = rec('weakness', 1, 'A', ['P1'], 'P1');
    assert.equal(endsAt(e, { combatantId: 'P1', round: 1, turn: 3 }), null); // same round, even after an initiative change
    assert.equal(endsAt(e, { combatantId: 'A', round: 2, turn: 3 }), null);
    assert.equal(endsAt(e, { combatantId: 'P1', round: 2, turn: 0 }), 'expired');
    assert.equal(endsAt(e, null, new Set(['P1'])), 'removed');
    const s = sweep([e], { combatantId: 'P1', round: 2, turn: 0 });
    assert.deepEqual([s.keep.length, s.ended.length], [0, 1]);
});

test('A01/A02/K01: the tactical action blocks Attack and Concentration both ways; Standard Attack + Aim stay compatible', () => {
    const tactical = { id: 'op1', name: 'Analysis', cost: 1, subtypes: ['Attack', 'Concentration'], tactical: true };
    let acc = { spent: 0, log: [] };
    assert.equal(checkAction(acc, tactical).ok, true);
    acc = chargeAction(acc, tactical);
    assert.deepEqual([acc.spent, acc.log[0].subtypes, acc.log[0].attack], [1, ['Attack', 'Concentration'], true]);
    const aim = checkAction(acc, { name: 'Aim', cost: 1, subtypes: ['Concentration'] });
    const std = checkAction(acc, { name: 'Standard Attack', cost: 1, subtypes: ['Attack'] });
    assert.deepEqual([aim.ok, aim.hard, std.ok, std.hard], [false, true, false, true]);
    // reverse: Aim first, then the tactical action
    let a2 = chargeAction({ spent: 0, log: [] }, { name: 'Aim', cost: 1, subtypes: ['Concentration'] });
    assert.equal(checkAction(a2, tactical).hard, true);
    // normal combination
    const a3 = chargeAction({ spent: 0, log: [] }, { name: 'Aim', cost: 1, subtypes: ['Concentration'] });
    assert.equal(checkAction(a3, { name: 'Standard Attack', cost: 1, subtypes: ['Attack'] }).ok, true);
    // a plain second Attack action stays a soft problem (the old "do it anyway")
    const a4 = chargeAction({ spent: 0, log: [] }, { name: 'Standard Attack', cost: 1, subtypes: ['Attack'] });
    const second = checkAction(a4, { name: 'Standard Attack', cost: 1, subtypes: ['Attack'] });
    assert.deepEqual([second.ok, second.hard], [false, false]);
});

test('K02: a replay of the same operation id is not booked twice; undo takes exactly that entry', () => {
    const t = { id: 'op1', name: 'Analysis', cost: 1, subtypes: ['Attack', 'Concentration'], tactical: true };
    let acc = chargeAction({ spent: 1, log: [{ name: 'Move', cost: 1 }] }, t);
    assert.equal(alreadyBooked(acc, 'op1'), true);
    acc = undoAction(acc, 'op1');
    assert.deepEqual([acc.spent, acc.log.map((l) => l.name)], [1, ['Move']]);
});

test('old log entries: only a clear match gets subtypes', () => {
    const lookup = (n) => ({ 'Standard Attack': ['Attack', 'Melee'], Aim: ['Concentration'] }[n] ?? null);
    const m = migrateLog([{ name: 'Standard Attack', cost: 1, attack: true }, { name: 'Aim', cost: 1 }, { name: 'Unknown', cost: 1 }], lookup);
    assert.deepEqual(m.map((e) => e.subtypes ?? null), [['Attack'], ['Concentration'], null]);
});

test('B03: every d10 gives its level; none for 1-2', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => hw.levelOfRoll(n).level), [null, null, 'minor', 'minor', 'major', 'major', 'dead', 'dead', 'dead', 'dead']);
    assert.deepEqual(hw.timeline({ roll: 1 }), []);
});

test('B04: roll 10 with duration 2: dead, dead, major, minor, end; roll 8: dead, major, minor', () => {
    assert.deepEqual(hw.timeline({ roll: 10, d5: 2 }), ['dead', 'dead', 'major', 'minor']);
    assert.deepEqual(hw.timeline({ roll: 8 }), ['dead', 'major', 'minor']);
    let f = hw.newField({ id: 'f', roll: 10, d5: 2, round: 2 });
    const seen = [hw.currentLevel(f)];
    for (const round of [3, 3, 4, 5, 6]) { f = hw.advance(f, round); seen.push(hw.currentLevel(f)); }
    // the repeated round 3 is ignored (idempotent)
    assert.deepEqual(seen, ['dead', 'dead', 'dead', 'major', 'minor', null]);
});

test('B05: minor: only -10 once and base movement -1; major -20 and -3; dead zone movement 1', () => {
    assert.deepEqual([hw.testMalus('minor', true), hw.testMalus('major', true), hw.testMalus('major', false), hw.testMalus(null, true)], [-10, -20, 0, 0]);
    assert.deepEqual([hw.servoMovement(6, 'minor'), hw.servoMovement(6, 'major'), hw.servoMovement(6, 'dead'), hw.servoMovement(2, 'major')], [5, 3, 1, 1]);
});

test('B06/B07: one Fatigue per organ bearer and round; the strongest level wins; no addition', () => {
    let r = hw.bookFatigue([], 'actor1', 3);
    assert.equal(r.fatigue, 1);
    r = hw.bookFatigue(r.booked, 'actor1', 3);
    assert.equal(r.fatigue, 0);
    assert.equal(hw.bookFatigue(r.booked, 'actor1', 4).fatigue, 1);
    assert.equal(hw.strongest(['minor', 'major', 'minor']), 'major');
    assert.equal(hw.strongest([null]), null);
});

test('B08: technology from structured data; Force and unknown types are the GMs call, overrides win', () => {
    assert.equal(hw.techOf({ kind: 'weapon', type: 'Las', class: 'Basic' }), 'affected');
    assert.equal(hw.techOf({ kind: 'weapon', type: 'Low-Tech', class: 'Melee' }), 'unaffected');
    assert.equal(hw.techOf({ kind: 'weapon', type: 'Solid Projectile', class: 'Basic', qualities: ['Primitive (7)'] }), 'unaffected');
    assert.equal(hw.techOf({ kind: 'weapon', type: 'Force', class: 'Melee' }), 'unknown');
    assert.equal(hw.techOf({ kind: 'weapon', type: 'Force', override: 'affected' }), 'affected');
    assert.equal(hw.techOf({ kind: 'armour' }), 'unknown');
});

test('B02: INT 50 gives radius 5; 30 m is valid, 30.1 m is not, no sight is not; a scene unit that is no length asks the GM', () => {
    assert.equal(sc.radiusOf(5), 5);
    assert.equal(sc.pointCheck({ distanceM: 30, visible: true }).ok, true);
    assert.equal(sc.pointCheck({ distanceM: 30.1, visible: true }).reason, 'range');
    assert.equal(sc.pointCheck({ distanceM: 10, visible: false }).reason, 'sight');
    assert.equal(sc.pointCheck({ distanceM: sc.metres(10, 'parsecs'), visible: true }).reason, 'unit');
    assert.ok(Math.abs(sc.metres(100, 'ft') - 30.48) < 1e-9);
});

test('cooldown: drawn once, ready from round R+N; a repeat roll makes no second one', () => {
    const c = sc.startCooldown(null, { round: 3, roll: 2 });
    assert.deepEqual([c.readyRound, sc.cooldownText(c), sc.readyIn(c, 4)], [5, 'Ready from round 5', 1]);
    assert.deepEqual(sc.startCooldown(c, { round: 3, roll: 5 }), c);
});

test('geometry: a circle touching the token edge counts, large tokens once', () => {
    const rect = { x: 10, y: 0, w: 2, h: 2 };
    assert.equal(sc.circleTouchesRect({ x: 5, y: 1 }, 5, rect), true);
    assert.equal(sc.circleTouchesRect({ x: 5, y: 1 }, 4.9, rect), false);
});

test('the five effects exist with the table values', () => {
    assert.deepEqual(Object.keys(EFFECTS), ['distract', 'hinder', 'weakness', 'predict', 'armour']);
    assert.equal(candidatesFor([], { kind: 'attack', roller: {}, opponent: {} }).length, 0);
});

import { analysisOptions, interactionOptions } from '../src/module/rules/tactical/skills.mjs';

const snap = {
    skills: {
        scholasticLore: { label: 'Scholastic Lore', advance: 0, current: 15, charTotal: 35, charBonus: 3, unnatural: 0, specs: { tacticaImperialis: { label: 'Tactica Imperialis', advance: 0, current: 15 } } },
        forbiddenLore: { label: 'Forbidden Lore', advance: 0, current: 15, charTotal: 35, charBonus: 3, unnatural: 0, specs: { xenos: { label: 'Xenos', advance: 2, current: 45 }, daemonology: { label: 'Daemonology', advance: 0, current: 15 } } },
        logic: { label: 'Logic', advance: 1, current: 35, charTotal: 35, charBonus: 3, unnatural: 0, specs: {} },
        charm: { label: 'Charm', advance: 0, current: 20, charTotal: 40, charBonus: 4, unnatural: 0, specs: {} },
        deceive: { label: 'Deceive', advance: 1, current: 40, charTotal: 40, charBonus: 4, unnatural: 0, specs: {} },
    },
};

test('Analysis offers learned skills with the concrete specialisation only', () => {
    const o = analysisOptions(snap);
    assert.deepEqual(o.map((x) => `${x.key}:${x.spec}`), ['forbiddenLore:xenos', 'logic:null']);
});

test('K05: Infused Knowledge makes Scholastic Lore Known (with +1 degree), Forbidden Lore stays untrained', () => {
    const o = analysisOptions(snap, { infused: true });
    const tactica = o.find((x) => x.spec === 'tacticaImperialis');
    assert.deepEqual([tactica.value, tactica.extra, tactica.derived], [35, 1, true]);
    assert.equal(o.find((x) => x.spec === 'daemonology'), undefined);
    assert.equal(o.find((x) => x.spec === 'xenos').extra, 0);
});

test('Interaction offers only learned skills; Charm untrained is not offered; Deceive is answered by Scrutiny', () => {
    const o = interactionOptions(snap);
    assert.deepEqual(o.map((x) => x.key), ['deceive']);
    assert.deepEqual(o[0].counter, { skill: 'scrutiny' });
});

import { TACTICAL_ACTIONS, hasAbility, tacticalByName } from '../src/module/rules/tactical/actions.mjs';

test('the three tactical actions are Half Actions with the subtypes Attack AND Concentration', () => {
    assert.equal(TACTICAL_ACTIONS.length, 3);
    for (const a of TACTICAL_ACTIONS) assert.deepEqual([a.type, a.subtype], [['Half'], ['Attack', 'Concentration']]);
    assert.equal(tacticalByName('Analysis').id, 'analysis');
});

test('Binaric Screech is one ability for NPC entry and PC talent (name match on the item, not on a text)', () => {
    assert.equal(hasAbility(['Binaric Screech']), true);
    assert.equal(hasAbility(['Binary Screech Fan']), false);
});

import { takedownOutcome, whirlwindPlan } from '../src/module/rules/tactical/melee-talents.mjs';
import { killingStrikeState } from '../src/module/rules/tactical/killing-strike.mjs';

test('K06: Takedown needs a test only with 1 or more hypothetical damage left; never wounds', () => {
    assert.equal(takedownOutcome({ remainingDamage: 0 }).needsTest, false);
    assert.equal(takedownOutcome({ remainingDamage: 1 }).needsTest, true);
    const lost = takedownOutcome({ remainingDamage: 1, toughnessTestPassed: false });
    assert.deepEqual([lost.wounds, lost.stunned, lost.prone], [false, true, true]);
    assert.equal(takedownOutcome({ remainingDamage: 4, toughnessTestPassed: true }).stunned, false);
});

test('K11: Whirlwind of Death with five bound enemies and WSB 3 allows at most three, one each', () => {
    const five = ['a', 'b', 'c', 'd', 'e'];
    assert.equal(whirlwindPlan({ bound: five, weaponSkillBonus: 3 }).needsChoice, true);
    assert.deepEqual(whirlwindPlan({ bound: five, weaponSkillBonus: 3, chosen: ['a', 'b', 'c'] }).targets, ['a', 'b', 'c']);
    assert.equal(whirlwindPlan({ bound: five, weaponSkillBonus: 3, chosen: ['a', 'b', 'c', 'd'] }).ok, false);
    assert.equal(whirlwindPlan({ bound: ['a', 'a'], weaponSkillBonus: 3 }).targets.length, 1);
});

test('K08: Killing Strike is declared once at the start of the turn and then covers the whole round', () => {
    assert.equal(killingStrikeState({ inCombat: true, round: 2, actionsBooked: 0 }).canStart, true);
    assert.equal(killingStrikeState({ inCombat: true, round: 2, actionsBooked: 1 }).canStart, false);
    assert.equal(killingStrikeState({ inCombat: true, round: 2, actionsBooked: 1, flagRound: 2 }).active, true);
    assert.equal(killingStrikeState({ inCombat: true, round: 3, actionsBooked: 0, flagRound: 2 }).active, false);
    assert.equal(killingStrikeState({ inCombat: false }).canStart, true);
});

import { trainingHint } from '../src/module/rules/weapon-training.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const have = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));
test('Weapon Training is a hint only: shown once for a missing group, never for unknown types or unarmed attacks', () => {
    const las = { type: 'Las', class: 'Basic', name: 'Lasgun' };
    assert.match(trainingHint({ talents: have(), weapon: las }).text, /Weapon Training \(Las\).*once/);
    assert.equal(trainingHint({ talents: have('Weapon Training (Las, Bolt)'), weapon: las }), null);
    assert.equal(trainingHint({ talents: have(), weapon: { type: 'Mystery', class: 'Basic', name: 'X' } }), null);
    assert.equal(trainingHint({ talents: have(), weapon: { ...las, unarmed: true } }), null);
    assert.deepEqual(trainingHint({ talents: have('Weapon Training (Bolt)'), weapon: { type: 'Bolt', class: 'Heavy', name: 'Heavy Bolter' } }).missing, ['Weapon Training (Heavy)']);
    assert.equal(trainingHint({ talents: have('Exotic Weapon Training (Needle Pistol)'), weapon: { type: 'Exotic', class: 'Pistol', name: 'Needle Pistol' } }), null);
});

import { effectOnTest } from '../src/module/rules/tactical/haywire.mjs';
test('Haywire on a roll: one malus, nothing for unaffected tech, a line (no malus) for unknown tech and the Dead Zone', () => {
    assert.deepEqual([effectOnTest('minor', 'affected').modifier, effectOnTest('major', 'affected').modifier], [-10, -20]);
    assert.equal(effectOnTest('major', 'unaffected').note, '');
    assert.equal(effectOnTest(null, 'affected').note, '');
    const unknown = effectOnTest('major', 'unknown');
    assert.deepEqual([unknown.modifier, /GM/.test(unknown.note)], [0, true]);
    assert.deepEqual([effectOnTest('dead', 'affected').modifier, /Dead Zone/.test(effectOnTest('dead', 'affected').note)], [0, true]);
});

import { L, PAIRS } from '../src/module/tactical/texts.mjs';
test('German texts: only with the German interface; no phrase turns an HTML attribute or a key into German', () => {
    assert.equal(L('Draw: no effect.'), 'Draw: no effect.');
    globalThis.game = { i18n: { lang: 'de' } };
    try {
        assert.equal(L('Draw: no effect.'), 'Unentschieden: keine Wirkung.');
        const html = '<button data-act="level" name="skill" value="allow">x</button>';
        assert.equal(L(html), html);
        assert.match(L('Cooldown: Ready from round 3'), /Abklingzeit: Bereit ab Runde 3/);
        for (const [en, de] of PAIRS) assert.ok(en && de, en);
    } finally { delete globalThis.game; }
});

import { evaluateTalentRules } from '../src/module/rules/talent-rules.mjs';
test('Takedown is offered as a box for a melee Standard Attack or Charge only, never ticked by itself', () => {
    const ctx = (action, melee) => ({ talents: talentsOf([{ type: 'talent', name: 'Takedown' }]), weapon: { isMelee: melee, isRanged: !melee, type: 'Chain' }, action, target: null, bonuses: {}, selected: {}, fate: 0 });
    for (const a of ['Standard Attack', 'Charge']) assert.deepEqual(evaluateTalentRules(ctx(a, true)).options.map((o) => [o.tick, o.checked]), [['takedown', false]]);
    assert.equal(evaluateTalentRules(ctx('Called Shot', true)).options.length, 0);
    assert.equal(evaluateTalentRules(ctx('Standard Attack', false)).options.length, 0);
    assert.equal(evaluateTalentRules({ ...ctx('Standard Attack', true), selected: { takedown: true } }).applied[0].id, 'takedown');
});

import { atTurnStart, frenzyModifiers, lockAfterEnd, mayPrepare, prepare } from '../src/module/rules/tactical/frenzy.mjs';
test('Frenzy: prepared in one round, active from the next, +10 more on the raised values each further round, never below 1', () => {
    let st = prepare(null, 3);
    assert.equal(atTurnStart(st, 3).changed, false);
    const a = atTurnStart(st, 4);
    assert.deepEqual([a.event, a.state.n], ['started', 1]);
    assert.equal(atTurnStart(a.state, 4).changed, false);
    assert.deepEqual([atTurnStart(a.state, 5).event, atTurnStart(a.state, 5).state.n], ['grew', 2]);
    const m1 = frenzyModifiers({ totals: { ballisticSkill: 30, intelligence: 12, fellowship: 40 }, rounds: 1 });
    assert.deepEqual([m1.weaponSkill, m1.ballisticSkill, m1.intelligence, m1.fellowship], [10, -20, -11, -20]);
    assert.equal(frenzyModifiers({ totals: {}, rounds: 3 }).strength, 30);
});
test('Frenzy: cannot be prepared twice, and not within an hour of game time after it ended', () => {
    assert.equal(mayPrepare({ state: { phase: 'active' } }).ok, false);
    assert.equal(mayPrepare({ state: null, lockedUntil: lockAfterEnd(1000), worldTime: 2000 }).ok, false);
    assert.equal(mayPrepare({ state: null, lockedUntil: lockAfterEnd(1000), worldTime: 4601 }).ok, true);
    assert.equal(mayPrepare({ state: null }).ok, true);
});

import { lockActive, lockEnds, mayUse } from '../src/module/rules/tactical/warp-lock.mjs';
test('K13: Warp Lock once per game session (combat rounds do not reset it), lock until the next own turn', () => {
    assert.equal(mayUse({ usedSession: null, session: 1 }).ok, true);
    assert.equal(mayUse({ usedSession: 1, session: 1 }).ok, false);
    assert.equal(mayUse({ usedSession: 1, session: 2 }).ok, true);
    assert.equal(lockActive({ flagRound: 3, round: 3 }), true);
    assert.equal(lockEnds({ flagRound: 3, round: 3 }), false);
    assert.equal(lockEnds({ flagRound: 3, round: 4 }), true);
    assert.equal(lockActive({ flagRound: null, round: 4 }), false);
});

import { daemonicNegated, daemonicToughness, hasTrait, isUndying, traitLevel } from '../src/module/rules/tactical/daemonic.mjs';
test('Daemonic (X): TB 4 + Unnatural 2 + Daemonic 3 = 9, and 6 against Force, psychic, holy and Daemonic attacks', () => {
    const x = traitLevel([{ name: 'Daemonic (3)' }], 'Daemonic');
    assert.equal(x, 3);
    assert.equal(daemonicToughness({ tb: 6, x, negated: false }).tb, 9);
    for (const key of ['forceWeapon', 'psychic', 'sanctified', 'attackerDaemonic']) {
        const n = daemonicNegated({ [key]: true });
        assert.equal(n.negated, true);
        assert.equal(daemonicToughness({ tb: 6, x, negated: n.negated }).tb, 6);
    }
    assert.equal(daemonicNegated({}).negated, false);
    assert.equal(traitLevel([{ name: 'Daemonic', level: 2 }, { name: 'Daemonic (3)' }], 'Daemonic'), 3);
    assert.equal(traitLevel([{ name: 'Machine (4)' }], 'Daemonic'), 0);
});
test('K12: Undying comes from Daemonic, Stuff of Nightmares or Undying (also with a value in the name)', () => {
    for (const n of ['Undying', 'Daemonic (2)', 'Stuff of Nightmares']) assert.equal(isUndying([{ name: n }]), true, n);
    assert.equal(isUndying([{ name: 'Machine (3)' }]), false);
    assert.equal(hasTrait([{ name: 'Daemonic (3)' }], 'daemonic'), true);
});

import { makeSide } from '../src/module/rules/opposed-exchange.mjs';
test('an opposed side carries the key of its characteristic, so the roll for it can add the Unnatural degrees', () => {
    assert.equal(makeSide({ uuid: 'u', name: 'n', label: 'WP', target: 40, unnaturalKey: 'willpower' }).unnaturalKey, 'willpower');
    assert.equal(makeSide({ uuid: 'u', name: 'n', label: 'WP', target: 40 }).unnaturalKey, null);
});

import { servoDistances } from '../src/module/tactical/servo.mjs';
test('servo armour under Haywire: base movement -1 / -3 / 1, multiples kept, only for the wearer', () => {
    const m = { half: 3, full: 6, charge: 9, run: 18 };
    assert.deepEqual(servoDistances(m, 'minor', true), { half: 2, full: 4, charge: 6, run: 12 });
    assert.deepEqual(servoDistances(m, 'major', true), { half: 1, full: 2, charge: 3, run: 6 });
    assert.equal(servoDistances(m, 'dead', true).half, 1);
    assert.equal(servoDistances(m, 'minor', false), m);
    assert.equal(servoDistances(m, null, true), m);
});

import { nightmareIgnores } from '../src/module/rules/tactical/daemonic.mjs';
test('Stuff of Nightmares ignores non-destroying critical effects, but not against psychic, Force or holy attacks', () => {
    const t = [{ name: 'Stuff of Nightmares', level: 0 }];
    assert.equal(nightmareIgnores({ traits: t }).ignores, true);
    assert.equal(nightmareIgnores({ traits: t, psychic: true }).ignores, false);
    assert.equal(nightmareIgnores({ traits: t, forceWeapon: true }).ignores, false);
    assert.equal(nightmareIgnores({ traits: t, sanctified: true }).ignores, false);
    assert.equal(nightmareIgnores({ traits: [] }).ignores, false);
});

import { hitModifierAgainst, stealthModifier, crawlerMovement } from '../src/module/rules/size.mjs';
test('Size table 4-6: hit and stealth per step; Crawler halves the base movement (rounded up)', () => {
    assert.equal(hitModifierAgainst(5), 10);
    assert.equal(hitModifierAgainst(4), 0);
    assert.equal(hitModifierAgainst(2), -20);
    assert.equal(stealthModifier(5), -10);
    assert.equal(stealthModifier(3), 10);
    const c = crawlerMovement({ half: 5, full: 10, charge: 15, run: 30 }, true);
    assert.deepEqual(c.movement, { half: 3, full: 6, charge: 9, run: 18 });
    assert.ok(c.note.includes('Crawler'));
    assert.deepEqual(crawlerMovement({ half: 5 }, false).movement, { half: 5 });
});

import { soundConstitution } from '../src/module/rules/sound-constitution.mjs';
test('Sound Constitution: only the difference to the applied count, capped at 2 x TB', () => {
    assert.equal(soundConstitution({ purchases: 2, applied: 0, toughnessBonus: 4 }).delta, 2);
    assert.equal(soundConstitution({ purchases: 2, applied: 2, toughnessBonus: 4 }).delta, 0);
    assert.equal(soundConstitution({ purchases: 3, applied: 1, toughnessBonus: 4 }).delta, 2);
    const over = soundConstitution({ purchases: 9, applied: 0, toughnessBonus: 3 });
    assert.equal(over.count, 6);
    assert.equal(over.over, true);
    assert.equal(soundConstitution({ purchases: 0, applied: 0, toughnessBonus: 3 }).note, '');
});

import { armorMongerPlan } from '../src/module/rules/armor-monger.mjs';
test('Armor-Monger: only covered zones, at most the Intelligence Bonus, only with care today', () => {
    const covered = { head: 4, body: 6, leftArm: 0 };
    const p = armorMongerPlan({ requested: { head: 2, body: 3, leftArm: 1 }, covered, intBonus: 4, careToday: true });
    assert.deepEqual(p.applied, { head: 2, body: 2 });
    assert.equal(p.total, 4);
    assert.ok(p.notes.length >= 2);
    assert.equal(armorMongerPlan({ requested: { head: 2 }, covered, intBonus: 4, careToday: false }).total, 0);
});

test('Weapon Intuition: the hint names −10 instead of −20', () => {
    const las = { type: 'las', class: 'basic', name: 'Lasgun' };
    const hint = trainingHint({ talents: have('Weapon Intuition'), weapon: las });
    assert.equal(hint.intuition, true);
    assert.match(hint.text, /−10 once on the attack/);
    assert.match(trainingHint({ talents: have(), weapon: las }).text, /−20 once/);
});
