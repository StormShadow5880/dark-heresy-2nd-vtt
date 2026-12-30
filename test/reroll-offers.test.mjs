import test from 'node:test';
import assert from 'node:assert/strict';
import { adamantiumFaith, adamantiumOffer, canTalentReroll, masteryFateOption, strongMindedReroll } from '../src/module/rules/reroll-offers.mjs';
import { applyRoll, applyTalentReroll, can, createExchange, exchangeView, rollRecord, validRoll } from '../src/module/rules/opposed-exchange.mjs';
import { applyOriginResult, planOriginRoll } from '../src/module/rules/origin-bonuses.mjs';
import { namedTalents } from '../src/module/rules/test-offers.mjs';

const tal = (...names) => namedTalents(names.map((name) => ({ type: 'talent', name })));
const items = (...names) => names.map((name) => ({ type: 'talent', name }));
const rec = (success, total = 50) => rollRecord({ total, success, dos: success ? 1 : 0, dof: success ? 0 : 1, ruleDos: success ? 1 : 0, ruleDof: success ? 0 : 1 }, { target: 40 });
const exchange = (reroll) => createExchange({
    id: 'x', kind: 'Psychic Power', title: 'Power',
    initiator: { uuid: 'a', name: 'Psyker', label: 'WP', target: 50, check: { total: 20, target: 50, success: true, dos: 3, dof: 0, ruleDos: 3, ruleDof: 0 } },
    opponent: { uuid: 'b', name: 'Guard', label: 'WP', target: 40, talentReroll: reroll },
});
const user = { id: 'u', isGM: true };

test('Strong Minded: one free re-roll of a failed resistance roll, not of a success, not twice', () => {
    assert.deepEqual(strongMindedReroll(items('Strong Minded')), { label: 'Strong Minded', once: true });
    assert.equal(strongMindedReroll(items('Iron Jaw')), null);
    let ex = applyRoll(exchange(strongMindedReroll(items('Strong Minded'))), 'opponent', rec(false, 90));
    assert.equal(can(ex, { action: 'talent', side: 'opponent', user }).ok, true);
    assert.equal(exchangeView(ex).sides[1].canTalent, true);
    ex = applyTalentReroll(ex, 'opponent', rec(true, 20));
    assert.equal(validRoll(ex, 'opponent').success, true);
    assert.equal(ex.sides.opponent.rolls.length, 2, 'the failed roll stays as a replaced one');
    assert.equal(exchangeView(ex).sides[1].earlier.length, 1);
    assert.equal(ex.sides.opponent.talentReroll.used, true);
    // after a second failure the talent is used up
    let again = applyTalentReroll(applyRoll(exchange({ label: 'Strong Minded' }), 'opponent', rec(false)), 'opponent', rec(false));
    assert.equal(can(again, { action: 'talent', side: 'opponent', user }).ok, false);
    // a success cannot be re-rolled, and a side without the talent has no button
    const won = applyRoll(exchange({ label: 'Strong Minded' }), 'opponent', rec(true));
    assert.equal(can(won, { action: 'talent', side: 'opponent', user }).ok, false);
    const none = applyRoll(exchange(null), 'opponent', rec(false));
    assert.equal(can(none, { action: 'talent', side: 'opponent', user }).ok, false);
    assert.equal(canTalentReroll({ side: undefined, failed: true }), false);
});

test('Adamantium Faith: Willpower Bonus is subtracted from the degrees of failure', () => {
    assert.equal(adamantiumFaith({ ruleDof: 3, willpowerBonus: 4 }).passes, true);
    assert.equal(adamantiumFaith({ ruleDof: 4, willpowerBonus: 4 }).passes, true);
    const part = adamantiumFaith({ ruleDof: 6, willpowerBonus: 4 });
    assert.deepEqual([part.passes, part.ruleDof], [false, 2]);
    assert.equal(adamantiumFaith({ ruleDof: 0, willpowerBonus: 4 }).text, '');
    assert.equal(adamantiumOffer({ talents: tal('Adamantium Faith'), charKey: 'willpower' }).length, 1);
    assert.equal(adamantiumOffer({ talents: tal('Adamantium Faith'), charKey: 'agility' }).length, 0);
    assert.equal(adamantiumOffer({ talents: tal('Adamantium Faith'), charKey: 'willpower', skillKey: 'command' }).length, 0);
    assert.equal(adamantiumOffer({ talents: tal(), charKey: 'willpower' }).length, 0);
});

