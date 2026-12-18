import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const tv = await import('../src/module/tactica/threat-validation.mjs');

test('threat level view: validated only with a matching stamp, otherwise unvalidated; 0 means none', () => {
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, { tv: 12 }), { value: 12, state: 'validated' });
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, { tv: 10 }), { value: 12, state: 'unvalidated' });
    assert.deepEqual(tv.threatView({ threatLevel: 12 }, undefined), { value: 12, state: 'unvalidated' });
    assert.deepEqual(tv.threatView({ threatLevel: 0 }, { tv: 0 }), { value: null, state: 'none' });
    assert.deepEqual(tv.threatView({}, undefined), { value: null, state: 'none' });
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
