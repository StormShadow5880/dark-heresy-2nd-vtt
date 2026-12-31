import test from 'node:test';
import assert from 'node:assert/strict';
import { purityApplies } from '../src/module/rules/sanctic-purity.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const has = talentsOf([{ type: 'talent', name: 'Sanctic Purity' }]);
test('Sanctic Purity: only with the talent, a Sanctic Daemonology power and a Phenomena result', () => {
    assert.equal(purityApplies({ talents: has, discipline: 'Sanctic Daemonology' }), true);
    assert.equal(purityApplies({ talents: has, discipline: 'sanctic daemonology ' }), true);
    assert.equal(purityApplies({ talents: has, discipline: 'Telepathy' }), false);
    assert.equal(purityApplies({ talents: has, discipline: 'Sanctic Daemonology', kind: 'perils' }), false);
    assert.equal(purityApplies({ talents: talentsOf([]), discipline: 'Sanctic Daemonology' }), false);
});
