import test from 'node:test';
import assert from 'node:assert/strict';
import { installFoundryStubs } from './helpers.mjs';
installFoundryStubs();
const { showDice } = await import('../src/module/rolls/dice-animation.mjs');

test('showDice: without Dice So Nice nothing happens, with it the roll is shown to everybody and never awaited', () => {
    delete globalThis.game.dice3d;
    showDice({ total: 5 });
    const shown = [];
    globalThis.game.user = { id: 'u' };
    globalThis.game.dice3d = { showForRoll: (roll, user, sync) => (shown.push([roll.total, user.id, sync]), Promise.reject(new Error('x'))) };
    showDice({ total: 7 });
    showDice(null);
    assert.deepEqual(shown, [[7, 'u', true]]);
    globalThis.game.dice3d = { showForRoll: () => { throw new Error('boom'); } };
    assert.doesNotThrow(() => showDice({ total: 1 }));
    delete globalThis.game.dice3d;
});
