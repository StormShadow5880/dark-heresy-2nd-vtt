import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import yaml from 'js-yaml';
import * as E from '../src/module/rules/item-effects.mjs';
import { itemBonusModifiers } from '../src/module/rules/item-bonuses.mjs';

const data = yaml.load(readFileSync(new URL('../src/data/item-effects.yml', import.meta.url), 'utf8'));
const defaultsOf = () => new Map(Object.entries(data).map(([k, v]) => [k.slice(k.indexOf('/') + 1), v]));
const item = (name) => ({ id: name, name, system: {} });
const names = (pack) => readdirSync(new URL(`../src/packs/${pack}/`, import.meta.url)).filter((f) => f.endsWith('.yml')).flatMap((f) => yaml.loadAll(readFileSync(new URL(`../src/packs/${pack}/${f}`, import.meta.url), 'utf8')).filter(Boolean).map((d) => d.name));
const skills = JSON.parse(readFileSync(new URL('../src/template.json', import.meta.url), 'utf8'));
const findSkills = (o) => (o && typeof o === 'object' ? (o.acrobatics && o.athletics ? o : Object.values(o).map(findSkills).find(Boolean)) : null);
const SK = findSkills(skills);

test('every entry names an existing item of its pack, every effect is valid, skill and speciality keys exist', () => {
    for (const [key, list] of Object.entries(data)) {
        const [pack, ...rest] = key.split('/');
        assert.ok(E.EFFECT_PACKS.includes(pack), `${key}: pack is not in EFFECT_PACKS`);
        assert.ok(names(pack).includes(rest.join('/')), `${key}: no such item`);
        for (const e of list) {
            assert.deepEqual(E.validate(e), [], key);
            for (const s of e.skills ?? []) assert.ok(SK[s], `${key}: unknown skill ${s}`);
            for (const sp of e.specs ?? []) assert.ok(e.skills.some((s) => SK[s].specialities?.[sp]), `${key}: unknown speciality ${sp}`);
        }
    }
});

test('bonuses apply to the right skill, speciality or characteristic only', () => {
    const d = defaultsOf();
    const b = (items, t) => E.testBonuses(items.map(item), d, t);
    assert.equal(b(['Medi-kit'], { skillKey: 'medicae' })[0].modifier, 10);
    assert.deepEqual(b(['Medi-kit'], { skillKey: 'stealth' }), []);
    assert.deepEqual(b(['Multi Compass'], { skillKey: 'navigate', specKey: 'surface' }).map((x) => x.modifier), [20]);
    assert.deepEqual(b(['Multi Compass'], { skillKey: 'navigate', specKey: 'stellar' }), [], 'only Navigation (Surface)');
    assert.deepEqual(b(['Respiratory Filter Implant'], { charKey: 'toughness' }).map((x) => x.modifier), [20]);
    assert.deepEqual(b(['Respiratory Filter Implant'], { skillKey: 'awareness', charKey: 'toughness' }), [], 'a skill test is not a characteristic test');
    assert.deepEqual(b(['Scribe-tines'], { skillKey: 'forbiddenLore', specKey: 'daemonology' }).map((x) => x.modifier), [10]);
    assert.deepEqual(b(['Memorance Implant'], { skillKey: 'trade', specKey: 'armourer' }), []);
    assert.deepEqual(b(['Memorance Implant'], { skillKey: 'trade', specKey: 'loremancer' }).map((x) => x.modifier), [10]);
});

test('without a condition the bonus is pre-ticked, with a condition the player ticks it', () => {
    const d = defaultsOf();
    assert.equal(E.testBonuses([item('Calculus Logi Upgrade')], d, { skillKey: 'logic' })[0].preset, true);
    assert.equal(E.testBonuses([item('Medi-kit')], d, { skillKey: 'medicae' })[0].preset, false);
});

