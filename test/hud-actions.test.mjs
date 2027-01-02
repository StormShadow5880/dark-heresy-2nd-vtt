import test from 'node:test';
import assert from 'node:assert/strict';
import { groupActions, movementOf, woundsForHud } from '../src/module/rules/hud-actions.mjs';

test('actions are grouped by cost and sorted by name', () => {
    const g = groupActions([
        { value: 'Charge', cost: 2 },
        { value: 'Aim', cost: 1 },
        { value: 'Delay', cost: 0 },
        { value: 'All Out Attack', cost: 2 },
        { value: 'Other Half Action', cost: 1 },
    ]);
    assert.deepEqual(g.half.map((r) => r.name), ['Aim', 'Delay', 'Other Half Action']);
    assert.deepEqual(g.full.map((r) => r.name), ['All Out Attack', 'Charge']);
    assert.deepEqual(groupActions(), { half: [], full: [] });
});

test('movement keeps the four distances and never goes below 0', () => {
    assert.deepEqual(movementOf({ movement: { half: 3, full: 6, charge: 9, run: 18 } }), { half: 3, full: 6, charge: 9, run: 18 });
    assert.equal(movementOf({ movement: { half: -2, full: 'x' } }).half, 0);
    assert.equal(movementOf({}), null);
});

test('the tactical flag of an action survives the grouping (the HUD shows Inspire, Frenzy, Stand Up ...)', () => {
    const g = groupActions([{ value: 'Inspire', cost: 2, tactical: true }, { value: 'Charge', cost: 2 }]);
    assert.deepEqual(g.full.map((r) => [r.name, r.tactical]), [['Charge', false], ['Inspire', true]]);
});

test('HUD wounds are the DAMAGE track of the sheet: 0 when unharmed, up to max, then critical damage (never the remaining wounds)', () => {
    assert.deepEqual(woundsForHud({ value: 12, max: 12, critical: 0 }), { damage: 0, max: 12, remaining: 12, critical: 0, dead: false });
    assert.equal(woundsForHud({ value: 9, max: 12 }).damage, 3);
    assert.equal(woundsForHud({ value: 0, max: 12, critical: 2 }).damage, 12);
    assert.equal(woundsForHud({ value: 0, max: 12, critical: 10 }).dead, true);
    assert.equal(woundsForHud({ value: 20, max: 12 }).damage, 0); // never negative
    assert.deepEqual(woundsForHud(), { damage: 0, max: 0, remaining: 0, critical: 0, dead: false });
});

test('the HUD API (version 7) offers what the Argon module calls: wounds, substances, pending attacks, conditions, Fate and First Aid', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../src/module/api/hud-api.mjs', import.meta.url), 'utf8');
    assert.match(src, /version: 7,/);
    for (const name of ['wounds', 'substances', 'useDrug', 'loadDrug', 'unloadDrug', 'attemptWithdrawal', 'conditions', 'activeSubstances', 'pendingAttacks', 'startSecondAttack', 'discardSecondAttack', 'startFollowUp', 'discardFollowUp', 'fateHeal', 'fateFatigue', 'firstAidSelf', 'braceWeapon']) {
        assert.match(src, new RegExp(`^    (async )?${name}[(:]`, 'm'), name);
    }
    // a player can only act for an actor he owns
    for (const name of ['useDrug', 'startSecondAttack', 'startFollowUp', 'fateHeal']) assert.match(src.slice(src.indexOf(`async ${name}(`)).split('\n').slice(0, 4).join('\n'), /isOwner/, name);
});
