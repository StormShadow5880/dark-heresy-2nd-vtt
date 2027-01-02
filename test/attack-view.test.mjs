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

import { aimSegments, talentStatus, talentViews } from '../src/module/rules/attack-view.mjs';

const tal = (n) => Array.from({ length: n }, (_, i) => ({ tick: `t${i}`, name: `T${i}`, checked: i === 6, auto: i === 1, disabled: i === 2 ? 'no Fate Point left' : '' }));

test('talents: 0 none, up to 6 all, from 7 five and +N, stable order, panel list active first', () => {
    assert.equal(talentViews([]).count, 0);
    assert.equal(talentViews(tal(6)).quick.length, 6);
    const v = talentViews(tal(12));
    assert.deepEqual([v.quick.length, v.more], [5, 7]);
    assert.deepEqual(v.quick.map((t) => t.tick), ['t0', 't1', 't2', 't3', 't4']);
    assert.equal(v.panel[0].status, 'Active');
    assert.equal(talentViews(tal(25)).more, 20);
});

test('talent status and the aim segments', () => {
    assert.equal(talentStatus({ auto: true }), 'Automatic');
    assert.equal(talentStatus({ disabled: 'x' }), 'Locked');
    assert.equal(talentStatus({ checked: true }), 'Active');
    assert.equal(talentStatus({}), 'Available');
    const a = aimSegments({ 0: 'None', 10: 'Half (+10)', 20: 'Full (+20)' }, 10);
    assert.deepEqual(a.map((x) => [x.value, x.label, x.selected]), [[0, 'None', false], [10, 'Half', true], [20, 'Full', false]]);
});

import { openingPosition } from '../src/module/rules/attack-view.mjs';
test('first opening centres the measured window, allowing for the sidebar', () => {
    assert.deepEqual(openingPosition({width: 466, height: 500}, 1920, 1080, 300), {left: 727, top: 290});
    assert.deepEqual(openingPosition({width: 776, height: 600}, 1366, 768, 310), {left: 272, top: 84});
    assert.deepEqual(openingPosition({width: 900, height: 780}, 800, 700), {left: 0, top: 0});
});

import { gangingUp } from '../src/module/rules/roll-summary.mjs';

test('Ganging Up accepts old checkboxes and only the two legal numeric bonuses', () => {
    assert.deepEqual([false, true, '0', '10', '20', 20, 30, undefined].map(gangingUp), [0, 10, 0, 10, 20, 20, 0, 0]);
});

test('short labels keep the original action for the roll', () => {
    const { tiles } = attackTiles(opt('Semi-Auto Burst', 'Suppressing Fire - Semi', 'Suppressing Fire - Full'), '', true);
    assert.equal(tiles[0].name, 'Semi-Auto Burst');
    assert.equal(tiles[0].label, 'Semi-auto');
    assert.notEqual(tiles[1].label, tiles[2].label);
});
