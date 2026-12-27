import test from 'node:test';
import assert from 'node:assert/strict';
import { acquiredFor, markUsed, acquisitionModifier, acquisitionTarget, addRequest, canRequest, emptyRequests, pendingCount, prune, updateRequest, visibleRequests } from '../src/module/rules/market/acquisition.mjs';
import { DH2_TEXT } from '../src/module/rules/market/stages.mjs';

test('every DH2 availability of the system has a modifier (the values themselves must be checked against the book)', () => {
    for (const key of Object.values(DH2_TEXT)) assert.notEqual(acquisitionModifier({ availability: key }), null, key);
    assert.equal(acquisitionModifier({ availability: 'Nonsense' }), null);
    assert.equal(acquisitionModifier({ availability: '' }), null);
});

test('target: influence + availability + craftsmanship + GM modifier, within 1..100', () => {
    const t = (o) => acquisitionTarget({ influence: 40, availability: 'Average', craftsmanship: 'Common', ...o });
    assert.equal(t({}), 40);
    assert.equal(t({ gmModifier: 10 }), 50);
    assert.equal(t({ availability: 'Scarce' }), 30, 'table 5-1: Scarce -10');
    assert.equal(t({ gmModifier: -100 }), 1);
    assert.equal(t({ gmModifier: 100 }), 100);
    assert.ok(t({ availability: 'Unique' }) < t({ availability: 'Common' }));
    assert.ok(t({ craftsmanship: 'Best' }) < t({ craftsmanship: 'Common' }));
    assert.ok(t({ craftsmanship: 'Poor' }) > t({ craftsmanship: 'Common' }));
    assert.equal(t({ availability: 'Strange' }), null);
    assert.equal(t({ influence: 'x' }), null);
});

test('who may ask: only for items that were not found, once per visit and item', () => {
    const base = { requests: emptyRequests(), actorId: 'a', key: 'k', visitId: 'v1' };
    assert.equal(canRequest({ ...base, status: 'found' }).ok, false);
    assert.equal(canRequest({ ...base, status: 'always' }).ok, false);
    assert.equal(canRequest({ ...base, status: 'outOfStock' }).ok, true);
    const r = addRequest(base.requests, { id: 'r1', actorId: 'a', key: 'k', visitId: 'v1', createdAt: 1 });
    assert.equal(canRequest({ ...base, requests: r, status: 'outOfStock' }).reason, 'pending');
    assert.equal(canRequest({ ...base, requests: updateRequest(r, 'r1', { status: 'failed' }), status: 'outOfStock' }).reason, 'done');
    assert.equal(canRequest({ ...base, requests: updateRequest(r, 'r1', { status: 'declined' }), status: 'outOfStock' }).ok, true);
    assert.equal(canRequest({ ...base, requests: r, visitId: 'v2', status: 'outOfStock' }).ok, true); // a new visit
    assert.equal(canRequest({ ...base, requests: r, actorId: 'b', status: 'outOfStock' }).ok, true); // another character
});

test('lists: visibility, pending count, pruning', () => {
    let r = emptyRequests();
    for (let i = 0; i < 70; i++) r = addRequest(r, { id: `r${i}`, actorId: i % 2 ? 'a' : 'b', key: `k${i}`, visitId: 'v', createdAt: i, status: i === 0 ? 'pending' : 'success' });
    assert.equal(visibleRequests(r, { isGM: true }).length, 60);
    assert.ok(visibleRequests(r, { isGM: false, actorIds: ['a'] }).every((x) => x.actorId === 'a'));
    assert.equal(pendingCount(r), 1);
    const p = prune(r);
    assert.equal(Object.keys(p.records).length, 61); // 60 finished + the pending one
    assert.ok(p.records.r0);
});

test('a found item is buyable for that character until it is bought', () => {
    let r = addRequest(emptyRequests(), { id: 'r1', actorId: 'a', key: 'k', visitId: 'v1', createdAt: 1 });
    assert.equal(acquiredFor(r, 'a', 'k', 'v1'), false);
    r = updateRequest(r, 'r1', { status: 'success' });
    assert.equal(acquiredFor(r, 'a', 'k', 'v1'), true);
    assert.equal(acquiredFor(r, 'b', 'k', 'v1'), false);
    assert.equal(acquiredFor(r, 'a', 'k', 'v2'), false);
    r = markUsed(r, 'a', 'k', 'v1');
    assert.equal(acquiredFor(r, 'a', 'k', 'v1'), false);
    assert.equal(r.records.r1.status, 'used');
});

test('Replace the Weak Flesh: cybernetics count two levels easier for an Adeptus Mechanicus (acquisition only)', async () => {
    const { availabilityEase, easierAvailability } = await import('../src/module/rules/market/acquisition.mjs');
    assert.equal(availabilityEase({ background: 'Adeptus Mechanicus', type: 'cybernetic' }), 2);
    assert.equal(availabilityEase({ background: 'Adeptus Mechanicus', type: 'weapon' }), 0);
    assert.equal(availabilityEase({ background: 'Outcast', type: 'cybernetic' }), 0);
    assert.equal(easierAvailability('Rare', 2), 'average');
    assert.equal(easierAvailability('Very Rare', 2), 'scarce');
    assert.equal(easierAvailability('Ubiquitous', 2), 'ubiquitous');
    assert.equal(easierAvailability('Rare', 0), 'Rare');
    assert.ok(acquisitionTarget({ influence: 40, availability: easierAvailability('Rare', 2) }) > acquisitionTarget({ influence: 40, availability: 'Rare' }));
});

test('Replace the Weak Flesh follows the internal background id, not the name; old characters fall back to the data name', async () => {
    const { availabilityEase, isMechanicus, MECHANICUS_ID, canRequest, acquisitionModifier } = await import('../src/module/rules/market/acquisition.mjs');
    assert.equal(availabilityEase({ backgroundId: MECHANICUS_ID, background: 'Mechanicum (translated)', type: 'cybernetic' }), 2);
    assert.equal(availabilityEase({ backgroundId: 'background.outcast', background: 'Adeptus Mechanicus', type: 'cybernetic' }), 0, 'the id wins over a typed name');
    assert.equal(availabilityEase({ background: 'Adeptus Mechanicus', type: 'cybernetic' }), 2, 'no id stored: data name');
    assert.equal(isMechanicus({}), false);
    // the requisition uses the ORIGINAL availability and the official craftsmanship modifier (table 5-2), not the house shifted stage
    assert.equal(acquisitionModifier({ availability: 'Rare', craftsmanship: 'Good' }), -40);
    assert.equal(acquisitionModifier({ availability: 'Rare', craftsmanship: 'Best' }), -50);
    assert.equal(acquisitionModifier({ availability: 'Rare', craftsmanship: 'Poor' }), -10);
    // one request per character, item, visit AND quality
    const requests = { records: { a: { id: 'a', actorId: 'A', key: 'k', visitId: 'V', quality: 'good', status: 'pending' } } };
    assert.equal(canRequest({ status: 'outOfStock', requests, actorId: 'A', key: 'k', visitId: 'V', quality: 'good' }).ok, false);
    assert.equal(canRequest({ status: 'outOfStock', requests, actorId: 'A', key: 'k', visitId: 'V', quality: 'best' }).ok, true);
});
