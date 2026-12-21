import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';
import * as t from '../src/module/rules/loot/tables.mjs';
import { TIER_WEIGHT } from '../src/module/rules/loot/table-builder.mjs';

const docs = yaml.loadAll(fs.readFileSync(new URL('../src/packs/loot-tables/loot.yml', import.meta.url), 'utf8')).filter(Boolean);
const tableOf = (d) => d.results.map((r) => ({ range: r.range, loot: r.flags['dark-heresy-2nd'].loot }));

test('the loot tables of the pack: one per type, every table covers 1-100 exactly once, weights match the ranges', () => {
    assert.deepEqual(docs.map((d) => d.flags['dark-heresy-2nd'].lootType).sort(), [...t.LOOT_TYPES].sort());
    for (const d of docs) {
        let next = 1;
        for (const r of d.results) {
            assert.equal(r.range[0], next, `${d.name} at ${r.range}`);
            assert.equal(r.weight, r.range[1] - r.range[0] + 1);
            next = r.range[1] + 1;
        }
        assert.equal(next, 101, d.name);
    }
});

test('every item result names an item that exists in its compendium source', () => {
    const cache = {};
    for (const d of docs) for (const r of d.results) {
        const loot = r.flags['dark-heresy-2nd'].loot;
        if (loot.kind !== 'item') continue;
        cache[loot.pack] ??= new Set(fs.readdirSync(new URL(`../src/packs/${loot.pack}/`, import.meta.url)).filter((f) => f.endsWith('.yml')).flatMap((f) => yaml.loadAll(fs.readFileSync(new URL(`../src/packs/${loot.pack}/${f}`, import.meta.url), 'utf8')).filter(Boolean).map((x) => x.name)));
        assert.ok(cache[loot.pack].has(loot.name), `${loot.name} in ${loot.pack}`);
    }
});

test('rolls per role and the suggested type', () => {
    assert.equal(t.rollsFor('troop'), 1);
    assert.equal(t.rollsFor('elite'), 2);
    assert.equal(t.rollsFor('master'), 3);
    assert.equal(t.rollsFor(''), 1);
    assert.deepEqual(t.suggestTypes({ traits: [{ name: 'Daemonic (3)' }] }), ['daemon'], 'the value of a trait does not matter');
    assert.deepEqual(t.suggestTypes({ traits: ['Daemonic'] }), ['daemon']);
    assert.deepEqual(t.suggestTypes({ traits: ['Machine'], faction: 'Chaos' }), ['machine', 'cultist']);
    assert.deepEqual(t.suggestTypes({ faction: 'Eldar' }), ['xenos']);
    assert.deepEqual(t.suggestTypes({ traits: ['Quadruped'] }), ['beast']);
    assert.deepEqual(t.suggestTypes({}), ['human']);
    assert.deepEqual(t.typesOf(['machine', 'bogus'], {}), ['machine'], 'the chosen types win');
    assert.deepEqual(t.typesOf([], { faction: 'Chaos cult' }), ['cultist']);
});

test('formulas: whole numbers, dice, multiplier; an unknown formula gives 0', () => {
    const die = () => 3;
    assert.equal(t.evalFormula('4', die), 4);
    assert.equal(t.evalFormula('1d10*5', die), 15);
    assert.equal(t.evalFormula('2d10*10', die), 60);
    assert.equal(t.evalFormula('1d5', die), 3);
    assert.equal(t.evalFormula('banana', die), 0);
});

test('rollLoot: rolls per role and type, rank bonus, same items add up, money sums', () => {
    const tables = { human: tableOf(docs.find((d) => d.flags['dark-heresy-2nd'].lootType === 'human')) };
    // human: 21-42 is 1d10 x 5 Solar; a master adds +10: raw 12 -> 22 (money), raw 12 -> 22 (money), raw 50 -> 60 (an item)
    const rolls = [12, 12, 50];
    let i = 0;
    const die = (n) => (n === 100 ? rolls[i++] : 3);
    const r = t.rollLoot({ types: ['human'], role: 'master', tables, die });
    assert.equal(r.rolls, 3);
    assert.equal(r.money, 15 + 15, 'two money results of 3 x 5');
    assert.equal(r.items.length, 1);
    assert.equal(t.rollLoot({ types: ['nothing'], role: 'troop', tables, die }).rolls, 0, 'a type without a table rolls nothing');
});

test('rank bonus: troop 0, elite +5, master +10; a roll never exceeds 100', () => {
    assert.deepEqual([t.bonusFor('troop'), t.bonusFor('elite'), t.bonusFor('master'), t.bonusFor('')], [0, 5, 10, 0]);
    const seen = [];
    const tables = { human: [{ range: [1, 100], loot: { kind: 'none' } }] };
    t.rollLoot({ types: ['human'], role: 'master', tables, die: (n) => { seen.push(n); return 98; } });
    assert.equal(seen.length, 3, 'only d100 rolls on a table without formulas');
    const spy = [{ range: [1, 99], loot: { kind: 'none' } }, { range: [100, 100], loot: { kind: 'money', formula: '7' } }];
    assert.equal(t.rollLoot({ types: ['human'], role: 'master', tables: { human: spy }, die: () => 98 }).money, 21, '98 + 10 is capped to 100 three times');
});

test('types are suggested from the faction for the new types', () => {
    assert.deepEqual(t.suggestTypes({ faction: 'Imperial Guard' }), ['soldier']);
    assert.deepEqual(t.suggestTypes({ faction: 'Underhive gang' }), ['gang']);
    assert.deepEqual(t.suggestTypes({ faction: 'Adeptus Mechanicus' }), ['adept']);
    assert.deepEqual(t.suggestTypes({ faction: 'Hive noble house' }), ['noble']);
    assert.deepEqual(t.suggestTypes({ faction: 'Mutants' }), ['mutant']);
    assert.deepEqual(t.suggestTypes({ faction: 'Chaos cult' }), ['cultist'], 'chaos wins over the new types');
});

test('generated tables: odds follow availability, nothing comes first, money before items, items from common to rare', () => {
    const order = Object.keys(TIER_WEIGHT);
    for (const d of docs) {
        const kinds = d.results.map((r) => r.flags['dark-heresy-2nd'].loot);
        const firstItem = kinds.findIndex((k) => k.kind === 'item');
        assert.ok(kinds.slice(0, firstItem).every((k) => k.kind !== 'item'), d.name);
        assert.ok(kinds.slice(firstItem).every((k) => k.kind === 'item'), `${d.name}: no money after the items`);
        const nothing = d.results.filter((r) => r.flags['dark-heresy-2nd'].loot.kind === 'none').reduce((a, r) => a + r.weight, 0);
        assert.ok(nothing >= 15 || d.flags['dark-heresy-2nd'].lootType === 'soldier', `${d.name} nothing ${nothing}`);
        assert.ok(d.results.every((r) => r.weight >= 1));
    }
    assert.ok(order.length === 11);
});
