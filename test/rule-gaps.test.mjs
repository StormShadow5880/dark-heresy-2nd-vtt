import test from 'node:test';
import assert from 'node:assert/strict';
import { assassinStrikeStatus, chirurgeonFirstAid, conditionResist, gapOffers, immuneToMind, retryOffer } from '../src/module/rules/rule-gaps.mjs';
import { firstAidModifiers } from '../src/module/rules/healing.mjs';
import { namedTalents, talentTestOffers } from '../src/module/rules/test-offers.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';
import { actionAvailability, TWO_WEAPON_ACTIONS } from '../src/module/rules/combat-talents.mjs';
import { allCombatActions } from '../src/module/rules/combat-actions.mjs';

const items = (...names) => names.map((name) => ({ type: 'talent', name }));
const nt = (...names) => namedTalents(items(...names));
const t = (...names) => talentsOf(items(...names));

test('Catfall, Coordinated Interrogation and Superior Chirurgeon are ticked offers on their own skill only', () => {
    assert.deepEqual(gapOffers({ talents: nt('Catfall'), skillKey: 'acrobatics' }).map((o) => o.modifier), [20]);
    assert.equal(gapOffers({ talents: nt('Catfall'), skillKey: 'athletics' }).length, 0);
    assert.deepEqual(gapOffers({ talents: nt('Coordinated Interrogation'), skillKey: 'interrogation' }).map((o) => o.modifier), [10, 5]);
    assert.deepEqual(gapOffers({ talents: nt('Superior Chirurgeon'), skillKey: 'medicae' }).map((o) => o.modifier), [20]);
    assert.equal(gapOffers({ talents: nt(), skillKey: 'medicae' }).length, 0);
    // they arrive in the dialog through talentTestOffers
    assert.equal(talentTestOffers({ talents: nt('Catfall'), skillKey: 'acrobatics' }).length, 1);
});

test('Keen Intuition: one retry at -10 after a failed Awareness test; Clues from the Crowds once per day', () => {
    const keen = retryOffer({ talents: nt('Keen Intuition'), skillKey: 'awareness', success: false });
    assert.deepEqual([keen.id, keen.modifier], ['keen-intuition', -10]);
    assert.equal(retryOffer({ talents: nt('Keen Intuition'), skillKey: 'awareness', success: true }), null);
    assert.equal(retryOffer({ talents: nt('Keen Intuition'), skillKey: 'awareness', success: false, retried: true }), null);
    assert.equal(retryOffer({ talents: nt('Keen Intuition'), skillKey: 'logic', success: false }), null);
    const clues = (usedAt, now) => retryOffer({ talents: nt('Clues from the Crowds'), skillKey: 'inquiry', success: false, usedAt, now });
    assert.equal(clues(null, 1000).id, 'clues-crowds');
    assert.equal(clues(1000, 1000 + 3600), null, 'the same day');
    assert.equal(clues(1000, 1000 + 86400).id, 'clues-crowds', 'the next day');
});

test('Die Hard and Iron Jaw: a free +0 test against Blood Loss Fatigue and Stunning', () => {
    assert.deepEqual(conditionResist({ talents: t('Die Hard'), kind: 'bleed' }), { talent: 'Die Hard', characteristic: 'willpower', modifier: 0 });
    assert.deepEqual(conditionResist({ talents: t('Iron Jaw'), kind: 'stun' }), { talent: 'Iron Jaw', characteristic: 'toughness', modifier: 0 });
    assert.equal(conditionResist({ talents: t('Iron Jaw'), kind: 'bleed' }), null);
    assert.equal(conditionResist({ talents: t(), kind: 'stun' }), null);
});

test('Superior Chirurgeon at First Aid: +20, no heavy penalty, -10 for critical', () => {
    assert.equal(chirurgeonFirstAid({ state: 'heavy', critical: 0 }, { superior: false }), null);
    assert.equal(chirurgeonFirstAid({ state: 'heavy', critical: 0 }, { superior: true }).total, 20);
    assert.equal(firstAidModifiers({ state: 'heavy', critical: 0 }).total, -10);
    assert.equal(chirurgeonFirstAid({ state: 'critical', critical: 3 }, { superior: true }).total, 10);
    assert.equal(firstAidModifiers({ state: 'critical', critical: 3 }).total, -30);
});

test('Assassin Strike once per round; From Beyond is immune to Fear, Pinning and Insanity only', () => {
    assert.equal(assassinStrikeStatus({ talents: t('Assassin Strike'), usedRound: null, round: 2 }).ok, true);
    assert.equal(assassinStrikeStatus({ talents: t('Assassin Strike'), usedRound: 2, round: 2 }).ok, false);
    assert.equal(assassinStrikeStatus({ talents: t('Assassin Strike'), usedRound: 1, round: 2 }).ok, true);
    assert.equal(assassinStrikeStatus({ talents: t(), round: 1 }).ok, false);
    const traits = [{ name: 'From Beyond' }];
    assert.deepEqual(['fear', 'pinning', 'insanity', 'psychic'].map((k) => immuneToMind(traits, k)), [true, true, true, false]);
    assert.equal(immuneToMind([], 'fear'), false);
});

