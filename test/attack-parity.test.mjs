import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recursiveUpdate } from '../src/module/rolls/roll-helpers.mjs';
import {
    PanelState, aimIntent, onceAtATime, panelPlacement, rangedFacts, sightIntent, situationToggles, talentIntent, talentViews, tileIntent, toggleIntent, weaponTags,
} from '../src/module/rules/attack-view.mjs';

const fresh = () => ({ action: 'Standard Attack', visibility: 'none', modifiers: { aim: 0, difficulty: 0, modifier: 0 }, talentSelected: {}, braced: false, targetStunnedManual: false, outnumbering: false, intoMelee: false, eyeOfVengeance: false });
const apply = (data, { field, value }) => { recursiveUpdate(data, { [field]: value }); return data; };

test('a quick control produces exactly the form value (and type) the classic field submits', () => {
    // classic: the select/checkbox name and the value after the data type of the field (Number, Boolean, text)
    const classic = fresh();
    recursiveUpdate(classic, { action: 'Swift Attack', 'modifiers.aim': 20, visibility: 'smoke', 'talentSelected.double-team': true, braced: true, targetStunnedManual: true, outnumbering: true });
    const quick = fresh();
    for (const i of [tileIntent('Swift Attack'), aimIntent('20'), sightIntent('smoke'), talentIntent('double-team', true), toggleIntent('braced', true), toggleIntent('targetStunnedManual', true), toggleIntent('outnumbering', true)]) apply(quick, i);
    assert.deepEqual(quick, classic);
    assert.equal(typeof quick.modifiers.aim, 'number');
    assert.equal(quick.talentSelected['double-team'], true);
});

test('switching a talent on and off again leaves the state as it was', () => {
    const d = fresh();
    apply(d, talentIntent('hatred', true));
    apply(d, talentIntent('hatred', false));
    assert.deepEqual(d, Object.assign(fresh(), { talentSelected: { hatred: false } }));
});

test('the quick controls never roll, book or write: only the original field is set', () => {
    const src = readFileSync(new URL('../src/module/prompts/weapon-prompt.mjs', import.meta.url), 'utf8');
    const start = src.indexOf('    _drive(');
    const end = src.indexOf('    get _panel()');
    const block = src.slice(start, end);
    for (const forbidden of ['_performAttack', 'performActionAndSendToChat', 'setFlag', 'actor.update', 'guardAction', 'rollCheck', 'claimPending']) assert.ok(!block.includes(forbidden), forbidden);
    // cancel only closes the window
    const cancel = src.slice(src.indexOf('async _cancelAttack'), src.indexOf('/** a second click'));
    assert.match(cancel, /await this\.close\(\)/);
    for (const forbidden of ['setFlag', 'update(', 'guardAction', 'claim']) assert.ok(!cancel.includes(forbidden), forbidden);
    // there is one roll entry for both views
    assert.equal((src.match(/this\._performAttack\(\)/g) ?? []).length, 1);
    assert.match(src, /_rollAttack = onceAtATime/);
});

test('double click guard: one run at a time, and an error unlocks without a retry', async () => {
    let runs = 0;
    let release;
    const gate = new Promise((r) => { release = r; });
    const roll = onceAtATime(async () => { runs++; await gate; return 'done'; });
    const first = roll();
    const second = roll();
    assert.equal(await second, undefined);
    release();
    assert.equal(await first, 'done');
    assert.equal(runs, 1);
    let calls = 0;
    const failing = onceAtATime(async () => { calls++; throw new Error('x'); });
    await assert.rejects(failing());
    await assert.rejects(failing());
    assert.equal(calls, 2);
});

test('two windows hold their own panel state; a redraw keeps tab, filter and scroll; nothing of a roll is persisted', () => {
    const a = new PanelState({ open: true, tab: 'talents' });
    const b = new PanelState();
    a.filter = 'hat'; a.scroll = 120;
    assert.deepEqual([b.open, b.tab, b.filter, b.scroll], [false, 'options', '', 0]);
    assert.deepEqual(a.toJSON(), { open: true, tab: 'talents' });
    assert.equal(new PanelState({ tab: 'nonsense' }).tab, 'options');
    // a redraw reads the same object again
    assert.deepEqual([a.tab, a.filter, a.scroll], ['talents', 'hat', 120]);
    assert.equal(a.setTab('modifiers').tab, 'modifiers');
    assert.equal(a.setTab('bogus').tab, 'modifiers');
});

