import test from 'node:test';
import assert from 'node:assert/strict';
import { disarmOutcome, jamClearCost, sprintMovement, thunderChargeResult } from '../src/module/rules/action-offers.mjs';
import { actionAvailability, ACTION_RULES } from '../src/module/rules/combat-talents.mjs';
import { allCombatActions } from '../src/module/rules/combat-actions.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));

test('Disarm is a Full melee Attack action that needs the talent', () => {
    const a = allCombatActions().find((x) => x.name === 'Disarm');
    assert.deepEqual([a.type, a.subtype], [['Full'], ['Attack', 'Melee']]);
    assert.ok(ACTION_RULES.Disarm);
    assert.equal(actionAvailability('Disarm', { talents: t('Disarm'), gating: true }).ok, true);
    assert.equal(actionAvailability('Disarm', { talents: t(), gating: true }).ok, false);
});

test('Disarm: a win drops the weapon, 3 or more own degrees offer taking it, a loss changes nothing', () => {
    assert.deepEqual(disarmOutcome({ won: false, ownDegrees: 5 }), { drops: false, takeOver: false, text: 'The foe keeps the weapon.' });
    const two = disarmOutcome({ won: true, ownDegrees: 2 });
    assert.deepEqual([two.drops, two.takeOver], [true, false]);
    const three = disarmOutcome({ won: true, ownDegrees: 3 });
    assert.deepEqual([three.drops, three.takeOver], [true, true]);
});

test('Technical Knock: clearing a jam is a Half Action with the talent, a Full Action without', () => {
    assert.equal(jamClearCost(t('Technical Knock')), 1);
    assert.equal(jamClearCost(t()), 2);
});

test('Sprint: the Full Move gains the Agility Bonus, the others stay', () => {
    const m = { half: 4, full: 8, charge: 12, run: 24 };
    assert.deepEqual(sprintMovement(m, { talents: t('Sprint'), agilityBonus: 4 }), { half: 4, full: 12, charge: 12, run: 24 });
    assert.deepEqual(sprintMovement(m, { talents: t(), agilityBonus: 4 }), m);
});

test('Thunder Charge: the loser of the Strength test falls, a double failure goes to the GM', () => {
    const win = { success: true, ruleDos: 3, bonus: 4, roll: 10 };
    const weak = { success: true, ruleDos: 1, bonus: 3, roll: 40 };
    assert.equal(thunderChargeResult(win, weak).loser, 'blocker');
    assert.equal(thunderChargeResult(weak, win).loser, 'charger');
    assert.equal(thunderChargeResult({ success: false }, { success: false }).needsGm, true);
});

import { reloadCost } from '../src/module/rules/action-offers.mjs';
test('Rapid Reload: the reload time is halved, rounded down', () => {
    assert.equal(reloadCost({ text: 'Full Action' }), 2);
    assert.equal(reloadCost({ text: 'Full Action', rapid: true }), 1);
    assert.equal(reloadCost({ text: 'Half Action', rapid: true }), 0);
    assert.equal(reloadCost({ text: '2 Full Actions' }), 4);
    assert.equal(reloadCost({ text: '2 Full', rapid: true }), 2);
    assert.equal(reloadCost({ text: '5 Full', rapid: true }), 5);
    assert.equal(reloadCost({ text: '' }), null);
    assert.equal(reloadCost({ text: 'N/A', rapid: true }), null);
});

import { vivisectionHint } from '../src/module/rules/action-offers.mjs';
import { namedTalents as namedT } from '../src/module/rules/test-offers.mjs';
test('Field Vivisection: a hint only for a Called Shot with the matching specialisation', () => {
    const n = namedT([{ type: 'talent', name: 'Field Vivisection (Melee)' }]);
    assert.match(vivisectionHint({ named: n, calledShot: true, melee: true }), /Medicae \(WS\)/);
    assert.equal(vivisectionHint({ named: n, calledShot: true, ranged: true }), '');
    assert.equal(vivisectionHint({ named: n, calledShot: false, melee: true }), '');
    assert.match(vivisectionHint({ named: namedT([{ type: 'talent', name: 'Field Vivisection (Ranged)' }]), calledShot: true, ranged: true }), /Medicae \(BS\)/);
    assert.equal(vivisectionHint({ named: [], calledShot: true, melee: true }), '');
});

import { MULTIPLE_TALENTS, TALENT_SPECIALISATIONS } from '../src/module/rules/advancement-data.mjs';
test('Field Vivisection: bought separately for Melee and Ranged, like Inescapable Attack', () => {
    assert.deepEqual(TALENT_SPECIALISATIONS['Field Vivisection'], ['Melee', 'Ranged']);
    assert.ok(MULTIPLE_TALENTS.includes('Field Vivisection'));
});

import { hotshotOffer } from '../src/module/rules/action-offers.mjs';
import { talentsOf as talentsH } from '../src/module/rules/talent-query.mjs';
test('Hotshot Pilot: half the Agility Bonus on a success, the Agility Bonus off a failure (at least 1), only for Operate', () => {
    const t = talentsH([{ type: 'talent', name: 'Hotshot Pilot' }]);
    const win = hotshotOffer({ talents: t, skillKey: 'operate', success: true, agilityBonus: 5 });
    assert.equal(win.offered, true);
    assert.equal(win.gain, 2);
    const lose = hotshotOffer({ talents: t, skillKey: 'operate', success: false, ruleDof: 4, agilityBonus: 3 });
    assert.equal(lose.newDof, 1);
    assert.equal(hotshotOffer({ talents: t, skillKey: 'operate', success: false, ruleDof: 1, agilityBonus: 3 }).offered, false);
    assert.equal(hotshotOffer({ talents: t, skillKey: 'stealth', success: true, agilityBonus: 5 }).offered, false);
    assert.equal(hotshotOffer({ talents: talentsH([]), skillKey: 'operate', success: true, agilityBonus: 5 }).offered, false);
    assert.equal(hotshotOffer({ talents: t, skillKey: 'operate', success: true, agilityBonus: 1 }).offered, false);
});
