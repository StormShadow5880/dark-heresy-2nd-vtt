import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shootIntoMeleeModifier } from '../src/module/rules/shoot-into-melee.mjs';
import { parseTalent } from '../src/module/rules/talent-query.mjs';

test('shooting into a melee is -20, the talent Target Selection removes it, not chosen means nothing', () => {
    assert.equal(shootIntoMeleeModifier({ chosen: false }).malus, 0);
    assert.equal(shootIntoMeleeModifier({ chosen: true }).malus, -20);
    assert.equal(shootIntoMeleeModifier({ chosen: true, talents: [parseTalent('Target Selection')] }).malus, 0);
});
