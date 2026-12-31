import test from 'node:test';
import assert from 'node:assert/strict';
import { attackTiles, dialFill } from '../src/module/rules/attack-view.mjs';

const opt = (...names) => names.map((name) => ({ name, disabled: false }));

test('melee: the four basic attacks are tiles, the chosen other action stays visible', () => {
    const o = opt('Standard Attack', 'Swift Attack', 'Lightning Attack', 'All Out Attack', 'Charge', 'Called Shot');
    const a = attackTiles(o, 'Standard Attack', false);
    assert.deepEqual(a.tiles.map((t) => t.icon), ['standard', 'swift', 'lightning', 'assault']);
    assert.equal(a.more, 2);
    const b = attackTiles(o, 'Charge', false);
    assert.equal(b.tiles.length, 4);
    assert.ok(b.tiles.some((t) => t.name === 'Charge' && t.selected));
});

test('ranged tiles and disabled actions stay listed as disabled', () => {
    const o = [{ name: 'Standard Attack' }, { name: 'Semi-Auto Burst', disabled: true, reason: 'x' }, { name: 'Full Auto Burst' }, { name: 'Suppressing Fire - Full' }];
    const a = attackTiles(o, 'Standard Attack', true);
    assert.deepEqual(a.tiles.map((t) => t.icon), ['single', 'burst', 'auto', 'suppress']);
    assert.equal(a.tiles[1].disabled, true);
});

test('the dial only limits the drawing, not the number', () => {
    assert.equal(dialFill(66), 66);
    assert.equal(dialFill(130), 100);
    assert.equal(dialFill(-5), 0);
});
