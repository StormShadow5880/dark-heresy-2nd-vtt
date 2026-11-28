import test from 'node:test';
import assert from 'node:assert/strict';
import { setup } from './creator-helpers.mjs';

const { env } = setup();
const data = await import('../src/module/creator/data.mjs');
const rules = await import('../src/module/creator/rules.mjs');
const ch = await import('../src/module/creator/character.mjs');
const dr = await import('../src/module/creator/draft.mjs');
const fin = await import('../src/module/creator/finalize.mjs');
const elite = await import('../src/module/rules/elite-purchase.mjs');

function draftFor(role) {
    const d = ch.newDraft();
    const home = data.HOMEWORLDS[0];
    dr.setHomeWorld(d, home.id);
    dr.setBackground(d, data.BACKGROUNDS[0].id);
    dr.setRole(d, data.ROLES.find((r) => r.name === role).id);
    for (const k of data.CHARACTERISTIC_KEYS) dr.setCharacteristicRoll(d, k, rules.characteristicKind(home, k) === 'normal' ? [6, 5] : [8, 5, 3]);
    d.wounds.roll = 2;
    d.fate.roll = 5;
    d.divination.roll = 50;
    d.corruptionRoll = 4;
    d.biography = { name: 'Test' };
    for (let i = 0; i < 40; i++) {
        const open = ch.computeCharacter(d, env).choices.filter((c) => c.required && !c.resolved);
        if (!open.length) break;
        for (const c of open) d.choices[c.id] = c.text ? 'Test' : c.options[0].value;
    }
    return d;
}

test('creation: the Mystic role grants the Psyker advance for free (no XP, no consent), unchanged', async () => {
    const d = draftFor('Mystic');
    const state = ch.computeCharacter(d, env);
    assert.ok(state.elite.includes('Psyker'));
    assert.ok(state.psy.rating >= 1);
    const { data: actor } = await fin.buildCharacterData(d, env, async () => null);
    assert.equal(actor.system.bio.elite, 'Psyker');
    assert.ok(!(actor.flags['dark-heresy-2nd'].xpLog ?? []).some((e) => /Elite Advance/.test(e.label ?? '')), 'no purchase entry: it was free');
});

test('a character made by the wizard with Psyker counts as owning it for a later purchase', () => {
    const snap = elite.snapshotOf({ bioElite: 'Psyker', xpAvailable: 5000, totals: { willpower: 60 } });
    const r = elite.evaluate(elite.defOf('psyker'), snap, {});
    assert.equal(r.canRequest, false);
    assert.equal(r.lines.find((l) => l.id === 'not-owned').status, 'unmet');
});

test('the regular purchase is a separate path: it needs the cost, the prerequisites and a request', () => {
    const snap = elite.snapshotOf({ xpAvailable: 0, totals: { willpower: 40 } });
    assert.equal(elite.evaluate(elite.defOf('psyker'), snap, {}).canRequest, false);
    assert.equal(elite.defOf('psyker').cost, 300);
});

test('Untouchable is recognised from the purchase record and from the old bio text', () => {
    assert.equal(elite.isUntouchable([{ id: 'untouchable' }], ''), true);
    assert.equal(elite.isUntouchable([], 'Untouchable'), true);
    assert.equal(elite.isUntouchable([], 'Psyker'), false);
    assert.equal(elite.isUntouchable(undefined, undefined), false);
});

test('requests carry actor, requester, advance, cost, choice and status', () => {
    const def = elite.defOf('inquisitor');
    const r = elite.newRequest({ id: 'r1', actorId: 'a1', userId: 'u1', userName: 'P', def, choice: { forbiddenLore: 'The Warp' } });
    assert.deepEqual([r.actorId, r.userId, r.advance, r.cost, r.status, r.choice.forbiddenLore], ['a1', 'u1', 'inquisitor', 1000, 'pending', 'The Warp']);
    assert.equal(elite.mayRequest({ isGM: false, isOwner: false }), false);
    assert.equal(elite.mayDecide({ isGM: false }), false);
    assert.equal(elite.hasPending([r], 'inquisitor'), true);
    assert.equal(elite.hasPending([{ ...r, status: 'declined' }], 'inquisitor'), false);
});
