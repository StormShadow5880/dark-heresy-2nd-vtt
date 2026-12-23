import test from 'node:test';
import assert from 'node:assert/strict';
import { decide, logNote, newRequest } from '../src/module/rules/xp-request.mjs';

const base = { actorUuid: 'Actor.a', actorName: 'Cain', userId: 'u1', userName: 'Jörg' };

test('a request needs a positive whole amount and a reason', () => {
    assert.equal(newRequest({ ...base, amount: 0, note: 'x' }).ok, false);
    assert.equal(newRequest({ ...base, amount: -5, note: 'x' }).ok, false);
    assert.equal(newRequest({ ...base, amount: 'abc', note: 'x' }).ok, false);
    assert.equal(newRequest({ ...base, amount: 200, note: '  ' }).ok, false);
    assert.equal(newRequest({ ...base, amount: 200.7, note: ' Killed the boss ' }).request.amount, 200);
    assert.equal(newRequest({ ...base, amount: 200, note: 'Killed the boss' }).request.status, 'open');
});

test('only the first decision counts; the GM may correct the amount; a rejection awards nothing', () => {
    const r = newRequest({ ...base, amount: 200, note: 'Boss' }).request;
    const ok = decide(r, { approve: true, by: 'GM' });
    assert.deepEqual([ok.ok, ok.award, ok.request.status], [true, 200, 'approved']);
    assert.equal(decide(ok.request, { approve: true, by: 'GM' }).ok, false);
    assert.equal(decide(ok.request, { approve: false, by: 'GM' }).ok, false);
    const fix = decide(r, { approve: true, by: 'GM', amount: 150 });
    assert.equal(fix.award, 150);
    assert.match(logNote(fix.request), /Requested by Jörg: Boss \(asked 200 EP\)/);
    assert.equal(decide(r, { approve: true, by: 'GM', amount: 0 }).ok, false);
    const no = decide(r, { approve: false, by: 'GM' });
    assert.deepEqual([no.ok, no.award, no.request.status], [true, 0, 'rejected']);
});
