import test from 'node:test';
import assert from 'node:assert/strict';
import { bulwarkDamage, fearRow, rowText, stillToRoll } from '../src/module/rules/fear-request.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...n) => talentsOf(n.map((name) => ({ type: 'talent', name })));

test('Bulwark of Faith: 1 damage per degree, only with the talent, against a Daemon, after a passed test', () => {
    assert.equal(bulwarkDamage({ talents: t('Bulwark of Faith'), daemonic: true, passed: true, degrees: 3 }), 3);
    assert.equal(bulwarkDamage({ talents: t(), daemonic: true, passed: true, degrees: 3 }), 0);
    assert.equal(bulwarkDamage({ talents: t('Bulwark of Faith'), daemonic: false, passed: true, degrees: 3 }), 0);
    assert.equal(bulwarkDamage({ talents: t('Bulwark of Faith'), daemonic: true, passed: false, degrees: 3 }), 0);
});

test('Fear rows: texts per outcome, the Bulwark button only with damage', () => {
    assert.match(rowText(fearRow({ name: 'A', status: 'immune' })), /From Beyond/);
    assert.match(rowText(fearRow({ name: 'A', status: 'skipped' })), /Jaded/);
    assert.match(rowText(fearRow({ name: 'A', status: 'passed', roll: 20, target: 40, degrees: 2 })), /passed \(2 degrees\)/);
    assert.match(rowText(fearRow({ name: 'A', status: 'failed', roll: 80, target: 40, failedBy: 1, table: 'Fear table d100 + 0 = 12: x' })), /failed by 1 degree\. Fear table/);
    assert.equal(fearRow({ name: 'A', status: 'passed', bulwark: 0 }).bulwark, null);
    assert.deepEqual(fearRow({ name: 'A', status: 'passed', bulwark: 2 }).bulwark, { damage: 2, applied: false });
});

test('Fear request: who still has to roll', () => {
    assert.deepEqual(stillToRoll(['a', 'b', 'src'], { a: {} }, 'src'), ['b']);
    assert.deepEqual(stillToRoll(['a'], { a: {} }, 'src'), []);
});
