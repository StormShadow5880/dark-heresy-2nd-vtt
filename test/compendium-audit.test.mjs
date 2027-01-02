/**
 * Regression tests of the compendium audit (docs/kompendium-audit.md): what the corrected texts (75 entries) mean for the implemented rules.
 * Every test pins one acceptance case of the audit order; the comment names the entry and the page of the Core Rulebook.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import * as M from '../src/module/rules/weapon-mod-model.mjs';
import { additionalBurstHits } from '../src/module/rules/burst-hits.mjs';
import { baseHalfMove, crawlerMovement, quadrupedMovement } from '../src/module/rules/size.mjs';
import { traitArmour } from '../src/module/rules/trait-armour.mjs';
import { sightModifier } from '../src/module/rules/sight.mjs';
import { daemonicNegated, daemonicToughness } from '../src/module/rules/tactical/daemonic.mjs';
import { unnaturalDegrees, ruleDegreesOf } from '../src/module/rules/tactical/degrees.mjs';
import { fearModifier, fearTableBonus, JADED_TEXT, soulBoundOptions } from '../src/module/rules/probe-offers.mjs';
import { handlingCost } from '../src/module/rules/hud-handling.mjs';
import { reloadCost } from '../src/module/rules/action-offers.mjs';
import { chirurgeonFirstAid } from '../src/module/rules/rule-gaps.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';
import * as CT from '../src/module/rules/combat-talents.mjs';
import { frenzyModifiers } from '../src/module/rules/tactical/frenzy.mjs';
import { mindLockTarget } from '../src/module/rules/mind-lock.mjs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const effects = new Map(Object.entries(yaml.load(read('src/data/weapon-mod-effects.yml'))));
const mod = (name, system = { equipped: true }) => ({ name, type: 'weaponModification', system });
const eff = (...names) => M.collect(names.map((n) => mod(n)), effects);
const talents = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));
const packs = (f) => yaml.loadAll(read(`src/packs/${f}`)).filter(Boolean);

/* ------------------------------------------------ the text patch ------------------------------------------------ */

test('the 75 corrected entries exist and carry text; the compendia keep their names (no entry lost or added)', () => {
    const texts = (d) => String(d.data?.description ?? d.data?.benefit ?? '');
    const traits = packs('traits/traits.yml');
    for (const name of ['Amorphous', 'Bestial', 'Blind', 'Daemonic', 'Fear', 'Toxic', 'Soul Bound', 'Unnatural Characteristic', 'Touched by the Fates', 'Sonar Sense', 'Quadruped', 'Machine', 'Natural Armor']) {
        const t = traits.find((d) => d.name === name);
        assert.ok(t && texts(t).length > 20, name);
    }
    for (const d of [...traits, ...packs('weapon-mods/weapon-mods.yml'), ...packs('talents/talents.yml')]) assert.ok(!/\b(inicts?|benets?|Eects?|aect\w*)\b/.test(texts(d)), `${d.name}: ligature damage left in the text`);
});

/* ------------------------------------------------ weapon modifications ------------------------------------------------ */

test('Suspensors (p. 164): the weight is halved; the bracing comes from the active modification (rules/bracing.mjs), not from a text', () => {
    assert.equal(M.scaled(eff('Suspensors'), 'weight', 12), 6);
    assert.equal(M.scaled(eff('Suspensors', 'Compact'), 'weight', 12), 3); // in install order with another scaling
    assert.ok(M.notesOf(eff('Suspensors')).some((n) => /braced/.test(n.text)));
});

test('Auxiliary Grenade Launcher (p. 162): +2.5 kg on the weight of the weapon', () => {
    assert.equal(M.scaled(eff('Auxiliary Grenade Launcher'), 'weight', 4), 6.5);
    assert.equal(M.validate({ op: 'add', target: 'weight', value: 2.5 }).length, 0);
});

test('Compact (p. 162): damage -1 and NO penetration change; weight, range and clip are halved; the hidden weapon is -20 to find', () => {
    assert.deepEqual(M.bonuses(eff('Compact'), 'damage'), { compact: -1 });
    assert.deepEqual(M.bonuses(eff('Compact'), 'penetration'), {});
    assert.equal(M.scaled(eff('Compact'), 'range', 30), 15);
    assert.equal(M.scaled(eff('Compact'), 'clip', 9), 5); // rounded up: the book names no direction (open decision, docs/kompendium-audit.md)
    assert.equal(M.scaled(eff('Compact'), 'weight', 3), 1.5);
    assert.ok(M.notesOf(eff('Compact')).some((n) => /-20/.test(n.text) && /[Ff]orced removal/.test(n.text)));
});

