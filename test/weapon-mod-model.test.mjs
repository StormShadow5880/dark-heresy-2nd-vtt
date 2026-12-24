import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import * as M from '../src/module/rules/weapon-mod-model.mjs';

const data = yaml.load(readFileSync(new URL('../src/data/weapon-mod-effects.yml', import.meta.url), 'utf8'));
const packNames = ['weapon-mods', 'mrg'].flatMap((f) => yaml.loadAll(readFileSync(new URL(`../src/packs/weapon-mods/${f}.yml`, import.meta.url), 'utf8')).filter(Boolean).map((d) => d.name));
const defaults = new Map(Object.entries(data));
const mod = (name, system = { equipped: true }) => ({ name, type: 'weaponModification', system });
const eff = (...names) => M.collect(names.map((n) => mod(n)), defaults);

test('every modification of the compendium has an entry, no entry without a modification, every effect is valid', () => {
    assert.deepEqual(packNames.filter((n) => !Array.isArray(data[n])), []);
    assert.deepEqual(Object.keys(data).filter((n) => !packNames.includes(n)), []);
    for (const [name, list] of Object.entries(data)) {
        assert.ok(list.length > 0, `${name}: an empty list is not allowed (use a manual note)`);
        for (const e of list) assert.deepEqual(M.validate(e), [], `${name}: ${JSON.stringify(e)}`);
    }
});

// What the former hard-coded rules gave (characterisation): the same numbers from the data
test('former attack bonuses stay the same', () => {
    const atk = (names, ctx) => M.bonuses(eff(...names), 'attack', ctx);
    assert.deepEqual(atk(['Red-Dot Laser Sight'], { action: 'Standard Attack', ranged: true }), { 'Red-Dot': 10 });
    assert.deepEqual(atk(['Red-Dot Laser Sight'], { action: 'Standard Attack', ranged: false }), {});
    assert.deepEqual(atk(['Red-Dot Laser Sight'], { action: 'Semi-Auto Burst', ranged: true }), {});
    assert.deepEqual(atk(['Custom Grip'], { action: 'Anything' }), { 'Custom-Grip': 5 });
    assert.deepEqual(atk(['Modified Stock'], { aim: 10 }), { 'Modified-Stock': 2 });
    assert.deepEqual(atk(['Modified Stock'], { aim: 20 }), { 'Modified-Stock': 4 });
    assert.deepEqual(atk(['Modified Stock'], { aim: 0 }), {});
    assert.deepEqual(atk(['Motion Predictor'], { action: 'Full Auto Burst' }), { 'Motion-Predictor': 10 });
    assert.deepEqual(atk(['Motion Predictor'], { action: 'Semi-Auto Burst' }), { 'Motion-Predictor': 10 });
    assert.deepEqual(atk(['Motion Predictor'], { action: 'Standard Attack' }), {});
});

test('former damage, penetration and special changes stay the same; Compact is damage -1 and no penetration change (core p. 162)', () => {
    assert.deepEqual(M.bonuses(eff('Compact'), 'damage'), { compact: -1 });
    assert.deepEqual(M.bonuses(eff('Compact'), 'penetration'), {});
    assert.deepEqual(M.bonuses(eff('Mono'), 'penetration'), { mono: 2 });
    assert.deepEqual(M.removedSpecials(eff('Mono')), ['Primitive']);
});

test('former range rules: Forearm floor(x0.66), Pistol Grip floor(x0.5), in install order; Compact halves', () => {
    assert.equal(M.scaled(eff('Forearm Weapon Mounting'), 'range', 30), 19);
    assert.equal(M.scaled(eff('Pistol Grip'), 'range', 51), 25);
    assert.equal(M.scaled(eff('Forearm Weapon Mounting', 'Pistol Grip'), 'range', 30), 9);
    assert.equal(M.scaled(eff('Compact'), 'range', 101), 50);
    assert.equal(M.scaled([], 'range', 30), 30);
});

test('weight and clip: Compact halves (clip rounded up), Expanded Magazine +half up, Backpack x5, Reinforced +20%', () => {
    assert.equal(M.scaled(eff('Compact'), 'weight', 4), 2);
    assert.equal(M.scaled(eff('Compact'), 'clip', 7), 4);
    assert.equal(M.scaled(eff('Expanded Magazine'), 'clip', 7), 11);
    assert.equal(M.scaled(eff('Backpack Ammo Supply'), 'clip', 6), 30);
    assert.equal(M.scaled(eff('Reinforced'), 'weight', 5), 6);
});

test('the range penalty flag: Telescopic Sight and Omni-Scope while aiming', () => {
    assert.equal(M.hasFlag(eff('Telescopic Sight'), 'ignoreRangePenalty', { aim: 10 }), true);
    assert.equal(M.hasFlag(eff('Telescopic Sight'), 'ignoreRangePenalty', { aim: 0 }), false);
    assert.equal(M.hasFlag(eff('Omni-Scope'), 'ignoreRangePenalty', { aim: 20 }), true);
    assert.equal(M.hasFlag(eff('Custom Grip'), 'ignoreRangePenalty', { aim: 20 }), false);
});