test('a correction of the compendium reaches a stale copy; a custom copy and homebrew keep their own list', () => {
    const d = defaultsOf();
    const stale = { ...item('Medi-kit'), system: { effects: [{ op: 'test-bonus', value: 99, skills: ['medicae'] }] } };
    assert.equal(E.testBonuses([stale], d, { skillKey: 'medicae' })[0].modifier, 10);
    const custom = { ...stale, flags: { 'dark-heresy-2nd': { customEffects: true } } };
    assert.equal(E.testBonuses([custom], d, { skillKey: 'medicae' })[0].modifier, 99);
    const home = { ...item('Gold Kit'), system: { effects: [{ op: 'test-bonus', value: 5, skills: ['medicae'] }] } };
    assert.equal(E.testBonuses([home], d, { skillKey: 'medicae' })[0].modifier, 5);
});

test('the modifiers of ticked data bonuses reach the roll; unticked ones do not', () => {
    const d = defaultsOf();
    const avail = E.testBonuses([item('Medi-kit'), item('Field Suture')], d, { skillKey: 'medicae' });
    assert.deepEqual(itemBonusModifiers([avail[0].id], avail), { 'Medi-kit': 10 });
    assert.deepEqual(itemBonusModifiers([], avail), {});
});

test('worn gear counts only while equipped (Mould Suit, Refractor Field)', () => {
    const d = defaultsOf();
    const worn = { ...item('Mould Suit'), system: { equipped: true } };
    const packed = { ...item('Mould Suit'), system: { equipped: false } };
    assert.deepEqual(E.testBonuses([worn], d, { charKey: 'toughness' }).map((b) => b.modifier).sort(), [10, 40]);
    assert.deepEqual(E.testBonuses([packed], d, { charKey: 'toughness' }), []);
    assert.deepEqual(E.testBonuses([{ ...item('Refractor Field'), system: { equipped: true } }], d, { skillKey: 'stealth' }).map((b) => b.modifier), [-20]);
});

test('cybernetics: craftsmanship decides which bonus applies (Bionic Arm, Senses, Cerebral Implants, Synthmuscle)', () => {
    const d = defaultsOf();
    const at = (name, q) => ({ ...item(name), system: { craftsmanship: q } });
    const mods = (name, q, ctx) => E.testBonuses([at(name, q)], d, ctx).map((b) => b.modifier);
    assert.deepEqual(mods('Bionic Arm', 'Common', { charKey: 'agility' }), []);
    assert.deepEqual(mods('Bionic Arm', 'Poor', { charKey: 'agility' }), []);
    assert.deepEqual(mods('Bionic Arm', 'Good', { charKey: 'agility' }), [10]);
    assert.deepEqual(mods('Bionic Arm', 'Good', { charKey: 'strength' }), []);
    assert.deepEqual(mods('Bionic Arm', 'Best', { charKey: 'strength' }), [10]);
    assert.deepEqual(mods('Bionic Senses', 'Poor', { skillKey: 'awareness' }), [-20]);
    assert.deepEqual(mods('Bionic Senses', 'Best', { skillKey: 'awareness' }), [10]);
    assert.deepEqual(mods('Cerebral Implants', 'Good', { skillKey: 'logic' }), [20]);
    assert.deepEqual(mods('Cerebral Implants', 'Common', { skillKey: 'logic' }), []);
    assert.deepEqual(mods('Synthmuscle', 'Best', { charKey: 'agility' }), [-10]);
    assert.deepEqual(mods('Bionic Respiratory System', 'Poor', { skillKey: 'stealth' }), [-20]);
    assert.deepEqual(mods('Bionic Respiratory System', 'Good', { skillKey: 'stealth' }), []);
    assert.deepEqual(mods('Bionic Respiratory System', 'Poor', { charKey: 'toughness' }), [20]);
});

test('carry-bonus: an item with the effect raises the carrying capacity while owned (the Combat Vest is a container now, no bonus)', () => {
    const d = new Map([['Strong Belt', [{ op: 'carry-bonus', value: 15 }]]]);
    assert.deepEqual(E.carryBonus([{ name: 'Strong Belt', system: {} }, { name: 'Rope', system: {} }], d), { total: 15, from: [{ item: 'Strong Belt', value: 15 }] });
    assert.equal(E.carryBonus([item('Combat Vest')], defaultsOf()).total, 0);
    assert.deepEqual(E.validate({ op: 'carry-bonus', value: 'x' }), ['carry-bonus: value is not a number']);
});