test('Mono (p. 163): penetration +2 and no Primitive - but only while no Power Field is operating; nothing is changed permanently', () => {
    const noField = { hasSpecial: () => false };
    const field = { hasSpecial: (n) => n === 'Power Field' };
    assert.deepEqual(M.bonuses(eff('Mono'), 'penetration', noField), { mono: 2 });
    assert.deepEqual(M.removedSpecials(eff('Mono'), noField), ['Primitive']);
    assert.deepEqual(M.bonuses(eff('Mono'), 'penetration', field), {});
    assert.deepEqual(M.removedSpecials(eff('Mono'), field), []);
    // the switch is evaluated every time from the situation: the same effects give +2 again when the field goes off (no double bonus, no stored change)
    assert.deepEqual(M.bonuses(eff('Mono'), 'penetration', noField), { mono: 2 });
    // the damage type plays no part (no check for Energy)
    assert.deepEqual(M.bonuses(eff('Mono'), 'penetration', { hasSpecial: () => false, damageType: 'Energy' }), { mono: 2 });
});

test('Expanded Magazine (p. 163): half the clip added, rounded up; Backpack Ammo Supply: five times the clip', () => {
    assert.deepEqual([10, 7, 1].map((c) => M.scaled(eff('Expanded Magazine'), 'clip', c)), [15, 11, 2]);
    assert.equal(M.scaled(eff('Backpack Ammo Supply'), 'clip', 30), 150);
    assert.ok(M.notesOf(eff('Backpack Ammo Supply')).some((n) => /five minutes/.test(n.text) && /jam/.test(n.text)));
});

test('Modified Stock (p. 163): +2 at a Half Action Aim, +4 at a Full Action Aim, and it adds to other Aim effects', () => {
    assert.deepEqual(M.bonuses(eff('Modified Stock'), 'attack', { aim: 10 }), { 'Modified-Stock': 2 });
    assert.deepEqual(M.bonuses(eff('Modified Stock'), 'attack', { aim: 20 }), { 'Modified-Stock': 4 });
    assert.deepEqual(M.bonuses(eff('Modified Stock'), 'attack', { aim: 0 }), {});
    assert.equal(Object.values(M.bonuses(eff('Modified Stock', 'Motion Predictor'), 'attack', { aim: 20, action: 'Semi-Auto Burst', ranged: true })).reduce((a, b) => a + b, 0), 14);
});

test('Targeter (p. 165): the FINAL Ballistic Skill penalty is 10 smaller, never above 0, not for melee', () => {
    assert.equal(M.reducePenalty(-30, eff('Targeter'), { ranged: true }), -20);
    assert.equal(M.reducePenalty(-5, eff('Targeter'), { ranged: true }), 0);
    assert.equal(M.reducePenalty(10, eff('Targeter'), { ranged: true }), 10);
    assert.equal(M.reducePenalty(-30, eff('Targeter'), { ranged: false }), -30);
});

test('Fluid Action (p. 163): one extra degree on a SUCCESSFUL Semi-Auto Burst, counted for the number of hits only', () => {
    const extra = Object.values(M.bonuses(eff('Fluid Action'), 'dos', { action: 'Semi-Auto Burst', ranged: true })).reduce((a, b) => a + b, 0);
    assert.equal(extra, 1);
    assert.equal(Object.values(M.bonuses(eff('Fluid Action'), 'dos', { action: 'Full Auto Burst', ranged: true })).length, 0);
    assert.equal(Object.values(M.bonuses(eff('Fluid Action'), 'dos', { action: 'Semi-Auto Burst', ranged: false })).length, 0);
    // 2 rule degrees: 0 additional hits; with Fluid Action 1. 3 degrees: 1 hit, with the extra degree still 1; 4 degrees: 1, with extra 2
    assert.deepEqual([2, 3, 4, 5].map((d) => additionalBurstHits(d, 0)), [0, 1, 1, 2]);
    assert.deepEqual([2, 3, 4, 5].map((d) => additionalBurstHits(d, 1)), [1, 1, 2, 2]);
    // the degrees of the test itself are NOT changed (opposed tests and every other use of the degrees stay as rolled)
    const src = read('src/module/rolls/action-data.mjs');
    const block = src.slice(src.indexOf("bonuses(effectsOfWeapon(actionItem), 'dos'"), src.indexOf('// Storm'));
    assert.doesNotMatch(block, /this\.rollData\.(dos|ruleDos)\s*\+=/);
    assert.match(block, /additionalBurstHits\(this\.rollData\.ruleDos, extraDos\)/);
});

