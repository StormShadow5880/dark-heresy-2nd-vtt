import test from 'node:test';
import assert from 'node:assert/strict';
import { bodyguardNote, bodyguardReach, bodyguardStatus } from '../src/module/rules/bodyguard.mjs';
import { talentsOf } from '../src/module/rules/talent-query.mjs';

const t = (...names) => talentsOf(names.map((name) => ({ type: 'talent', name })));
const base = { talents: t('Bodyguard'), guardUuid: 'C', targetUuid: 'B', attackerUuid: 'A', rowState: 'open' };

test('Bodyguard: only with the talent, only for an open hit, only once, never for oneself or for the attacker', () => {
    assert.equal(bodyguardStatus(base).ok, true);
    assert.equal(bodyguardStatus({ ...base, talents: t() }).ok, false);
    assert.equal(bodyguardStatus({ ...base, rowState: 'done' }).ok, false);
    assert.equal(bodyguardStatus({ ...base, alreadyGuarded: true }).ok, false);
    assert.equal(bodyguardStatus({ ...base, guardUuid: 'B' }).ok, false);
    assert.equal(bodyguardStatus({ ...base, guardUuid: 'A' }).ok, false);
});

test('Bodyguard: the reach is a warning only, an unknown distance never warns', () => {
    assert.equal(bodyguardReach({ distance: 3, half: 4 }).inReach, true);
    const far = bodyguardReach({ distance: 9, half: 4 });
    assert.equal(far.inReach, false);
    assert.match(far.warning, /9 m.*4 m/);
    assert.equal(bodyguardReach({ distance: NaN, half: 4 }).inReach, true);
    assert.equal(bodyguardReach({ distance: 5, half: undefined }).inReach, true);
});

test('Bodyguard: the note names both and says the damage is assigned by hand; a melee attack mentions the Parry', () => {
    const n = bodyguardNote({ guard: 'Cassius', target: 'Brun', melee: false });
    assert.match(n, /Cassius steps in/);
    assert.match(n, /not against Brun/);
    assert.doesNotMatch(n, /Parry/);
    assert.match(bodyguardNote({ guard: 'Cassius', target: 'Brun', melee: true }), /may also Parry/);
});
