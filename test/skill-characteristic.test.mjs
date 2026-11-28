import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFoundryStubs, makeActor } from './helpers.mjs';

installFoundryStubs();
const sc = await import('../src/module/rules/skill-characteristic.mjs');
const adv = await import('../src/module/rules/advancement.mjs');

const template = JSON.parse(readFileSync(new URL('../src/template.json', import.meta.url), 'utf8'));
const skills = template.Actor.templates.creature.skills;
const chars = [
    { key: 'strength', short: 'S', label: 'Strength', total: 40 },
    { key: 'toughness', short: 'T', label: 'Toughness', total: 50 },
    { key: 'agility', short: 'Ag', label: 'Agility', total: 35 },
    { key: 'intelligence', short: 'Int', label: 'Intelligence', total: 30 },
    { key: 'perception', short: 'Per', label: 'Perception', total: 33 },
    { key: 'willpower', short: 'WP', label: 'Willpower', total: 38 },
    { key: 'fellowship', short: 'Fel', label: 'Fellowship', total: 31 },
];

test('data: the standard is the first listed characteristic and equals the stored default for every skill', () => {
    for (const [key, s] of Object.entries(skills)) {
        assert.equal(sc.standardShort(s), s.characteristic, key);
        assert.equal(sc.overrideShort(s), null, key);
    }
});

test('Athletics: Strength standard, Toughness listed alternative, the rest are GM decisions', () => {
    const c = sc.characteristicChoices(skills.athletics, chars);
    assert.equal(c.standard, 'S');
    assert.equal(c.default, 'S');
    assert.deepEqual(c.options.slice(0, 2).map((o) => [o.short, o.kind]), [['S', 'standard'], ['T', 'listed']]);
    assert.ok(c.options.slice(2).every((o) => o.kind === 'other'));
    assert.equal(c.options.find((o) => o.selected).short, 'S');
});

test('Awareness lists Fellowship and Intelligence, Dodge lists no alternative', () => {
    const a = sc.characteristicChoices(skills.awareness, chars);
    assert.deepEqual(a.options.filter((o) => o.kind === 'listed').map((o) => o.short), ['Fel', 'Int']);
    const d = sc.characteristicChoices(skills.dodge, chars);
    assert.equal(d.options.filter((o) => o.kind === 'listed').length, 0);
    assert.equal(d.options[0].short, 'Ag');
});

test('one roll with Toughness: base = Toughness + the unchanged rank bonus, the next roll is standard again', () => {
    const skill = structuredClone(skills.athletics);
    const rank2 = 10; // Trained
    const first = sc.characteristicChoices(skill, chars);
    assert.equal(sc.baseFor(first.options.find((o) => o.short === 'T').total, rank2), 60);
    assert.equal(sc.baseFor(first.options.find((o) => o.short === 'S').total, rank2), 50);
    // nothing was written to the skill: the next dialog has the standard preselected
    assert.equal(skill.characteristic, 'S');
    assert.equal(sc.characteristicChoices(skill, chars).default, 'S');
});

test('a total with fatigue or an effect is what counts (the total of the actor is passed in)', () => {
    const fatigued = chars.map((c) => (c.short === 'T' ? { ...c, total: 25 } : c));
    const t = sc.characteristicChoices(skills.athletics, fatigued).options.find((o) => o.short === 'T');
    assert.equal(sc.baseFor(t.total, 0), 25);
});

test('an existing stored deviation is a GM override: kept, preselected, marked', () => {
    const skill = { ...skills.athletics, characteristic: 'T' };
    assert.equal(sc.overrideShort(skill), 'T');
    const c = sc.characteristicChoices(skill, chars);
    assert.equal(c.default, 'T');
    assert.equal(c.standard, 'S');
    assert.match(sc.optionText(c.options.find((o) => o.short === 'T')), /GM override/);
    assert.match(sc.choiceNote(c, 'T'), /GM override \(standard S\)/);
    assert.equal(skill.characteristic, 'T', 'never rewritten');
});

test('the chat card names the skill, the characteristic and notes the kind of choice', () => {
    const c = sc.characteristicChoices(skills.athletics, chars);
    assert.equal(sc.rollLabel('Athletics', 'Toughness'), 'Athletics (Toughness)');
    assert.equal(sc.choiceNote(c, 'S'), '');
    assert.match(sc.choiceNote(c, 'T'), /listed alternative, this test only/);
    assert.match(sc.choiceNote(c, 'WP'), /decision of the GM, this test only/);
});

test('aptitudes and XP price do not depend on the characteristic of the skill', () => {
    const a = makeActor({ aptitudes: ['Fieldcraft', 'Strength'] });
    const b = makeActor({ aptitudes: ['Fieldcraft', 'Strength'] });
    b.system.skills.awareness.characteristic = 'Int';
    const qa = adv.skillQuote(a, 'awareness');
    const qb = adv.skillQuote(b, 'awareness');
    assert.deepEqual([qa.cost, qa.matches, qa.advanceable], [qb.cost, qb.matches, qb.advanceable]);
});
