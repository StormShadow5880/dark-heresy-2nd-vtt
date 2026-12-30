import test from 'node:test';
import assert from 'node:assert/strict';
import { namedTalents, talentTestOffers, banefulOffers, talentCharAlternatives, requisitionBase } from '../src/module/rules/test-offers.mjs';
import { characteristicChoices, optionText, choiceNote } from '../src/module/rules/skill-characteristic.mjs';

const t = (...names) => namedTalents(names.map((name) => ({ type: 'talent', name })));
const sum = (offers) => offers.map((o) => `${o.item}:${o.modifier}`);

test('Peer: +10 on social tests with the group, ticked by hand; no offer on other tests', () => {
    const offers = talentTestOffers({ talents: t('Peer (Adeptus Mechanicus)'), skillKey: 'charm' });
    assert.deepEqual(sum(offers), ['Peer (Adeptus Mechanicus):10']);
    assert.equal(offers[0].preset, false);
    assert.match(offers[0].condition, /Adeptus Mechanicus/);
    assert.deepEqual(talentTestOffers({ talents: t('Peer (A)'), skillKey: 'awareness' }), []);
    assert.deepEqual(sum(talentTestOffers({ talents: t('Peer (A)'), charKey: 'fellowship' })), ['Peer (A):10']);
});

test('Enemy: -10 per Enemy talent of the group, other groups are separate', () => {
    assert.deepEqual(sum(talentTestOffers({ talents: t('Enemy (A)'), skillKey: 'deceive' })), ['Enemy (A):-10']);
    assert.deepEqual(sum(talentTestOffers({ talents: t('Enemy (A)', 'Enemy (A)', 'Enemy (B)'), skillKey: 'deceive' })), ['Enemy (A) (rank 2):-20', 'Enemy (B):-10']);
});

test('Resistance (Fear): +10 only on the Willpower test to resist, never a general Willpower bonus on a skill', () => {
    assert.deepEqual(sum(talentTestOffers({ talents: t('Resistance (Fear)'), charKey: 'willpower' })), ['Resistance (Fear):10']);
    assert.deepEqual(talentTestOffers({ talents: t('Resistance (Fear)'), charKey: 'toughness' }), []);
    assert.deepEqual(sum(talentTestOffers({ talents: t('Resistance (Poisons)'), charKey: 'toughness' })), ['Resistance (Poisons):10']);
    assert.deepEqual(talentTestOffers({ talents: t('Resistance (Fear)'), skillKey: 'awareness', charKey: 'willpower' }), []);
});

test('Bastion of Iron Will: +15 on the Willpower defence offer only', () => {
    assert.deepEqual(sum(talentTestOffers({ talents: t('Bastion of Iron Will'), charKey: 'willpower' })), ['Bastion of Iron Will:15']);
    assert.deepEqual(talentTestOffers({ talents: t('Bastion of Iron Will'), charKey: 'agility' }), []);
});

test('Baneful Presence (5): -10 inside 5 m, nothing at 6 m, only a Willpower test', () => {
    const creatures = [{ name: 'Thing', x: 5, distance: 4 }];
    assert.deepEqual(sum(banefulOffers({ creatures, charKey: 'willpower' })), ['Baneful Presence (Thing):-10']);
    assert.deepEqual(banefulOffers({ creatures: [{ name: 'Thing', x: 5, distance: 6 }], charKey: 'willpower' }), []);
    assert.deepEqual(banefulOffers({ creatures, charKey: 'agility' }), []);
    assert.deepEqual(banefulOffers({ creatures, skillKey: 'charm', charKey: 'willpower' }), []);
});

test('Face in a Crowd: Fellowship is named as the alternative of Stealth only; Contact Network takes Fellowship for Requisition', () => {
    assert.deepEqual(talentCharAlternatives({ talents: t('Face in a Crowd'), skillKey: 'stealth' }), { Fel: 'Face in a Crowd (shadowing)' });
    assert.deepEqual(talentCharAlternatives({ talents: t('Face in a Crowd'), skillKey: 'awareness' }), {});
    const all = [{ key: 'agility', short: 'Ag', label: 'Agility', total: 30 }, { key: 'perception', short: 'Per', label: 'Perception', total: 35 }, { key: 'fellowship', short: 'Fel', label: 'Fellowship', total: 50 }];
    const choice = characteristicChoices({ characteristics: ['Ag', 'Per'] }, all, { Fel: 'Face in a Crowd (shadowing)' });
    const fel = choice.options.find((o) => o.short === 'Fel');
    assert.equal(fel.kind, 'talent');
    assert.match(optionText(fel), /Face in a Crowd/);
    assert.match(choiceNote(choice, 'Fel'), /Face in a Crowd/);
    assert.deepEqual(requisitionBase({ talents: t('Contact Network'), influence: 30, fellowship: 50 }).value, 50);
    assert.deepEqual(requisitionBase({ talents: t(), influence: 30, fellowship: 50 }).value, 30);
    assert.deepEqual(requisitionBase({ talents: t('Contact Network'), influence: 60, fellowship: 50 }).value, 60);
});
