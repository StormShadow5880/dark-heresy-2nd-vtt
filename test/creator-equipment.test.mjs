import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './creator-helpers.mjs';
import { itemsForLine, mergeEquipment, needsOwnItem } from '../src/module/rules/creator-equipment.mjs';

const { env } = setup();
const data = await import('../src/module/creator/data.mjs');
const rules = await import('../src/module/creator/rules.mjs');
const ch = await import('../src/module/creator/character.mjs');
const dr = await import('../src/module/creator/draft.mjs');
const fin = await import('../src/module/creator/finalize.mjs');

const placeholder = { name: 'X', type: 'gear', system: {} };

test('quantity 1 and 3 of a stackable item: the name stays, the quantity field carries the amount', () => {
    const gear = { name: 'Lho-Sticks', type: 'consumable', system: { weight: 0.1 } };
    const one = itemsForLine({ name: 'Lho-Sticks', quantity: 1 }, gear, placeholder);
    const three = itemsForLine({ name: 'Lho-Sticks', quantity: 3 }, gear, placeholder);
    assert.deepEqual([one.length, one[0].name, one[0].system.quantity], [1, 'Lho-Sticks', 1]);
    assert.deepEqual([three.length, three[0].name, three[0].system.quantity], [1, 'Lho-Sticks', 3]);
    assert.equal(three[0].system.weight, 0.1);
});

test('several lines of the same stackable item are added up', () => {
    const merged = mergeEquipment([{ name: 'Rope', quantity: 2 }, { name: 'Magnoculars', quantity: 1 }, { name: 'rope', quantity: 1 }]);
    assert.deepEqual(merged.map((m) => [m.name, m.quantity]), [['Rope', 3], ['Magnoculars', 1]]);
});

test('weapons and anything with nested items are separate instances, each with its own state', () => {
    const lasgun = { name: 'Lasgun', type: 'weapon', system: { clip: { value: 60, max: 60 } } };
    const two = itemsForLine({ name: 'Lasgun', quantity: 2 }, lasgun, placeholder);
    assert.equal(two.length, 2);
    assert.deepEqual(two.map((w) => w.system.quantity), [1, 1]);
    two[0].system.clip.value = 3;
    assert.equal(two[1].system.clip.value, 60, 'the clip of one weapon is independent of the other');
    assert.equal(lasgun.system.clip.value, 60, 'the compendium data is not touched');
    const kit = { name: 'Kit', type: 'gear', flags: { 'dark-heresy-2nd': { nested: [{ _id: 'a', name: 'Part', type: 'gear' }] } }, system: {} };
    assert.equal(needsOwnItem(kit), true);
    assert.equal(itemsForLine({ name: 'Kit', quantity: 2 }, kit, placeholder).length, 2);
});

test('an unknown item becomes a placeholder with the quantity', () => {
    const [p] = itemsForLine({ name: 'Mystery', quantity: 3 }, null, { name: 'Mystery', type: 'gear', system: {} });
    assert.deepEqual([p.name, p.system.quantity], ['Mystery', 3]);
});

function guardDraft() {
    const d = ch.newDraft();
    dr.setHomeWorld(d, 'homeworld.feral-world');
    dr.setBackground(d, 'background.imperial-guard');
    dr.setRole(d, 'role.warrior');
    const home = data.HOMEWORLDS[0];
    for (const k of data.CHARACTERISTIC_KEYS) dr.setCharacteristicRoll(d, k, rules.characteristicKind(home, k) === 'normal' ? [5, 6] : [5, 6, 2]);
    Object.assign(d.choices, { 'bg-apt': 'Fieldcraft', 'bg-skill-4': '0', 'role-talent': '0', 'eq-eq-1': '0' });
    d.wounds.roll = 4;
    d.fate.roll = 1;
    d.divination.roll = 60;
    d.biography = { name: 'Aurelian Voss', gender: 'M', age: '30', appearance: 'Tall', personality: 'Stern', history: 'x' };
    return d;
}

test('the character data holds the quantity of Lho-Sticks (12) in the quantity field and no "(×n)" names', async () => {
    const known = { 'equipment:lho-sticks': { name: 'Lho-Sticks', type: 'consumable', system: {} } };
    const resolve = async (kind, name) => known[`${kind}:${fin.normalizeName(name)}`] ?? null;
    const { data: actor } = await fin.buildCharacterData(guardDraft(), env, resolve);
    const sticks = actor.items.filter((i) => i.name === 'Lho-Sticks');
    assert.equal(sticks.length, 1);
    assert.equal(sticks[0].system.quantity, 12);
    assert.ok(!actor.items.some((i) => /×\d/.test(i.name)));
    // starting equipment is free: no Solar is booked for it
    assert.ok(!actor.flags['dark-heresy-2nd'].solarLog);
    assert.equal(actor.system.solar, 0);
});

test('finishing the same draft twice creates one character', async () => {
    let created = 0;
    globalThis.Actor = {
        create: async (d) => {
            created++;
            return { name: d.name, items: { size: d.items.length }, system: { characteristics: Object.fromEntries(data.CHARACTERISTIC_KEYS.map((k) => [k, { base: 30 }])) }, delete: async () => {} };
        },
    };
    const d = guardDraft();
    const resolve = async () => null;
    const [a, b] = await Promise.all([fin.finalizeCharacter(d, env, resolve), fin.finalizeCharacter(d, env, resolve)]);
    assert.equal(created, 1);
    assert.equal(a.actor, b.actor);
    delete globalThis.Actor;
});
