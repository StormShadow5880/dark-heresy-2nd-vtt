import test from 'node:test';
import assert from 'node:assert/strict';
import { createGrants, helperCandidates } from '../src/module/rules/loot/repair-grants.mjs';

test('a grant is valid for its helper only, once, and expires', () => {
    let t = 0;
    const g = createGrants({ now: () => t, ttl: 100 });
    assert.equal(g.offer('Item.1', 'H', 'owner'), true);
    assert.equal(g.valid('Item.1', 'X'), false);
    assert.equal(g.valid('Item.1', 'H'), true);
    assert.equal(g.consume('Item.1', 'H'), true);
    assert.equal(g.consume('Item.1', 'H'), false); // no double application
    g.offer('Item.2', 'H', 'owner');
    t = 101;
    assert.equal(g.valid('Item.2', 'H'), false);
});
test('missing ids are refused; candidates exclude holder and NPCs', () => {
    assert.equal(createGrants().offer('', 'H'), false);
    const c = helperCandidates([{ id: 'a', type: 'acolyte', name: 'A', owners: ['u'] }, { id: 'b', type: 'acolyte', name: 'B', owners: ['v'] }, { id: 'n', type: 'npc', owners: ['v'] }, { id: 'c', type: 'acolyte', name: 'C', owners: [] }], 'a');
    assert.deepEqual(c.map((x) => x.id), ['b']);
});
