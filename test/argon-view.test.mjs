import test from 'node:test';
import assert from 'node:assert/strict';
import { portraitStats, characteristicList, skillList, weaponList, psychicPowerList, REACTION_SKILLS } from '../src/module/rules/argon-view.mjs';

test('portrait shows wounds always, fate and fatigue only when the actor has them', () => {
    const s = portraitStats({ wounds: { value: 3, max: 12 }, fate: { value: 0, max: 0 }, fatigue: { value: 1, max: 6 } });
    assert.deepEqual(s.map((x) => x.key), ['wounds', 'fatigue']);
    assert.deepEqual(s[0], { key: 'wounds', value: 3, max: 12 });
    assert.deepEqual(portraitStats({}), []);
});

test('characteristics keep their order and use the total', () => {
    const l = characteristicList({ weaponSkill: { short: 'WS', label: 'Weapon Skill', total: '42' }, strength: { total: 30 } });
    assert.deepEqual(l.map((c) => [c.key, c.short, c.total]), [['weaponSkill', 'WS', 42], ['strength', 'strength', 30]]);
});

test('specialist skills are listed per speciality, sorted by label', () => {
    const l = skillList({
        athletics: { label: 'Athletics', current: 35 },
        commonLore: { label: 'Common Lore', isSpecialist: true, specialities: { imperium: { label: 'Imperium', current: 25 } } },
        trade: { label: 'Trade', isSpecialist: true, specialities: {} },
    });
    assert.deepEqual(l.map((s) => [s.key, s.spec, s.label, s.target]), [
        ['athletics', null, 'Athletics', 35],
        ['commonLore', 'imperium', 'Common Lore: Imperium', 25],
    ]);
});

test('only drawn weapons and all psychic powers become buttons', () => {
    const items = [
        { id: 'a', name: 'Bolter', type: 'weapon', system: { equipped: true } },
        { id: 'b', name: 'Knife', type: 'weapon', system: { equipped: false } },
        { id: 'c', name: 'Smite', type: 'psychicPower', system: {} },
        { id: 'd', name: 'Rope', type: 'gear', system: {} },
    ];
    assert.deepEqual(weaponList(items).map((i) => i.id), ['a']);
    assert.deepEqual(psychicPowerList(items).map((i) => i.id), ['c']);
    assert.deepEqual(REACTION_SKILLS, ['dodge', 'parry']);
});
