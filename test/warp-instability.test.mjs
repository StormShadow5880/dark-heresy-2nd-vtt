import test from 'node:test';
import assert from 'node:assert/strict';
import { hasWarpInstability, instabilityResult, watchStep } from '../src/module/rules/warp-instability.mjs';

test('Warp Instability: damage, its next turn begins, that turn ends: then the question', () => {
    let s = watchStep(null, 'damage');
    assert.equal(s.state, 'hit');
    assert.equal(watchStep('hit', 'turn-end').ask, false);   // the turn it was hit in is not its next turn
    s = watchStep('hit', 'turn-begin');
    assert.equal(s.state, 'begun');
    const end = watchStep('begun', 'turn-end');
    assert.equal(end.ask, true);
    assert.equal(end.state, null);
    assert.equal(watchStep(null, 'turn-end').ask, false);
    assert.equal(watchStep(null, 'turn-begin').state, null);
});
test('Warp Instability: 1 damage plus 1 per degree of failure; the limit is the wounds', () => {
    assert.deepEqual(instabilityResult({ success: false, ruleDof: 2, wounds: 10 }), { damage: 3, banished: false });
    assert.equal(instabilityResult({ success: false, ruleDof: 2, wounds: 3 }).banished, true);
    assert.equal(instabilityResult({ success: false, ruleDof: 2, wounds: 4 }).banished, false);
    assert.deepEqual(instabilityResult({ success: true, ruleDof: 0, wounds: 3 }), { damage: 0, banished: false });
    assert.equal(hasWarpInstability(['Fear', 'Warp Instability']), true);
    assert.equal(hasWarpInstability(['Fear']), false);
});