test('only active modifications count; the compendium definition of the name wins over a stale copy; a custom copy keeps its own', () => {
    assert.deepEqual(M.collect([mod('Compact', { equipped: false })], defaults), []);
    const stale = { ...mod('Compact'), system: { equipped: true, effects: [{ op: 'add', target: 'damage', value: -9 }] } };
    assert.deepEqual(M.bonuses(M.collect([stale], defaults), 'damage'), { compact: -1 });
    const custom = { name: 'Compact', type: 'weaponModification', flags: { 'dark-heresy-2nd': { customEffects: true } }, system: { equipped: true, effects: [{ op: 'add', target: 'damage', value: -2, label: 'mine' }] } };
    assert.deepEqual(M.bonuses(M.collect([custom], defaults), 'damage'), { mine: -2 });
    const homebrew = { name: 'Gold Plating', type: 'weaponModification', system: { equipped: true, effects: [{ op: 'add', target: 'attack', value: 3 }] } };
    assert.deepEqual(M.bonuses(M.collect([homebrew], defaults), 'attack'), { 'Gold Plating': 3 });
});

test('manual effects are listed as notes', () => {
    assert.ok(M.notesOf(eff('Silencer')).length === 1);
    assert.match(M.notesOf(eff('Compact'))[0].text, /-20/);
});

test('Fluid Action: +1 degree of success in the Semi-Auto Burst only (core p.163); Targeter reduces a final penalty by 10, never above 0', () => {
    const e = eff('Fluid Action');
    const dos = (action, ranged = true) => Object.values(M.bonuses(e, 'dos', { action, ranged })).reduce((n, v) => n + v, 0);
    assert.equal(dos('Semi-Auto Burst'), 1);
    assert.equal(dos('Swift Attack'), 0);
    assert.equal(dos('Suppressing Fire - Semi'), 0);
    assert.equal(dos('Full Auto Burst'), 0);
    assert.equal(dos('Semi-Auto Burst', false), 0);
    const t = eff('Targeter');
    assert.equal(M.reducePenalty(-30, t, { ranged: true }), -20);
    assert.equal(M.reducePenalty(-5, t, { ranged: true }), 0);
    assert.equal(M.reducePenalty(10, t, { ranged: true }), 10);
    assert.equal(M.reducePenalty(-30, t, { ranged: false }), -30);
    assert.equal(M.reducePenalty(-30, [], { ranged: true }), -30);
});

import * as S from '../src/module/rules/weapon-mod-state.mjs';
const withState = (name, state) => ({ ...mod(name), flags: { 'dark-heresy-2nd': { modState: state } } });

test('special-add: Toxic (2) only while the Tox Dispenser is active; Crippling (2) only while active AND against a Daemonic target', () => {
    assert.deepEqual(M.addedSpecials(M.collect([withState('Tox Dispenser', { active: false, charges: 10 })], defaults)), []);
    assert.deepEqual(M.addedSpecials(M.collect([withState('Tox Dispenser', { active: true, charges: 9 })], defaults)), [{ name: 'Toxic', level: 2 }]);
    const wl = (st) => M.collect([withState('Warpleech Canister', st)], defaults);
    assert.deepEqual(M.addedSpecials(wl({ active: true, charges: 40 }), { targetTraits: ['Daemonic'] }), [{ name: 'Crippling', level: 2 }]);
    assert.deepEqual(M.addedSpecials(wl({ active: true, charges: 40 }), { targetTraits: ['Machine'] }), []);
    assert.deepEqual(M.addedSpecials(wl({ active: true, charges: 40 }), {}), [], 'unknown target: not applied');
    assert.deepEqual(M.addedSpecials(wl({ active: false, charges: 40 }), { targetTraits: ['daemonic'] }), []);
    assert.deepEqual(M.chargesOf(eff('Tox Dispenser')), { max: 10, unit: 'activation' });
    assert.deepEqual(M.chargesOf(eff('Warpleech Canister')), { max: 40, unit: 'round' });
});

test('charges: activation uses one, rounds are spent while active, 0 ends the mode, refunds and refills', () => {
    const tox = { max: 10, unit: 'activation' };
    const wl = { max: 40, unit: 'round' };
    let r = S.activate(S.initial(10), tox);
    assert.deepEqual(r, { ok: true, state: { active: true, charges: 9 } });
    assert.equal(S.activate(r.state, tox).ok, false, 'already active');
    assert.deepEqual(S.deactivate(r.state, tox).state, { active: false, charges: 9 });
    assert.equal(S.activate({ active: false, charges: 0 }, tox).ok, false, 'empty');
    assert.deepEqual(S.spendRounds({ active: true, charges: 9 }, tox, 3).state, { active: true, charges: 9 }, 'activation charges are not per round');
    r = S.activate(S.initial(40), wl);
    assert.deepEqual(r.state, { active: true, charges: 40 }, 'round charges are not used by switching on');
    const s1 = S.spendRounds(r.state, wl, 6);
    assert.deepEqual(s1, { state: { active: true, charges: 34 }, spent: 6 });
    assert.deepEqual(S.refundRounds(s1.state, wl, 6), { active: true, charges: 40 });
    const last = S.spendRounds({ active: true, charges: 3 }, wl, 10);
    assert.deepEqual(last, { state: { active: false, charges: 0 }, spent: 3 }, 'cannot spend more than there is; the mode ends');
    assert.deepEqual(S.spendRounds({ active: false, charges: 40 }, wl, 5).spent, 0, 'inactive: nothing is spent');
    assert.deepEqual(S.refill(wl), { active: false, charges: 40 });
});
