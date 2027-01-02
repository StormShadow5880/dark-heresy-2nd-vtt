import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { calculateRangeNameAndBonus } from '../src/module/rules/range.mjs';

const melee = (distance) => { const rd = { weapon: { isMelee: true }, distance }; calculateRangeNameAndBonus(rd); return rd; };

test('melee: a target beyond reach gives a warning, within reach none', () => {
    assert.equal(melee(1).reachNote, '');
    assert.equal(melee(3).reachNote, '');
    assert.match(melee(8).reachNote, /8 m away/);
    assert.equal(melee(8).rangeBonus, 0);
});

import { meleeReachProblem, MELEE_REACH } from '../src/module/rules/range.mjs';

test('T001: a melee blow beyond reach is REFUSED (not only warned); a Charge, a ranged weapon and an attack without a target are not blocked', () => {
    const w = { isMelee: true };
    assert.equal(meleeReachProblem({ weapon: w, distance: MELEE_REACH, action: 'Standard Attack' }), '');
    assert.match(meleeReachProblem({ weapon: w, distance: 3.1, action: 'Standard Attack' }), /within reach/);
    assert.match(meleeReachProblem({ weapon: w, distance: 8, action: 'All Out Attack' }), /8 m away/);
    assert.equal(meleeReachProblem({ weapon: w, distance: 8, action: 'Charge' }), '');
    assert.equal(meleeReachProblem({ weapon: w, distance: 0, action: 'Standard Attack' }), ''); // no target measured
    assert.equal(meleeReachProblem({ weapon: { isMelee: false }, distance: 50, action: 'Standard Attack' }), '');
    assert.equal(meleeReachProblem(), '');
    // the attack button stops the roll
    const src = readFileSync(new URL('../src/module/prompts/weapon-prompt.mjs', import.meta.url), 'utf8');
    assert.match(src, /const tooFar = meleeReachProblem\(this\.data\);\n\s+if \(tooFar\) return ui\.notifications\.warn\(tooFar\);/);
});
