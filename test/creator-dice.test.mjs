import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup } from './creator-helpers.mjs';

const { env } = setup();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const data = await import('../src/module/creator/data.mjs');
const rules = await import('../src/module/creator/rules.mjs');
const ch = await import('../src/module/creator/character.mjs');
const dr = await import('../src/module/creator/draft.mjs');

const NINE = data.CHARACTERISTIC_KEYS.filter((k) => k !== 'influence');
const hwOf = (name) => data.HOMEWORLDS.find((h) => h.name === name);

/** Feral World: Strength and Toughness positive, Influence negative */
function draftOn(name = 'Feral World', dice = null) {
    const d = ch.newDraft();
    dr.setHomeWorld(d, hwOf(name).id);
    data.CHARACTERISTIC_KEYS.forEach((k, i) => dr.setCharacteristicRoll(d, k, dice?.[k] ?? [1 + (i % 10), 1 + ((i * 3) % 10)]));
    return d;
}
const totals = (d) => ch.computeCharacter(d, env).characteristics;
const sumDice = (d) => Object.values(d.characteristics.rolls).map((r) => r.dice[0] + r.dice[1]).sort((a, b) => a - b);
const lang = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/lang/${l}.json`), 'utf8')).DH2.Creator;

test('house rule: all characteristics are 20 + 2d10 + home world modifier (+5 / 0 / -5), ranges 27-45, 22-40, 17-35', () => {
    const feral = hwOf('Feral World');
    for (const [kind, lo, hi, mod] of [['positive', 27, 45, 5], ['normal', 22, 40, 0], ['negative', 17, 35, -5]]) {
        assert.equal(rules.homeworldModifier(kind), mod);
        assert.equal(rules.characteristicFromTwoDice([1, 1], kind).value, lo);
        assert.equal(rules.characteristicFromTwoDice([10, 10], kind).value, hi);
    }
    const d = draftOn('Feral World', Object.fromEntries(data.CHARACTERISTIC_KEYS.map((k) => [k, [5, 6]])));
    const t = totals(d);
    assert.equal(t.strength, 36);
    assert.equal(t.toughness, 36);
    assert.equal(t.influence, 26);
    assert.equal(t.agility, 31);
    assert.equal(rules.characteristicKind(feral, 'strength'), 'positive');
    assert.equal(rules.characteristicFromTwoDice([5, 6], 'normal', 25).value, 36, 'veteran base 25');
});

test('the 3d10 method is gone from the house rule: always 2d10, only exactly two dice are accepted', () => {
    for (const kind of ['normal', 'positive', 'negative']) assert.equal(rules.characteristicFormula(kind), '2d10');
    assert.throws(() => rules.characteristicFromTwoDice([8, 5, 3], 'positive'));
    assert.throws(() => rules.characteristicFromTwoDice([0, 5], 'normal'));
    assert.throws(() => rules.characteristicFromTwoDice([11, 5], 'normal'));
    const d = ch.newDraft();
    dr.setHomeWorld(d, hwOf('Feral World').id);
    d.characteristics.rolls.strength = { dice: [8, 5, 3] };
    const s = ch.computeCharacter(d, env);
    assert.equal(s.characteristics.strength, undefined, 'three dice give no value');
    assert.ok(s.warnings.some((w) => /invalid dice/.test(w)));
});

test('swapping moves only the dice: the +5 / -5 and everything else stay with the characteristic (spec example)', () => {
    const d = draftOn('Feral World', { ...Object.fromEntries(data.CHARACTERISTIC_KEYS.map((k) => [k, [5, 5]])), strength: [4, 4], weaponSkill: [8, 9] });
    // Strength positive: 20 + 8 + 5 = 33; Weapon Skill neutral: 20 + 17 = 37
    assert.equal(totals(d).strength, 33);
    assert.equal(totals(d).weaponSkill, 37);
    assert.equal(dr.swapCharacteristics(d, 'strength', 'weaponSkill'), true);
    assert.equal(totals(d).strength, 20 + 17 + 5);
    assert.equal(totals(d).weaponSkill, 20 + 8);
    // a swap between a positive and a negative characteristic is allowed and keeps both modifiers
    assert.equal(dr.swapCharacteristics(d, 'strength', 'agility'), true);
    assert.equal(ch.computeCharacter(d, env).rows.strength.modifier, 5);
});

test('unlimited swaps: every result stays exactly once, the sum of all totals never changes', () => {
    const d = draftOn('Hive World');
    const before = sumDice(d);
    const sumBefore = Object.values(totals(d)).reduce((a, b) => a + b, 0);
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 500; i++) {
        const a = NINE[Math.floor(rnd() * 9)];
        const b = NINE[Math.floor(rnd() * 9)];
        const ok = dr.swapCharacteristics(d, a, b);
        assert.equal(ok, a !== b);
        const { map, problems } = rules.resolveAssignment(d.characteristics.rolls, d.characteristics.assign);
        assert.deepEqual(problems, []);
        assert.equal(new Set(Object.values(map).filter(Boolean)).size, 10, 'each result once');
    }
    assert.deepEqual(sumDice(d), before, 'the dice themselves never change');
    assert.equal(Object.values(totals(d)).reduce((a, b) => a + b, 0), sumBefore);
    assert.equal(d.characteristics.rerollUsed, null, 'swapping uses no re-roll');
});

test('swap limits: not for a characteristic without a result, not in a legacy draft', () => {
    const d = ch.newDraft();
    dr.setHomeWorld(d, hwOf('Feral World').id);
    dr.setCharacteristicRoll(d, 'strength', [3, 4]);
    assert.equal(dr.swapCharacteristics(d, 'strength', 'agility'), false, 'agility is not rolled yet');
    dr.setCharacteristicRoll(d, 'agility', [5, 6]);
    dr.setCharacteristicRoll(d, 'influence', [5, 6]);
    // Influence is a characteristic like the others: its dice move too, the home world modifiers stay where they are
    assert.equal(dr.swapCharacteristics(d, 'strength', 'influence'), true);
    assert.equal(dr.swapCharacteristics(d, 'strength', 'influence'), true, 'and back');
    assert.equal(dr.swapCharacteristics(d, 'strength', 'strength'), false);
    assert.equal(dr.swapCharacteristics(d, 'strength', 'nonsense'), false);
    d.characteristics.rule = 'legacy';
    assert.equal(dr.swapCharacteristics(d, 'strength', 'agility'), false);
});

test('re-roll and reset: the one re-roll stays used, a re-rolled die stays re-rolled, reset restores the assignment', () => {
    const d = draftOn('Feral World');
    dr.swapCharacteristics(d, 'strength', 'weaponSkill');
    const used = dr.currentResultId(d, 'strength');
    assert.equal(used, 'weaponSkill', 'strength uses the result that was rolled for weapon skill');
    assert.equal(dr.rerollCharacteristic(d, 'strength', [10, 10]), true);
    assert.equal(d.characteristics.rerollUsed, 'weaponSkill');
    assert.deepEqual(d.characteristics.rolls.weaponSkill.dice, [10, 10]);
    assert.equal(dr.rerollCharacteristic(d, 'agility', [1, 1]), false, 'only one re-roll for the whole generation');
    dr.swapCharacteristics(d, 'agility', 'perception');
    assert.equal(dr.resetAssignment(d), true);
    assert.deepEqual(d.characteristics.assign, {});
    assert.equal(d.characteristics.rerollUsed, 'weaponSkill', 'a used re-roll stays used after a reset');
    assert.deepEqual(d.characteristics.rolls.weaponSkill.dice, [10, 10], 'the accepted re-roll is part of the original distribution');
    assert.equal(totals(d).weaponSkill, 40);
    assert.equal(dr.resetAssignment(d), false, 'nothing to reset');
});

test('changing the home world rolls nothing and removes nothing: only the modifiers of the totals change', () => {
    const d = draftOn('Feral World');
    dr.swapCharacteristics(d, 'strength', 'agility');
    const rolls = structuredClone(d.characteristics.rolls);
    const assign = structuredClone(d.characteristics.assign);
    const feral = totals(d);
    dr.setHomeWorld(d, hwOf('Hive World').id);
    assert.deepEqual(d.characteristics.rolls, rolls);
    assert.deepEqual(d.characteristics.assign, assign);
    const hive = totals(d);
    assert.equal(hive.strength, feral.strength - 5, 'strength is not positive on a hive world');
    assert.equal(hive.agility, feral.agility + 5, 'agility is positive on a hive world');
    assert.equal(Object.keys(d.characteristics.rolls).length, 10);
});

test('home world modifiers are never applied twice (recomputing, saving and reloading give the same totals)', () => {
    const d = draftOn('Forge World');
    const once = totals(d);
    assert.deepEqual(totals(d), once);
    const reloaded = dr.upgradeDraft(JSON.parse(JSON.stringify(d)));
    assert.deepEqual(totals(reloaded), once);
    const s = ch.computeCharacter(d, env);
    for (const k of data.CHARACTERISTIC_KEYS) {
        const r = s.rows[k];
        assert.equal(s.characteristics[k], r.base + r.dice[0] + r.dice[1] + rules.homeworldModifier(s.kinds[k]));
    }
});

test('persistence: the distribution survives closing and reopening (JSON round trip)', () => {
    const d = draftOn('Highborn');
    dr.swapCharacteristics(d, 'weaponSkill', 'willpower');
    dr.swapCharacteristics(d, 'strength', 'agility');
    const stored = JSON.parse(JSON.stringify(d));
    assert.deepEqual(totals(dr.upgradeDraft(stored)), totals(d));
    assert.deepEqual(dr.upgradeDraft(stored).characteristics.assign, d.characteristics.assign);
});

test('a damaged assignment falls back to the original one and never loses or doubles a die', () => {
    const d = draftOn('Feral World');
    d.characteristics.assign = { strength: 'agility', agility: 'agility' };
    const { map, problems } = rules.resolveAssignment(d.characteristics.rolls, d.characteristics.assign);
    assert.ok(problems.length);
    assert.equal(new Set(Object.values(map)).size, 10);
    const s = ch.computeCharacter(d, env);
    assert.ok(s.warnings.some((w) => /Dice distribution/.test(w)));
    assert.equal(s.characteristics.strength, 20 + d.characteristics.rolls.strength.dice[0] + d.characteristics.rolls.strength.dice[1] + 5);
});

test('dependent values follow every swap (willpower rule of the psyker path, wounds from the characteristics)', () => {
    const d = draftOn('Feral World', { ...Object.fromEntries(data.CHARACTERISTIC_KEYS.map((k) => [k, [1, 1]])), strength: [10, 10], willpower: [2, 2] });
    dr.setBackground(d, 'background.adeptus-astra-telepathica');
    dr.setRole(d, 'role.mystic');
    const low = ch.computeCharacter(d, env);
    assert.ok(low.warnings.some((w) => /Willpower 40/.test(w)), 'willpower 24 is too low for the psyker path');
    dr.swapCharacteristics(d, 'strength', 'willpower');
    const high = ch.computeCharacter(d, env);
    assert.equal(high.characteristics.willpower, 40);
    assert.ok(!high.warnings.some((w) => /Willpower 40/.test(w)));
    assert.notEqual(high.characteristics.strength, low.characteristics.strength);
});

test('point buy is unchanged: bases 30 / 25 / 20, 60 points, maximum 40', () => {
    assert.equal(rules.pointBuyBase('positive'), 30);
    assert.equal(rules.pointBuyBase('normal'), 25);
    assert.equal(rules.pointBuyBase('negative'), 20);
    assert.deepEqual([data.POINT_BUY.points, data.POINT_BUY.max], [60, 40]);
    const d = ch.newDraft();
    dr.setHomeWorld(d, hwOf('Feral World').id);
    d.characteristics.method = 'pointbuy';
    const s = ch.computeCharacter(d, env);
    assert.equal(s.characteristics.strength, 30);
    assert.equal(s.characteristics.agility, 25);
    assert.equal(s.characteristics.influence, 20);
});

test('switching between point buy and dice gives no new dice and no new re-roll', () => {
    const d = draftOn('Feral World');
    dr.rerollCharacteristic(d, 'agility', [2, 2]);
    const rolls = structuredClone(d.characteristics.rolls);
    d.characteristics.method = 'pointbuy';
    ch.computeCharacter(d, env);
    d.characteristics.method = 'roll';
    assert.deepEqual(d.characteristics.rolls, rolls);
    assert.equal(d.characteristics.rerollUsed, 'agility');
    assert.equal(dr.setCharacteristicRoll(d, 'agility', [9, 9]), false, 'a die that exists cannot be rolled again');
});

test('a draft saved with the old 3d10 method keeps its dice and its values; nothing changes silently', () => {
    const old = ch.newDraft();
    delete old.characteristics.rule;
    delete old.characteristics.assign;
    dr.setHomeWorld(old, hwOf('Feral World').id);
    old.characteristics.rolls = { strength: { dice: [8, 5, 3] }, agility: { dice: [4, 5] }, toughness: { dice: [1, 9, 7], previous: [2, 2, 2] } };
    old.characteristics.rerollUsed = 'toughness';
    const before = ch.computeCharacter(old, env).characteristics;
    const up = dr.upgradeDraft(structuredClone(old));
    assert.equal(up.characteristics.rule, 'legacy');
    assert.deepEqual(up.characteristics.rolls, old.characteristics.rolls);
    assert.deepEqual(ch.computeCharacter(up, env).characteristics, before);
    assert.equal(before.strength, 33, 'best two of 8,5,3 on 20');
    assert.equal(rules.characteristicFormula('positive', 'legacy'), '3d10');
    // a draft without any dice simply starts under the house rule
    const empty = ch.newDraft();
    delete empty.characteristics.rule;
    assert.equal(dr.upgradeDraft(empty).characteristics.rule, 'two-d10');
});

test('adopting the house rule is explicit: the old dice are discarded, a used re-roll stays used', () => {
    const old = ch.newDraft();
    old.characteristics.rule = 'legacy';
    old.characteristics.rolls = { strength: { dice: [8, 5, 3] } };
    old.characteristics.rerollUsed = 'strength';
    assert.equal(dr.adoptHouseRule(old), true);
    assert.equal(old.characteristics.rule, 'two-d10');
    assert.deepEqual(old.characteristics.rolls, {});
    assert.ok(old.characteristics.rerollUsed, 'the used re-roll is not given back');
    assert.equal(dr.adoptHouseRule(old), false, 'a house rule draft has nothing to adopt');
});

test('guide, rules texts and localisation: the new rule is described in German and English, no 3d10 wording is left in the creator', () => {
    for (const l of ['de', 'en']) {
        const c = lang(l);
        for (const k of ['Hint', 'Tip', 'Reset', 'Base', 'Roll', 'Home', 'Total', 'LegacyNote', 'Adopt', 'AdoptTitle', 'AdoptConfirm']) assert.equal(typeof c.Dice[k], 'string', `${l} Dice.${k}`);
        const s = c.Guide.Steps.characteristics;
        for (const k of ['SwapTitle', 'Swap1', 'Swap2', 'Swap3', 'Swap4']) assert.equal(typeof s[k], 'string', `${l} ${k}`);
        assert.doesNotMatch(JSON.stringify(c.Guide.Steps.homeworld), /3W10|three d10|drei W10|Vorteil|advantage/);
    }
    assert.equal(lang('de').Dice.Hint, 'Wähle eine zweite Charakteristik aus, um die Würfelergebnisse zu tauschen.');
    assert.equal(lang('de').Guide.Steps.characteristics.SwapTitle, 'Attributswerte frei verteilen');
    const wizard = fs.readFileSync(path.join(ROOT, 'src/module/creator/wizard.mjs'), 'utf8');
    assert.doesNotMatch(wizard.replace(/LEGACY_KIND_TEXT[^\n]*\n/, ''), /KIND_TEXT\[kind\]\b(?!\s*:)/, 'the house rule path does not use the 3d10 labels');
});

test('finished characters and the character data are not touched by the creator draft fields', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/module/creator/draft.mjs'), 'utf8');
    assert.doesNotMatch(src, /\bgame\.|Actor|updateSource|\.update\(/, 'the draft operations never touch documents');
    const d = draftOn('Feral World');
    dr.swapCharacteristics(d, 'strength', 'agility');
    // the final base values are plain numbers from the computed state: no swap field reaches the actor
    const built = ch.computeCharacter(d, env).characteristics;
    for (const v of Object.values(built)) assert.equal(typeof v, 'number');
});