test('Tox Dispenser (p. 165): ten uses, Toxic (2) only while it is active, activating is no booked action', () => {
    assert.deepEqual(M.chargesOf(eff('Tox Dispenser')), { max: 10, unit: 'activation' });
    assert.deepEqual(M.addedSpecials(M.collect([mod('Tox Dispenser', { equipped: true })], effects), {}), []);
    const active = M.collect([{ ...mod('Tox Dispenser'), flags: { 'dark-heresy-2nd': { modState: { active: true } } } }], effects);
    assert.deepEqual(M.addedSpecials(active, {}), [{ name: 'Toxic', level: 2 }]);
    assert.doesNotMatch(read('src/module/actions/weapon-mods-manager.mjs'), /guardAction|bookAction/);
});

test('Reinforced and Sacred Inscriptions (p. 164): the notes state the melee limit and the single +10 in total', () => {
    const r = M.notesOf(eff('Reinforced')).map((n) => n.text).join(' ');
    assert.match(r, /MELEE/);
    assert.match(r, /41/);
    assert.equal(M.scaled(eff('Reinforced'), 'weight', 10), 12);
    assert.match(M.notesOf(eff('Sacred Inscriptions'))[0].text, /in total/);
});

test('every weapon modification definition is still valid', () => {
    for (const [name, list] of effects) for (const e of list) assert.deepEqual(M.validate(e), [], name);
});

/* ------------------------------------------------ traits ------------------------------------------------ */

test('Blind (p. 134): BS attack fails, melee WS -30, with Blind Fighting -15; plain darkness is a separate rule', () => {
    const blind = { traits: new Set(['blind']) };
    assert.deepEqual(sightModifier({ ...blind, ranged: true }), { value: 0, blocked: true, note: 'Blind: a Ballistic Skill attack fails automatically.' });
    assert.equal(sightModifier({ ...blind, melee: true }).value, -30);
    assert.equal(sightModifier({ ...blind, melee: true, talents: talents('Blind Fighting') }).value, -15);
    assert.equal(sightModifier({ choice: 'dark', melee: false, ranged: true }).value, -20);
});

test('Fear (p. 136): levels 1 to 4 give +0/-10/-20/-30; the table bonus follows the TABLE text ("after the first"): documented conflict with the trait text', () => {
    assert.deepEqual([1, 2, 3, 4].map(fearModifier), [0, -10, -20, -30]);
    assert.deepEqual([1, 2, 3].map(fearTableBonus), [0, 10, 20]);
});

test('Jaded (p. 128): the dialog text names mundane horrors including xenos abominations, no general xenos exception, the GM decides', () => {
    assert.match(JADED_TEXT, /xenos abominations/);
    assert.match(JADED_TEXT, /no general exception/);
    assert.match(JADED_TEXT, /Game Master decides/);
});

test('Soul Bound (p. 138): the extra die replaces exactly one of the two digits, no full re-roll', () => {
    const options = soulBoundOptions(47, 3);
    assert.deepEqual(options.map((o) => o.roll), [47, 37, 43]);
    assert.ok(!options.some((o) => o.roll === 3));
    assert.match(read('src/module/actions/warp-manager.mjs'), /kind === 'perils' && actor && hasSoulBound/);
});

test('Unnatural Characteristic (p. 139): half X, rounded up, as extra degrees - only on a success', () => {
    assert.deepEqual([1, 2, 3, 4].map(unnaturalDegrees), [1, 1, 2, 2]);
    assert.equal(ruleDegreesOf({ success: true, dos: 3, ruleDos: 1 }, { unnatural: 4 }).rule, 3);
    assert.deepEqual(ruleDegreesOf({ success: false, dos: 0 }, { unnatural: 4 }), { success: false, shown: 0, base: 0, bonus: 0, rule: 0 });
});

