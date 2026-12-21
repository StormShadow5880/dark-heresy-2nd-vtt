import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDeathRecord, publicPart, shouldRecord, revokeByEvent, reviveRecord, correctCause, firstLethal, originOfEffect, causeOfPsychic, isLive } from '../src/module/rules/death-record.mjs';

const rec = (o = {}) => buildDeathRecord({ tokenUuid: 'Scene.a.Token.b', eventId: 'e1', lootCause: 'bolt', hitLocation: 'Head', woundsBefore: 6, ...o }, { newId: () => 'D1', now: 5 });

test('missing facts are null, never invented; no heavy data', () => {
    const r = buildDeathRecord({}, { newId: () => 'X', now: 1 });
    assert.equal(r.attackerUuid, null);
    assert.equal(r.lootCause, null);
    assert.equal(r.status, 'confirmed');
    assert.equal(r.lootProcessed, false);
    assert.equal(r.deathTrigger, 'unknown');
});
test('the token only carries the public part (no wounds, role, rolls)', () => {
    const p = publicPart(rec({ role: 'master' }));
    assert.equal(p.lootCause, 'bolt');
    assert.ok(!('woundsBefore' in p) && !('role' in p) && !('lootDamageResults' in p));
});
test('an unknown cause is stored as null (the GM decides while salvaging)', () => {
    assert.equal(rec({ lootCause: 'magic' }).lootCause, null);
});
test('first lethal hit stays; a repeated event or a later hit changes nothing', () => {
    assert.deepEqual(shouldRecord(null, 'e1'), { create: true });
    assert.deepEqual(shouldRecord(rec(), 'e1'), { create: false, reason: 'same-event' });
    assert.deepEqual(shouldRecord(rec(), 'e2'), { create: false, reason: 'exists' });
});
test('salvo: the first lethal hit of the ordered hits is the death', () => {
    assert.equal(firstLethal([{ lethal: false }, { lethal: true }, { lethal: true }]), 1);
    assert.equal(firstLethal([{}, {}]), -1);
});
test('undo revokes the record; a replay of the revoked event cannot create it again', () => {
    const r = rec();
    const u = revokeByEvent(r, 'e1');
    assert.equal(u.record.status, 'revoked');
    assert.equal(u.conflict, null);
    assert.deepEqual(shouldRecord(u.record, 'e1'), { create: false, reason: 'same-event' });
    assert.deepEqual(shouldRecord(u.record, 'e9'), { create: true });
    assert.equal(revokeByEvent(r, 'other').changed, false);
});
test('undo after the loot was taken reports a conflict instead of silently undoing', () => {
    const r = { ...rec(), lootProcessed: true };
    assert.equal(revokeByEvent(r, 'e1', { delivered: false }).conflict, 'on-board');
    assert.equal(revokeByEvent(r, 'e1', { delivered: true }).conflict, 'distributed');
});
test('revive and a new death make a new record', () => {
    const revived = reviveRecord(rec());
    assert.equal(revived.status, 'revived');
    assert.equal(isLive(revived), false);
    assert.deepEqual(shouldRecord(revived, 'e5'), { create: true });
});
test('manual correction of the cause keeps the rest', () => {
    const c = correctCause(rec(), { cause: 'flame', areaOfEffect: true });
    assert.equal(c.lootCause, 'flame');
    assert.equal(c.areaOfEffect, true);
    assert.equal(c.resolution, 'manual');
    assert.equal(correctCause(rec(), { cause: 'nonsense' }).lootCause, null);
});
test('indirect causes', () => {
    assert.equal(originOfEffect({ kind: 'bleeding', sourceEventId: 'e1' }).cause, 'chain');
    assert.equal(originOfEffect({ kind: 'burning' }).cause, 'flame');
    assert.equal(originOfEffect({ kind: 'poison' }).cause, 'poison');
    assert.equal(originOfEffect({ kind: 'falling' }).cause, null);
    assert.deepEqual(causeOfPsychic({ damageType: 'mental' }), { cause: 'mental', area: false });
    assert.deepEqual(causeOfPsychic({ attackType: 'Psychic Blast' }), { cause: 'explosion', area: true });
    assert.equal(causeOfPsychic({ attackType: 'Psychic Bolt' }).cause, null);
});
