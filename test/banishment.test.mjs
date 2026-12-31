import test from 'node:test';
import assert from 'node:assert/strict';
import { banishmentPenalty, banishmentRadius, banishmentStart, isDaemon } from '../src/module/rules/banishment.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

test('Rites of Banishment: radius is twice the Willpower Bonus', () => {
    assert.equal(banishmentRadius(4), 8);
    assert.equal(banishmentRadius(0), 0);
});
test('Rites of Banishment: -10 on Willpower tests of Daemons within the radius, not stacking', () => {
    assert.equal(banishmentPenalty({ daemon: true, charKey: 'willpower', records: [{ distance: 6, radius: 8 }] }), -10);
    assert.equal(banishmentPenalty({ daemon: true, charKey: 'willpower', records: [{ distance: 6, radius: 8 }, { distance: 2, radius: 6 }] }), -10);
    assert.equal(banishmentPenalty({ daemon: true, charKey: 'willpower', records: [{ distance: 9, radius: 8 }] }), 0);
    assert.equal(banishmentPenalty({ daemon: false, charKey: 'willpower', records: [{ distance: 1, radius: 8 }] }), 0);
    assert.equal(banishmentPenalty({ daemon: true, charKey: 'strength', records: [{ distance: 1, radius: 8 }] }), 0);
    assert.equal(isDaemon(['Daemonic', 'Fear']), true);
    assert.equal(isDaemon(['Fear']), false);
});
test('Rites of Banishment: needs the talent, once per round', () => {
    const t = talentsOf([{ type: 'talent', name: 'Rites of Banishment' }]);
    assert.equal(banishmentStart({ talents: t }).ok, true);
    assert.equal(banishmentStart({ talents: t, active: true }).ok, false);
    assert.equal(banishmentStart({ talents: talentsOf([]) }).ok, false);
});
