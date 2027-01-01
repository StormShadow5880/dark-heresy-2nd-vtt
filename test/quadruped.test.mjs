import test from 'node:test';
import assert from 'node:assert/strict';
import { quadrupedMovement } from '../src/module/rules/size.mjs';

test('Quadruped: AgB 4 with four legs moves 8, with six legs 10, with eight legs 12 (2 m per COMPLETE pair of legs beyond four)', () => {
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: false }), null);
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 0 }).movement.half, 8);
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 4 }).movement.half, 8);
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 5 }).movement.half, 8); // five legs: no complete pair yet
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 6 }).movement.half, 10);
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 8 }).movement.half, 12);
    assert.equal(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true, level: 7 }).movement.half, 10);
    assert.deepEqual(quadrupedMovement({ agilityBonus: 4, size: 4, hasQuadruped: true }).movement, { half: 8, full: 16, charge: 24, run: 48 });
});