test('Hip Shooting is a Full ranged attack action that needs the talent and works with two weapons', () => {
    const a = allCombatActions().find((x) => x.name === 'Hip Shooting');
    assert.deepEqual([a.type, a.subtype], [['Full'], ['Attack', 'Ranged']]);
    assert.equal(actionAvailability('Hip Shooting', { talents: t('Hip Shooting'), gating: true }).ok, true);
    assert.equal(actionAvailability('Hip Shooting', { talents: t(), gating: true }).ok, false);
    assert.ok(TWO_WEAPON_ACTIONS.includes('Hip Shooting'));
});

import { touchedByTheFates } from '../src/module/rules/rule-gaps.mjs';
test('Touched by the Fates (X) gives X Fate Points, other traits none', () => {
    assert.equal(touchedByTheFates([{ name: 'Touched by the Fates (2)' }]), 2);
    assert.equal(touchedByTheFates([{ name: 'Touched by the Fates', level: 3 }]), 3);
    assert.equal(touchedByTheFates([{ name: 'Fear (3)' }]), 0);
});

import { jawsOfHellOffer, witchFinderAdvance } from '../src/module/rules/rule-gaps.mjs';
import { banefulOffers } from '../src/module/rules/test-offers.mjs';
import { preternaturalCharge } from '../src/module/rules/action-offers.mjs';
import { adamantiumFaith } from '../src/module/rules/reroll-offers.mjs';

test('Ambassador Imperialis, Archivator and Into the Jaws of Hell', () => {
    assert.equal(gapOffers({ talents: nt('Ambassador Imperialis'), skillKey: 'charm' })[0].modifier, 20);
    assert.equal(gapOffers({ talents: nt('Ambassador Imperialis'), skillKey: 'dodge' }).length, 0);
    assert.equal(retryOffer({ talents: nt('Ambassador Imperialis'), skillKey: 'charm', success: false }).once, 'encounter');
    assert.equal(retryOffer({ talents: nt('Ambassador Imperialis'), skillKey: 'charm', success: false, ambassadorUsed: true }), null);
    assert.equal(retryOffer({ talents: nt('Archivator'), skillKey: 'scholasticLore', success: false }).modifier, -10);
    assert.equal(retryOffer({ talents: nt('Archivator'), skillKey: 'dodge', success: false }), null);
    assert.equal(jawsOfHellOffer({ talents: nt('Into the Jaws of Hell'), charKey: 'willpower' }).length, 1);
    assert.equal(jawsOfHellOffer({ talents: nt('Into the Jaws of Hell'), charKey: 'agility' }).length, 0);
    assert.equal(adamantiumFaith({ ruleDof: 3, willpowerBonus: 3 }).passes, true, 'the same arithmetic with the Fellowship Bonus');
});

test('Preternatural Speed doubles the Charge, Iron Faith lifts Baneful Presence, Witch Finder gives Psyniscience Rank 1', () => {
    const m = { half: 4, full: 8, charge: 12, run: 24 };
    assert.equal(preternaturalCharge(m, { talents: t('Preternatural Speed') }).charge, 24);
    assert.equal(preternaturalCharge(m, { talents: t() }).charge, 12);
    const near = [{ name: 'Daemon', x: 10, distance: 3 }];
    assert.equal(banefulOffers({ creatures: near, charKey: 'willpower' }).length, 1);
    assert.equal(banefulOffers({ creatures: near, charKey: 'willpower', immune: true }).length, 0);
    assert.equal(witchFinderAdvance('psyniscience', 0, t('Witch Finder')), 1);
    assert.equal(witchFinderAdvance('psyniscience', 2, t('Witch Finder')), 2);
    assert.equal(witchFinderAdvance('awareness', 0, t('Witch Finder')), 0);
    assert.equal(witchFinderAdvance('psyniscience', 0, t()), 0);
});

import { nowhereToHideNote } from '../src/module/rules/rule-gaps.mjs';
test('Nowhere to Hide: a note with the degrees, only with the talent, a ranged hit and degrees', () => {
    const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));
    assert.match(nowhereToHideNote({ talents: t('Nowhere to Hide'), success: true, degrees: 3 }), /3 degrees/);
    assert.match(nowhereToHideNote({ talents: t('Nowhere to Hide'), success: true, degrees: 1 }), /1 degree of/);
    assert.equal(nowhereToHideNote({ talents: t(), success: true, degrees: 3 }), '');
    assert.equal(nowhereToHideNote({ talents: t('Nowhere to Hide'), success: false, degrees: 3 }), '');
    assert.equal(nowhereToHideNote({ talents: t('Nowhere to Hide'), success: true, degrees: 0 }), '');
    assert.equal(nowhereToHideNote({ talents: t('Nowhere to Hide'), success: true, degrees: 3, melee: true }), '');
});
