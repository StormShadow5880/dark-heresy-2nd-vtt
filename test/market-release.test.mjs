import test from 'node:test';
import assert from 'node:assert/strict';
import { block, blockCategory, consume, findRelease, gate, isAuthorised, isBlocked, normalizeReleases, release, requiredAuthorization, revoke, unblock } from '../src/module/rules/market/release.mjs';
import { evaluate } from '../src/module/rules/market/availability.mjs';

const desc = { uuid: 'k', category: 'weapon' };
const loc = (o = {}) => ({ blockedItems: [], blockedCategories: [], releasedItems: [], ...o });

test('blocks: by item and by category', () => {
    assert.equal(isBlocked(loc({ blockedItems: ['k'] }), desc), true);
    assert.equal(isBlocked(loc({ blockedCategories: ['weapon'] }), desc), true);
    assert.equal(isBlocked(loc({ blockedCategories: ['armour'] }), desc), false);
    assert.equal(isBlocked(loc(), desc), false);
    assert.equal(isBlocked(unblock(block(loc(), 'k'), 'k'), desc), false);
    assert.equal(isBlocked(blockCategory(loc(), 'weapon'), desc), true);
});

test('authorisation: the key of the modifier or its scope', () => {
    const m = { mode: 'authorization', scope: { level: 'tag', key: 'house' } };
    assert.equal(requiredAuthorization(m), 'house');
    assert.equal(requiredAuthorization({ ...m, authKey: 'permit' }), 'permit');
    assert.equal(requiredAuthorization({ mode: 'steps' }), null);
    assert.equal(isAuthorised(m, ['house']), true);
    assert.equal(isAuthorised(m, []), false);
    assert.equal(isAuthorised({ mode: 'steps' }, []), true);
});

test('releases: whole location, one character, once; string form', () => {
    assert.deepEqual(normalizeReleases(['k'])[0], { id: 'r0:k', key: 'k', actorId: null, once: false });
    let l = release(loc(), { key: 'k', actorId: 'a', once: true, id: 'x' });
    assert.equal(findRelease(l, desc, 'a').id, 'x');
    assert.equal(findRelease(l, desc, 'b'), null);
    l = release(l, { key: 'k', actorId: null, once: false, id: 'y' });
    assert.equal(findRelease(l, desc, 'a').id, 'x'); // the one for the character is used up first
    assert.equal(findRelease(l, desc, 'b').id, 'y');
    l = consume(l, findRelease(l, desc, 'a'));
    assert.equal(findRelease(l, desc, 'a').id, 'y');
    assert.equal(consume(l, findRelease(l, desc, 'a')), l); // a permanent release stays
    assert.equal(revoke(l, 'y').releasedItems.length, 0);
    assert.equal(release(loc(), { key: 'k', id: 'p1' }).releasedItems.length, 1);
    const twice = release(release(loc(), { key: 'k', id: 'p1' }), { key: 'k', id: 'p2' });
    assert.equal(twice.releasedItems.length, 1); // the same release is not stacked
});

test('gate: a block turns into unavailable, a release beats it, authorisation is checked', () => {
    const auth = { mode: 'authorization', scope: { key: 'house' } };
    assert.equal(gate({ location: loc({ blockedItems: ['k'] }), desc, modifier: null, actorId: 'a' }).modifier.mode, 'unavailable');
    const ev = (m) => evaluate({ baseTier: 'scarce', craftsmanship: 'Common', profile: 'hive', modifier: m });
    assert.equal(ev(gate({ location: loc({ blockedItems: ['k'] }), desc, modifier: null, actorId: 'a' }).modifier).blocked, true);
    const rel = gate({ location: loc({ blockedItems: ['k'], releasedItems: ['k'] }), desc, modifier: auth, actorId: 'a' });
    assert.deepEqual([rel.released, rel.modifier, rel.authorised], [true, null, true]);
    const plain = gate({ location: loc(), desc, modifier: auth, actorId: 'a', held: [] });
    assert.deepEqual([plain.released, plain.authorised, plain.needs], [false, false, 'house']);
    assert.equal(gate({ location: loc(), desc, modifier: auth, actorId: 'a', held: ['house'] }).authorised, true);
});
