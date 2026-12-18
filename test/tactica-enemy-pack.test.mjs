import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const tv = await import('../src/module/tactica/threat-validation.mjs');

test('threat level view: validated only with a matching stamp, otherwise unvalidated; 0 means none', () => {
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, { tv: 12, origin: 'estimate' }), { value: 12, state: 'validated', origin: 'estimate' });
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, { tv: 12 }), { value: 12, state: 'validated', origin: 'manual' });
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, { tv: 10, origin: 'rulebook' }), { value: 12, state: 'unvalidated', origin: null });
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, undefined), { value: 12, state: 'unvalidated', origin: null });
    assert.deepEqual(tv.threatView({ threatLevel: 0 }, { tv: 0 }), { value: null, state: 'none', origin: null });
    assert.deepEqual(tv.threatView({}, undefined), { value: null, state: 'none', origin: null });
});

test('what backs a validation: reference (rulebook), estimate, otherwise manual', () => {
    assert.equal(tv.originOfValidation({ current: { origin: 'rulebook', tv: 8 }, est: { ok: true, tv: 9 }, final: 8 }), 'rulebook');
    assert.equal(tv.originOfValidation({ current: { origin: 'rulebook', tv: 8 }, est: { ok: true, tv: 9 }, final: 9 }), 'estimate');
    assert.equal(tv.originOfValidation({ current: { origin: 'campaign', tv: 8 }, est: { ok: false }, final: 8 }), 'manual');
    assert.equal(tv.originOfValidation({ current: null, est: null, final: 5 }), 'manual');
});

test('one source: a validated value beats the separate SL value; without a matching stamp the SL value still wins', async () => {
    const { resolveTv } = await import('../src/module/tactica/tv.mjs');
    const override = { tv: 15, source: 'manual' };
    const a = resolveTv({ override, systemTv: 12, systemRole: 'elite', validated: { tv: 12, origin: 'estimate' } });
    assert.deepEqual([a.tv, a.origin, a.validated, a.overridden], [12, 'estimate', true, false]);
    assert.equal(resolveTv({ override, systemTv: 12, validated: { tv: 10, origin: 'estimate' } }).tv, 15);
    assert.equal(resolveTv({ override, systemTv: 0, validated: { tv: 12, origin: 'manual' } }).tv, 15);
    assert.equal(resolveTv({ systemTv: 12, validated: { tv: 12, origin: 'manual' } }).origin, 'manual');
});

test('role: a new NPC has no role (not troop), so an estimate is not limited to troop profiles', async () => {
    const tpl = JSON.parse(fs.readFileSync(new URL('../src/template.json', import.meta.url), 'utf8'));
    assert.equal(tpl.Actor.templates.npc.type, '');
    const { resolveTv } = await import('../src/module/tactica/tv.mjs');
    assert.equal(resolveTv({ systemTv: 5, systemRole: '' }).role, null);
});

test('defence: the armour of the snapshot has the Toughness Bonus taken out (it is its own feature)', async () => {
    const { snapshotOf } = await import('../src/module/tactica/world.mjs');
    const zone = (total) => ({ total });
    const actor = { system: { characteristics: { toughness: { total: 40, bonus: 4 } }, armour: { head: zone(7), body: zone(8), leftArm: zone(4), rightArm: zone(4), leftLeg: zone(4), rightLeg: zone(3) }, wounds: { max: 10 } }, items: [], effects: [] };
    // head, left arm, right arm, body, left leg, right leg: 7 / 4 / 4 / 8 / 4 / 3 minus 4
    assert.deepEqual(snapshotOf(actor).armour, [3, 0, 0, 4, 0, 0]);
});

test('only whole numbers of 1 or more can be validated', () => {
    assert.deepEqual([1, 12, '7'].map(tv.validThreatValue), [true, true, true]);
    assert.deepEqual([0, -3, 2.5, 'x', null].map(tv.validThreatValue), [false, false, false, false, false]);
});

test('manual change of system.threatLevel is stripped, the validation option lets it through', () => {
    const get = (o, k) => k.split('.').reduce((x, p) => x?.[p], o);
    const del = (o) => { delete o.system.threatLevel; };
    const manual = { system: { threatLevel: 99, faction: 'x' } };
    assert.equal(tv.stripManualThreat(manual, {}, get, del), true);
    assert.deepEqual(manual, { system: { faction: 'x' } });
    const tool = { system: { threatLevel: 12 } };
    assert.equal(tv.stripManualThreat(tool, { [tv.VALIDATION_OPTION]: true }, get, del), false);
    assert.equal(tool.system.threatLevel, 12);
    assert.equal(tv.stripManualThreat({ system: { faction: 'x' } }, {}, get, del), false);
});

test('NPC header: threat level is shown read-only, no input; button to store the enemy', () => {
    const header = fs.readFileSync(new URL('../src/templates/actor/dossier/header.hbs', import.meta.url), 'utf8');
    assert.ok(!/name="system\.threatLevel"/.test(header));
    assert.match(header, /dossier-field--threat/);
    assert.match(header, /data-action="storeEnemy"/);
});

test('enemy compendium: folder path faction / role; same name in the same folder is the same enemy', async () => {
    const { folderPathOf, sameEnemy, PACK_ID } = await import('../src/module/tactica/enemy-pack.mjs');
    assert.equal(PACK_ID, 'world.enemies');
    assert.deepEqual(folderPathOf({ faction: ' Arbites ', type: 'Elite' }), ['Arbites', 'elite']);
    assert.deepEqual(folderPathOf({ faction: '', type: 'Brute' }), [null, 'troop']);
    assert.deepEqual(folderPathOf(undefined), [null, 'troop']);
    assert.equal(sameEnemy({ name: 'Arbitrat', folder: 'f1' }, { name: ' arbitrat', folder: 'f1' }), true);
    assert.equal(sameEnemy({ name: 'Arbitrat', folder: 'f1' }, { name: 'Arbitrat', folder: 'f2' }), false);
});

test('texts of the enemy compendium and the threat validation exist in both languages', () => {
    for (const l of ['de', 'en']) {
        const t = JSON.parse(fs.readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8')).DH2.Tactica;
        for (const k of ['EnemyPackLabel', 'NoFaction', 'StoreEnemy', 'StoreEnemyTip', 'StoreTitle', 'StoreText', 'StoreCopy', 'StoreMove', 'Cancel', 'Stored', 'ReplaceText', 'PackLocked', 'StoreAllDone', 'Validate', 'ValidateTip', 'Validated', 'ValidateFailed', 'ThreatValidated', 'ThreatUnvalidated', 'ThreatUnvalidatedShort', 'ThreatNone', 'ThreatManualBlocked']) assert.ok(t[k], `${l}: ${k}`);
    }
});
