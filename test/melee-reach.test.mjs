import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calculateRangeNameAndBonus } from '../src/module/rules/range.mjs';

const melee = (distance) => { const rd = { weapon: { isMelee: true }, distance }; calculateRangeNameAndBonus(rd); return rd; };

test('melee: a target beyond reach gives a warning, within reach none', () => {
    assert.equal(melee(1).reachNote, '');
    assert.equal(melee(3).reachNote, '');
    assert.match(melee(8).reachNote, /adjacent square/);
    assert.equal(melee(8).rangeBonus, 0);
});

import { meleeReachProblem, MELEE_REACH } from '../src/module/rules/range.mjs';

test('T001: a melee blow beyond reach is REFUSED (not only warned); a Charge, a ranged weapon and an attack without a target are not blocked', () => {
    const w = { isMelee: true };
    assert.equal(meleeReachProblem({ weapon: w, distance: MELEE_REACH, action: 'Standard Attack' }), '');
    assert.match(meleeReachProblem({ weapon: w, distance: 3.1, action: 'Standard Attack' }), /right next to you/);
    assert.match(meleeReachProblem({ weapon: w, distance: 8, action: 'All Out Attack' }), /8 m away/);
    // adjacency decides when known: one free square between is too far even at 2 m, a diagonal neighbour is fine
    assert.match(meleeReachProblem({ weapon: w, distance: 2, adjacent: false, action: 'Standard Attack' }), /adjacent square/);
    assert.equal(meleeReachProblem({ weapon: w, distance: 1.5, adjacent: true, action: 'Standard Attack' }), '');
    assert.equal(meleeReachProblem({ weapon: w, distance: 8, adjacent: false, action: 'Charge' }), '');
    assert.equal(meleeReachProblem({ weapon: w, distance: 8, action: 'Charge' }), '');
    assert.equal(meleeReachProblem({ weapon: w, distance: 0, action: 'Standard Attack' }), ''); // no target measured
    assert.equal(meleeReachProblem({ weapon: { isMelee: false }, distance: 50, action: 'Standard Attack' }), '');
    assert.equal(meleeReachProblem(), '');
    // the attack button stops the roll
    const src = readFileSync(new URL('../src/module/prompts/weapon-prompt.mjs', import.meta.url), 'utf8');
    assert.match(src, /const tooFar = meleeReachProblem\(this\.data\);\n\s+if \(tooFar\) return ui\.notifications\.warn\(tooFar\);/);
});

import { tokensAdjacent } from '../src/module/rules/range.mjs';

test('tokensAdjacent: touching squares (diagonal too) are adjacent, one free square between is not; large tokens count by their edges', () => {
    const sq = (x, y, n = 1) => ({ x: x * 100, y: y * 100, w: n * 100, h: n * 100 });
    assert.equal(tokensAdjacent(sq(0, 0), sq(1, 0), 100), true);
    assert.equal(tokensAdjacent(sq(0, 0), sq(1, 1), 100), true);
    assert.equal(tokensAdjacent(sq(0, 0), sq(2, 0), 100), false);
    assert.equal(tokensAdjacent(sq(0, 0), sq(2, 2), 100), false);
    assert.equal(tokensAdjacent(sq(0, 0, 2), sq(2, 0), 100), true); // a 2x2 token touches the square at x = 2
    assert.equal(tokensAdjacent(sq(0, 0, 2), sq(3, 0), 100), false);
    assert.equal(tokensAdjacent(null, sq(1, 0), 100), null);
    assert.equal(tokensAdjacent(sq(0, 0), sq(1, 0), 0), null);
});