test('Mastery: only at Rank 4 in the named skill; a Fate Point gives an automatic success with the characteristic bonus', () => {
    const base = { talents: tal('Mastery (Dodge)'), skillKey: 'dodge', advance: 4, characteristic: 'agility' };
    const o = masteryFateOption(base);
    assert.ok(o);
    assert.equal(o.kind, 'auto');
    assert.equal(o.minModifier, 0);
    assert.equal(masteryFateOption({ ...base, advance: 3 }), null);
    assert.equal(masteryFateOption({ ...base, skillKey: 'awareness' }), null);
    assert.equal(masteryFateOption({ ...base, talents: tal() }), null);
    assert.ok(masteryFateOption({ ...base, talents: tal('Mastery') }), 'a Mastery without a named skill is offered for a Rank 4 skill');
    // the result: success with 4 degrees from a failed test, 1 Fate Point
    const plan = planOriginRoll({ bio: {}, skillKey: 'dodge', selected: [], fateId: 'fate-plus10', fatePoints: 1 });
    const mine = { ...plan, fate: o };
    const out = applyOriginResult({ success: false, dos: 0, dof: 2 }, mine, 4);
    assert.deepEqual([out.success, out.dos, out.dof, out.spendFate], [true, 4, 0, true]);
});

import { daemonologistBonus, daemonologistOffered } from '../src/module/rules/reroll-offers.mjs';
import { talentsOf as talentsOfD } from '../src/module/rules/talent-query.mjs';
test('Daemonologist: +10 only with the talent, a Daemon as target and the tick on', () => {
    const t = talentsOfD([{ type: 'talent', name: 'Daemonologist' }]);
    assert.equal(daemonologistBonus({ talents: t, daemonTarget: true }), 10);
    assert.equal(daemonologistBonus({ talents: t, daemonTarget: true, use: false }), 0);
    assert.equal(daemonologistBonus({ talents: t, daemonTarget: false }), 0);
    assert.equal(daemonologistBonus({ talents: talentsOfD([]), daemonTarget: true }), 0);
    assert.equal(daemonologistOffered({ talents: t, daemonTarget: true }), true);
    assert.equal(daemonologistOffered({ talents: t, daemonTarget: false }), false);
});

import { ironResolveOffer } from '../src/module/rules/reroll-offers.mjs';
import { talentsOf as talentsIR } from '../src/module/rules/talent-query.mjs';
test('Iron Resolve: retry of a failed Willpower test (Fear, plain) at -10, once, not on success or other tests', () => {
    const t = talentsIR([{ type: 'talent', name: 'Iron Resolve' }]);
    assert.equal(ironResolveOffer({ talents: t, charKey: 'willpower', typeLabel: 'Fear (2)', success: false })?.modifier, -10);
    assert.ok(ironResolveOffer({ talents: t, charKey: 'willpower', typeLabel: 'Characteristic' }));
    assert.equal(ironResolveOffer({ talents: t, charKey: 'willpower', typeLabel: 'Fear (2)', success: true }), null);
    assert.equal(ironResolveOffer({ talents: t, charKey: 'willpower', typeLabel: 'Fear (2)', retried: true }), null);
    assert.equal(ironResolveOffer({ talents: t, charKey: 'strength', typeLabel: 'Characteristic' }), null);
    assert.equal(ironResolveOffer({ talents: talentsIR([]), charKey: 'willpower', typeLabel: 'Fear (1)' }), null);
});