test('panel placement: right, moved left or overlay depending on the room (sidebar and UI scale count)', () => {
    assert.equal(panelPlacement({ left: 100, viewport: 1920, sidebar: 300 }).mode, 'right');
    const shifted = panelPlacement({ left: 900, viewport: 1920, sidebar: 300 });
    assert.equal(shifted.mode, 'shift');
    assert.ok(shifted.left + 860 <= 1920 - 300);
    assert.equal(panelPlacement({ left: 0, viewport: 1024, sidebar: 300 }).mode, 'overlay');
    assert.equal(panelPlacement({ left: 0, viewport: 1366, sidebar: 300 }).mode, 'right');
    assert.equal(panelPlacement({ left: 400, viewport: 1366, sidebar: 300 }).mode, 'shift');
    // 125 % UI scale needs more room
    assert.equal(panelPlacement({ left: 0, viewport: 1366, sidebar: 0, scale: 1 }).mode, 'right');
    assert.notEqual(panelPlacement({ left: 400, viewport: 1366, sidebar: 0, scale: 1.25 }).mode, 'right');
    const o = panelPlacement({ left: 0, viewport: 800 });
    assert.equal(o.width, 520);
});

test('situation switches: a state found by itself is shown as automatic and cannot be switched (never counted twice)', () => {
    const auto = situationToggles({ stunned: { source: 'auto' }, weapon: { isMelee: true } });
    const stunned = auto.find((t) => t.field === 'targetStunnedManual');
    assert.deepEqual([stunned.auto, stunned.pressed], [true, true]);
    const manual = situationToggles({ stunned: { source: 'manual' }, targetStunnedManual: true, weapon: { isRanged: true }, heavyText: 'x', intoMelee: true });
    assert.deepEqual(manual.map((t) => t.field), ['targetStunnedManual', 'intoMelee', 'braced']);
    assert.equal(new Set(manual.map((t) => t.field)).size, manual.length);
    // Outnumbering is no switch any more: the compact dialog has its own 0 / +10 / +20 control (2:1, 3:1+)
    assert.deepEqual(situationToggles({ weapon: { isMelee: true } }).map((t) => t.field), ['targetStunnedManual']);
    const tpl = readFileSync(new URL('../src/templates/prompt/weapon-roll-prompt.hbs', import.meta.url), 'utf8');
    for (const v of ['0', '10', '20']) assert.match(tpl, new RegExp(`data-field="outnumbering" data-value="${v}"`));
});

test('weapon tags: three shown, the rest as +N with the names; ranged facts hold only what the system has', () => {
    const items = ['A', 'B', 'C', 'D', 'E'].map((name) => ({ name, isWeaponModification: true }));
    const t = weaponTags(items);
    assert.deepEqual([t.shown.length, t.more, t.moreTitle], [3, 2, 'D, E']);
    assert.deepEqual(weaponTags([]).shown, []);
    assert.equal(rangedFacts({ weapon: { isRanged: false } }), null);
    const f = rangedFacts({ weapon: { isRanged: true, usesAmmo: true, system: { clip: { value: 24, max: 30 } } }, ammoText: 'Hotshot', distance: 12.34, rangeName: 'Short Range', rangeBonus: 10, status: 'Jammed' });
    assert.deepEqual(f, { magazine: '24 / 30', ammo: 'Hotshot', status: 'Jammed', distance: '12.3 m', range: 'Short Range (+10)' });
    assert.equal(rangedFacts({ weapon: { isRanged: true, usesAmmo: false, system: {} } }).magazine, '');
});

test('talent bar for 0, 1, 5, 6, 7, 12 and 25 talents', () => {
    const mk = (n) => Array.from({ length: n }, (_, i) => ({ tick: `t${i}`, name: `T${i}` }));
    const shape = (n) => { const v = talentViews(mk(n)); return [v.count, v.quick.length, v.more]; };
    assert.deepEqual([0, 1, 5, 6, 7, 12, 25].map(shape), [[0, 0, 0], [1, 1, 0], [5, 5, 0], [6, 6, 0], [7, 5, 2], [12, 5, 7], [25, 5, 20]]);
});

test('the window works out the modifier total before it draws (else the result panel shows a false "adjustment")', () => {
    const src = readFileSync(new URL('../src/module/prompts/weapon-prompt.mjs', import.meta.url), 'utf8');
    const prepare = src.slice(src.indexOf('async _prepareContext'), src.indexOf('this.data.ui = {'));
    // since the shared projection: the window draws from attackPreview(), which works out the total itself (on a view, the form is not touched)
    assert.match(prepare, /await this\.data\.attackPreview\(\)/);
    const rd = readFileSync(new URL('../src/module/rolls/roll-data.mjs', import.meta.url), 'utf8');
    const preview = rd.slice(rd.indexOf('async attackPreview()'), rd.indexOf('async finalize()'));
    assert.match(preview, /await view\.calculateTotalModifiers\(\)/);
});