test('Daemonic (p. 135): only the extra X is dropped against Force, psychic, holy and Daemonic attacks; the normal Toughness Bonus stays', () => {
    assert.equal(daemonicToughness({ tb: 4, x: 3, negated: false }).tb, 7);
    assert.equal(daemonicToughness({ tb: 4, x: 3, negated: true }).tb, 4);
    assert.equal(daemonicNegated({ forceWeapon: true }).negated, true);
    assert.equal(daemonicNegated({ psychic: true }).negated, true);
    assert.equal(daemonicNegated({ sanctified: true }).negated, true);
    assert.equal(daemonicNegated({ attackerDaemonic: true }).negated, true);
    assert.equal(daemonicNegated({}).negated, false);
    // a Force weapon is recognised by its type, whatever the damage type (Energy included)
    assert.match(read('src/module/rolls/damage-data.mjs'), /type \?\? ''\)\.toLowerCase\(\) === 'force'/);
});

test('Machine and Natural Armour (p. 136-137): the higher counts, they do not stack - either spelling', () => {
    assert.equal(traitArmour([{ name: 'Machine', level: 3 }, { name: 'Natural Armor', level: 2 }]), 3);
    assert.equal(traitArmour([{ name: 'Natural Armour', level: 2 }]), 2); // the Mutation "Bestial Hide" grants this spelling
    assert.equal(traitArmour([{ name: 'Natural Armor', level: 4 }, { name: 'Natural Armour', level: 1 }]), 4);
    assert.equal(traitArmour([{ name: 'Machinist', level: 5 }]), 0);
    assert.equal(traitArmour([]), 0);
    assert.match(read('src/module/documents/acolyte.mjs'), /traitArmour\(/);
});

test('Size and movement (p. 134, 136-138): the Size adjustment first, minimum 1; Quadruped doubles, +2 m per COMPLETE pair of legs beyond four; Crawler halves rounding up', () => {
    assert.equal(baseHalfMove(4, 4), 4);
    assert.equal(baseHalfMove(1, 1), 1); // 1 + 1 - 4 = -2: never below 1
    assert.equal(baseHalfMove(0, 4), 1);
    assert.equal(baseHalfMove(3, 6), 5);
    const quad = (level, size = 4, ab = 4) => quadrupedMovement({ agilityBonus: ab, size, level, hasQuadruped: true }).movement.half;
    assert.deepEqual([0, 4, 5, 6, 7, 8].map((l) => quad(l)), [8, 8, 8, 10, 10, 12]);
    assert.equal(quad(4, 6, 3), 2 * 5); // Size 6 first (3 + 2 = 5), then doubled
    assert.equal(quad(4, 1, 1), 2); // minimum 1 before doubling
    // Crawler halves the base movement (rounded up) AFTER the size
    const crawl = crawlerMovement({ half: 5, full: 10, charge: 15, run: 30 }, true).movement;
    assert.equal(crawl.half, 3);
    assert.equal(crawlerMovement({ half: 5 }, false).movement.half, 5);
});

test('Mind Lock (p. 137): Routine (+20) Intelligence test; the GM decides whether an order or a known master is there', () => {
    assert.equal(mindLockTarget(30), 50);
});

test('Frenzy (p. 127): +10 Weapon Skill, Strength, Toughness, Willpower, cumulative; -20 BS, Intelligence, Fellowship but never below 1', () => {
    const m = frenzyModifiers({ totals: { ballisticSkill: 30, intelligence: 12, fellowship: 40 }, rounds: 1 });
    assert.equal(m.weaponSkill, 10);
    assert.equal(m.ballisticSkill, -20);
    assert.equal(m.intelligence, -11); // 12 + (-11) = 1
    assert.equal(frenzyModifiers({ totals: {}, rounds: 3 }).willpower, 30);
});

/* ------------------------------------------------ talents ------------------------------------------------ */

test('Quick Draw (p. 131): free for a Pistol, Basic weapon or one-handed melee weapon; not for Heavy or a two-handed melee weapon; holstering costs a Half Action', () => {
    const w = (o) => ({ isMelee: false, isRanged: false, class: '', specials: [], ...o });
    const cost = (weapon, draw = true) => handlingCost({ draw, quickDraw: true, weapon });
    assert.equal(cost(w({ isRanged: true, class: 'Pistol' })), 0);
    assert.equal(cost(w({ isRanged: true, class: 'Basic' })), 0);
    assert.equal(cost(w({ isRanged: true, class: 'Heavy' })), 1);
    assert.equal(cost(w({ isMelee: true, class: 'Melee' })), 0);
    assert.equal(cost(w({ isMelee: true, class: 'Melee', specials: ['Two-Handed'] })), 1);
    assert.equal(cost(w({ isRanged: true, class: 'Pistol' }), false), 1);
});

test('Rapid Reload (p. 131): reload times are halved ROUNDING DOWN: Full -> Half, Half -> Free, 2 Full -> 1 Full', () => {
    assert.deepEqual(['Full', 'Half', '2 Full', 'Free'].map((t) => reloadCost({ text: t, rapid: true })), [1, 0, 2, 0]);
    assert.deepEqual(['Full', 'Half', '2 Full'].map((t) => reloadCost({ text: t })), [2, 1, 4]);
});

test('Superior Chirurgeon (p. 131): +20 Medicae; First Aid without a Heavy Damage penalty, only -10 for Critical', () => {
    assert.equal(chirurgeonFirstAid({ state: 'heavy', critical: 0 }, { superior: true }).total, 20);
    assert.equal(chirurgeonFirstAid({ state: 'critical', critical: 2 }, { superior: true }).total, 10);
    assert.equal(chirurgeonFirstAid({ state: 'heavy', critical: 0 }, { superior: false }), null);
});

test('Two-Weapon Wielder (p. 132): two one-handed weapons, -20 each (Ambidextrous -10), mixed use needs both specialisations, one charge', () => {
    const melee = { id: 'a', name: 'Sword', isMelee: true, class: 'Melee', specials: [] };
    const pistol = { id: 'b', name: 'Pistol', isRanged: true, class: 'Pistol', specials: [] };
    const twin = { id: 'c', name: 'Sword 2', isMelee: true, class: 'Melee', specials: [] };
    assert.deepEqual(CT.twoWeaponStatus(melee, twin, talents('Two-Weapon Wielder (Melee)')).penalty, -20);
    assert.equal(CT.twoWeaponStatus(melee, pistol, talents('Two-Weapon Wielder (Melee)')).allowed, false);
    assert.equal(CT.twoWeaponStatus(melee, pistol, talents('Two-Weapon Wielder (Melee)', 'Two-Weapon Wielder (Ranged)')).allowed, true);
    assert.equal(CT.twoWeaponStatus(melee, twin, talents('Two-Weapon Wielder (Melee)', 'Ambidextrous')).penalty, -10);
    assert.equal(CT.twoWeaponPlan({ primary: melee, secondary: twin, talents: talents('Two-Weapon Wielder (Melee)'), choice: { enabled: true, primaryAction: 'Standard Attack', secondaryAction: 'Standard Attack' } }).charges, 1);
});

/* ------------------------------------------------ armour, consumables, tools ------------------------------------------------ */

test('Displacer Field (p. 169): three equal dice cost 1 Corruption point IN TOTAL, not per round; unexpected activation costs a round', () => {
    const note = read('src/data/item-effects.yml');
    const entry = note.slice(note.indexOf('armour/Displacer Field:'), note.indexOf('armour/Adepta Sororitas'));
    assert.match(entry, /1 Corruption point in total/);
    assert.match(entry, /not per round/);
    assert.match(entry, /Unexpected activation/);
    assert.match(entry, /solid footing/);
    assert.doesNotMatch(entry, /Corruption per round/);
});

test('Inhaler/Injector (p. 176) holds ONE dose; Desoleum Fungus (p. 172): +1 Fatigue at once and one digit swap in 1d10 rounds', async () => {
    const drugs = await import('../src/module/rules/drug-data.mjs');
    assert.deepEqual(drugs.DRUGS.desoleum.instant, [{ op: 'fatigue', value: 1 }]);
    assert.deepEqual(drugs.DRUGS.desoleum.duration, { dice: '1d10', unit: 'rounds' });
    assert.equal(drugs.DRUGS.desoleum.mods.inversion, true);
    const use = read('src/module/combat/drug-use.mjs');
    assert.match(use, /freeInhalers/);
    assert.match(use, /holds ONE dose/);
    assert.match(use, /busy\.has\(drug\.id\)/);
});

test('Sights (p. 163-165): only one sight per weapon, the Omni-Scope included; other modifications are not affected', async () => {
    const { canInstall } = await import('../src/module/rules/weapon-mod-install.mjs');
    const weapon = { name: 'Lasgun', containerTypes: ['weaponModification'] };
    const can = (mod, installed) => canInstall({ weapon, mod: { type: 'weaponModification', name: mod }, installedNames: installed }).ok;
    assert.equal(can('Telescopic Sight', []), true);
    assert.equal(can('Red-Dot Laser Sight', ['Telescopic Sight']), false);
    assert.equal(can('Omni-Scope', ['Photo Sight']), false);
    assert.equal(can('Telescopic Sight', ['Omni-Scope']), false);
    assert.equal(can('Targeter', ['Telescopic Sight']), true);
    assert.equal(can('Modified Stock', ['Omni-Scope']), true);
});

test('Hrax home world bonus "A Keen Blade" (ticket #6): an option of the attack dialog for melee weapons, +10 Weapon Skill only when ticked', async () => {
    const { homeworldAttackOptions } = await import('../src/module/rules/homeworld-attack.mjs');
    const hrax = { homeWorld: 'Hrax' };
    const off = homeworldAttackOptions({ bio: hrax, weapon: { isMelee: true }, selected: {} });
    assert.equal(off.options.length, 1);
    assert.equal(off.options[0].tick, 'keen-blade');
    assert.equal(off.options[0].checked, false);
    assert.deepEqual(off.attack, {}); // nothing is on by default
    const on = homeworldAttackOptions({ bio: hrax, weapon: { isMelee: true }, selected: { 'keen-blade': true } });
    assert.deepEqual(on.attack, { 'A Keen Blade (Hrax)': 10 });
    assert.equal(on.options[0].checked, true);
    // not for another home world, and not for a ranged weapon
    assert.deepEqual(homeworldAttackOptions({ bio: { homeWorld: 'Kalto' }, weapon: { isMelee: true } }).options, []);
    assert.deepEqual(homeworldAttackOptions({ bio: hrax, weapon: { isMelee: false } }).options, []);
    assert.deepEqual(homeworldAttackOptions(), { options: [], attack: {} });
    // wired into the attack evaluation
    assert.match(read('src/module/rolls/roll-data.mjs'), /homeworldAttackOptions\(\{ bio: actor\.system\?\.bio/);
});

test('Recoil Glove (ticket #7, Core pp. 170-171): a Rare 0.5 kg tool in the tools pack, listed in the market, with the book text and the rule as a note (the one-handed penalty itself is not calculated)', () => {
    const tool = packs('tools/tools.yml').find((d) => d.name === 'Recoil Glove');
    assert.ok(tool);
    assert.equal(tool.type, 'tool');
    assert.equal(tool.data.availability, 'Rare');
    assert.equal(tool.data.weight, 0.5);
    // the text of the Core Rulebook p. 171 as given by the user (three sentences, unchanged)
    assert.match(tool.data.description, /^This heavy gauntlet uses interlocking plates laced with memory wire to stiffen in a protective grip, absorbing the shock from powerful hand weapons\./);
    assert.match(tool.data.description, /can fire a Basic weapon with one hand without the normal -20 penalty, and can wield pistol weapons that normally require two hands in one hand without penalty\./);
    assert.match(tool.data.description, /specialised weapon training is still required to use the weapon properly, without which the Untrained penalty of -20 still applies\.$/);
    const list = JSON.parse(read('src/data/market-list.json'));
    const entry = Object.values(list.items.tools).find((e) => e.name === 'Recoil Glove');
    assert.deepEqual([entry.stage, entry.access], ['rare', 'regular']);
    assert.match(read('src/data/item-prices.yml'), /"Recoil Glove": \{ price: \d+, status: "Vorschlag – prüfen" \}/);
    assert.match(read('src/data/item-effects.yml'), /tools\/Recoil Glove:/);
});

test('T038 Combat Master (target): Double Team adds nothing, the talent rules of the attacker skip it', async () => {
    const { evaluateTalentRules } = await import('../src/module/rules/talent-rules.mjs');
    const base = { talents: [{ base: 'doubleteam', specs: [] }], weapon: { isMelee: true, isRanged: false }, action: 'Standard Attack', bonuses: {}, selected: { 'double-team': true }, fate: 0 };
    assert.equal(evaluateTalentRules({ ...base }).effects.attack['Double Team'], 10);
    const vs = evaluateTalentRules({ ...base, targetCombatMaster: true });
    assert.equal(vs.effects.attack['Double Team'], undefined);
    assert.equal(vs.options.some((o) => o.name === 'Double Team'), false);
    const src = readFileSync(new URL('../src/module/rolls/roll-data.mjs', import.meta.url), 'utf8');
    assert.match(src, /this\.weapon\.isMelee && !this\.combatMasterNote \? gangingUp/);
});

test('T002 Blind Fighting: the rule lifts the sight penalty in melee only (rules side; the ranged attack keeps it)', async () => {
    const { sightModifier } = await import('../src/module/rules/sight.mjs');
    const talents = [{ base: 'blindfighting', specs: [] }];
    for (const choice of ['dim', 'dark', 'smoke']) {
        assert.equal(sightModifier({ choice, melee: true, talents }).value, 0);
        assert.notEqual(sightModifier({ choice, ranged: true, talents }).value, 0);
    }
});

test('T055 Hatred: ONLY the group of the target decides (exact match); no group leaves the box manual', async () => {
    const { hatredMatches, hatredGroupOptions } = await import('../src/module/rules/hatred.mjs');
    const { evaluateTalentRules } = await import('../src/module/rules/talent-rules.mjs');
    assert.equal(hatredMatches('Mutants', 'Mutants'), true);
    assert.equal(hatredMatches('mutants', ' Mutants '), true);
    assert.equal(hatredMatches('Heretics', 'Mutants'), false);
    assert.equal(hatredMatches('Xenos', 'Orks'), false); // no guessing from related words
    assert.equal(hatredMatches('Mutants', ''), false);
    assert.equal(hatredMatches('', ''), false);
    assert.equal(hatredGroupOptions('Mutants').find((o) => o.value === 'Mutants').selected, true);
    assert.equal(hatredGroupOptions('Lizardmen').at(-1).value, 'Lizardmen'); // a value outside the list is kept
    const base = { talents: [{ base: 'hatred', specs: ['mutants'] }], weapon: { isMelee: true, isRanged: false }, action: 'Standard Attack', bonuses: {}, selected: {}, fate: 0 };
    const hit = evaluateTalentRules({ ...base, target: { traits: new Set(), group: 'Mutants' } });
    assert.equal(hit.effects.attack['Hatred (mutants)'], 10);
    assert.equal(hit.options.find((o) => o.tick === 'hatred-group:mutants').auto, true);
    for (const group of ['Heretics', '']) {
        const miss = evaluateTalentRules({ ...base, target: { traits: new Set(), group } });
        assert.equal(miss.effects.attack['Hatred (mutants)'], undefined);
        assert.equal(miss.options.find((o) => o.tick === 'hatred-group:mutants').auto, false);
    }
    assert.equal(evaluateTalentRules({ ...base, selected: { 'hatred-group:mutants': true }, target: { traits: new Set(), group: '' } }).effects.attack['Hatred (mutants)'], 10);
    // the NPC sheet carries the field
    assert.match(readFileSync(new URL('../src/template.json', import.meta.url), 'utf8'), /"hatredGroup": ""/);
    assert.match(readFileSync(new URL('../src/templates/actor/dossier/header.hbs', import.meta.url), 'utf8'), /name="system\.hatredGroup"/);
});

test('Hatred is bought from a list of groups, in advancement and in the creator (no free text)', async () => {
    const { HATRED_GROUPS } = await import('../src/module/rules/hatred.mjs');
    const { TALENT_SPECIALISATIONS } = await import('../src/module/rules/advancement-data.mjs');
    assert.deepEqual(TALENT_SPECIALISATIONS.Hatred, HATRED_GROUPS);
    for (const g of ['Daemons', 'Heretics', 'Mutants']) assert.ok(HATRED_GROUPS.includes(g), g);
    const c = readFileSync(new URL('../src/module/creator/character.mjs', import.meta.url), 'utf8');
    assert.match(c, /picked\.talent === 'Hatred'/);
    assert.match(c, /name === 'Hatred' \? HATRED_GROUPS/);
});
