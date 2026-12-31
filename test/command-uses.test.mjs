import test from 'node:test';
import assert from 'node:assert/strict';
import { inspiredBonus, inspiredRecord, shieldHolds, terrifyModifiers, terrifyOutcome, terrifyReach, withShield } from '../src/module/rules/command-uses.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

test('Terrify: +10 for each level of Fear of each side', () => {
    assert.deepEqual(terrifyModifiers({ leaderFear: 0, creatureFear: 3 }), { leader: 0, creature: 30 });
    assert.deepEqual(terrifyModifiers({ leaderFear: 1, creatureFear: 2 }), { leader: 10, creature: 20 });
});
test('Terrify: reach followers without, allies with Inspiring Aura', () => {
    assert.equal(terrifyReach(talentsOf([])), 'followers');
    assert.equal(terrifyReach(talentsOf([{ type: 'talent', name: 'Inspiring Aura' }])), 'allies');
});
test('Terrify: a success beats a failure, equal results go to the GM', () => {
    const ok = { success: true, ruleDos: 2, bonus: 3, roll: 20 };
    const bad = { success: false, ruleDos: 0, bonus: 4, roll: 80 };
    assert.equal(terrifyOutcome({ leader: ok, creature: bad }).outcome, 'success');
    assert.equal(terrifyOutcome({ leader: bad, creature: ok }).outcome, 'failure');
    assert.equal(terrifyOutcome({ leader: bad, creature: { ...bad } }).outcome, 'gm');
});
test('Terrify shield: only against this source and only in the combat it was made in', () => {
    const s = withShield({}, 'A', 'c1');
    assert.equal(shieldHolds(s, 'A', 'c1'), true);
    assert.equal(shieldHolds(s, 'A', 'c2'), false);
    assert.equal(shieldHolds(s, 'B', 'c1'), false);
    assert.equal(shieldHolds(withShield({}, 'A', null), 'A', null), true);
    assert.equal(shieldHolds(withShield({}, 'A', null), 'A', 'c1'), false);
});
test('Inspire: +10 while a record waits', () => {
    assert.equal(inspiredBonus(inspiredRecord({ by: 'X', now: 5 })), 10);
    assert.equal(inspiredBonus(null), 0);
});
