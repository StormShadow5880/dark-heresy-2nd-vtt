import test from 'node:test';
import assert from 'node:assert/strict';
import { combatantIsActor } from '../src/module/rules/combatant-match.mjs';

// two copies of the same enemy on the map (unlinked tokens): the same original actor id, each token with its own actor
const tokenActor = (tokenId) => ({ id: 'orig', uuid: `Scene.s.Token.${tokenId}.Actor.orig`, isToken: true, token: { id: tokenId } });
const copy = (tokenId) => {
    const actor = tokenActor(tokenId);
    return { actor, actorId: 'orig', tokenId, token: { actorLink: false } };
};

test('a copy of an enemy: its actions and Reactions belong to its own combatant', () => {
    const a = copy('t1');
    const b = copy('t2');
    assert.equal(combatantIsActor(a, a.actor), true);
    assert.equal(combatantIsActor(b, b.actor), true);
    // the second copy never lands on the first combatant
    assert.equal(combatantIsActor(a, b.actor), false);
    assert.equal(combatantIsActor(b, a.actor), false);
    // the same token actor found again by its uuid (another object)
    assert.equal(combatantIsActor(a, { ...tokenActor('t1') }), true);
});

test('the original actor does not stand for the copies, a linked token does', () => {
    const original = { id: 'orig', uuid: 'Actor.orig', isToken: false };
    assert.equal(combatantIsActor(copy('t1'), original), false);
    const linked = { actor: original, actorId: 'orig', tokenId: 't9', token: { actorLink: true } };
    assert.equal(combatantIsActor(linked, original), true);
    assert.equal(combatantIsActor(null, original), false);
});
