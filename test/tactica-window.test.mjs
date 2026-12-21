import test from 'node:test';
import assert from 'node:assert/strict';

/* ---- a small fake Foundry: journal with flags, actors, packs, scenes ---- */
const setPath = (obj, path, value) => {
    const keys = path.split('.');
    let o = obj;
    keys.slice(0, -1).forEach((k) => { o = o[k] ??= {}; });
    const last = keys.at(-1);
    if (last.startsWith('-=')) delete o[last.slice(2)]; else o[last] = value;
};
const journals = [];
class FakeJournal {
    constructor(data) { Object.assign(this, { name: data.name, ownership: data.ownership, flags: data.flags ?? {} }); }
    getFlag(scope, key) { return key.split('.').reduce((o, k) => o?.[k], this.flags?.[scope]); }
    async update(obj) { for (const [k, v] of Object.entries(obj)) setPath(this, k, v); }
}
const actors = [];
const mkActor = (id, type, o = {}) => ({ id, uuid: `Actor.${id}`, name: o.name ?? id, img: '', type, hasPlayerOwner: type === 'acolyte', items: [], effects: [], _source: { system: { experience: { used: o.used ?? null }, threatLevel: o.tv } }, system: { experience: { used: o.used ?? null }, wounds: { value: 5, max: 10 }, fatigue: { value: 0 }, faction: o.faction ?? '', subfaction: '', type: o.role ?? '', threatLevel: o.tv, characteristics: {}, skills: {} } });
globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };
globalThis.JournalEntry = { create: async (d) => { const j = new FakeJournal(d); journals.push(j); return j; } };
globalThis.ui = { notifications: { warn() {}, info() {}, error() {} } };
globalThis.game = { user: { isGM: true, id: 'gm', getFlag: () => [], setFlag: async () => {} }, i18n: { lang: 'en', localize: (k) => k, format: (k) => k }, journal: { find: (f) => journals.find(f) }, actors: Object.assign(actors, { get: (id) => actors.find((a) => a.id === id) }), users: [], packs: [], scenes: [], settings: { get: () => true } };
globalThis.fromUuidSync = (u) => actors.find((a) => a.uuid === u) ?? null;
globalThis.fromUuid = async (u) => fromUuidSync(u);
class FakeApp { static DEFAULT_OPTIONS = {}; render() { foundry.applications.instances.set(this.constructor.DEFAULT_OPTIONS.id, this); return Promise.resolve(this); } }
globalThis.foundry = {
    utils: { randomID: (n = 8) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, 'x'), deepClone: (o) => JSON.parse(JSON.stringify(o)), escapeHTML: (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), parseUuid: () => ({}) },
    applications: { api: { ApplicationV2: FakeApp, DialogV2: {} }, instances: new Map() },
};
globalThis.Hooks = { on() {} };

const store = await import('../src/module/tactica/store.mjs');
const world = await import('../src/module/tactica/world.mjs');
const { TacticaWindow } = await import('../src/module/tactica/window.mjs');
const enc = await import('../src/module/tactica/encounter.mjs');

[['p1', 4500], ['p2', 4800], ['p3', 4200], ['p4', 4600], ['p5', 4400]].forEach(([id, used]) => actors.push(mkActor(id, 'acolyte', { name: id, used })));
actors.push(mkActor('n1', 'npc', { name: 'Wartungsservitor', tv: 5, role: 'troop', faction: 'Mechanicus' }), mkActor('n2', 'npc', { name: 'Kampfservitor', tv: 9, role: 'elite' }), mkActor('n3', 'npc', { name: 'Unbewertet', tv: 0, role: '' }));

test('spent XP is read from the sheet value; unspent XP does not count; missing stays missing', () => {
    assert.equal(world.spentXp(actors[0]), 4500);
    assert.equal(world.spentXp(mkActor('x', 'acolyte', { used: null })), null);
    assert.equal(world.spentXp(mkActor('y', 'acolyte', { used: 0 })), 0);
});

test('enemy index: a number on the actor is a campaign entry, a 0 means unrated, the SL value wins and the original stays', async () => {
    let rows = await world.enemyIndex({ refresh: true });
    const by = (n) => rows.find((r) => r.name === n);
    assert.deepEqual([by('Wartungsservitor').tv, by('Wartungsservitor').origin, by('Wartungsservitor').role], [5, 'campaign', 'troop']);
    assert.deepEqual([by('Unbewertet').tv, by('Unbewertet').origin], [null, null]);
    await store.setOverride('Actor.n1', { tv: 7, role: 'elite', source: 'manual' });
    rows = await world.enemyIndex({ refresh: true });
    const w = rows.find((r) => r.name === 'Wartungsservitor');
    assert.deepEqual([w.tv, w.origin, w.original, w.overridden, w.role], [7, 'manual', 5, true, 'elite']);
    assert.equal(actors.find((a) => a.id === 'n1').system.threatLevel, 5, 'the actor itself is untouched');
    await store.clearOverride('Actor.n1');
    rows = await world.enemyIndex({ refresh: true });
    assert.equal(rows.find((r) => r.name === 'Wartungsservitor').tv, 5);
});

test('plans live in a journal nobody but the GM can see; a player gets nothing and can not write', async () => {
    const plan = store.blankPlan('Test');
    await store.savePlan(plan);
    assert.equal(journals[0].ownership.default, 0);
    assert.equal(store.listPlans().length, 1);
    const copy = await store.copyPlan(plan.id);
    assert.notEqual(copy.id, plan.id);
    assert.equal(store.listPlans().length, 2);
    game.user.isGM = false;
    assert.deepEqual(store.listPlans(), []);
    assert.equal(store.getPlan(plan.id), null);
    await assert.rejects(() => store.savePlan(plan));
    await assert.rejects(() => store.setOverride('Actor.n1', { tv: 1 }));
    game.user.isGM = true;
    await store.deletePlan(copy.id);
    assert.equal(store.listPlans().length, 1);
});

test('the window shows the acceptance example: 5 PCs, 22,500 XP, TT 50, 7 enemies, 50 / 50, 100 %', async () => {
    const w = new TacticaWindow();
    const plan = store.blankPlan('Maschinenkathedrale');
    plan.groupUuids = ['p1', 'p2', 'p3', 'p4', 'p5'].map((id) => `Actor.${id}`);
    const s = { uuid: 'Actor.n1', name: 'Wartungsservitor', role: 'troop', tv: 5, origin: 'campaign' };
    for (let i = 0; i < 4; i++) enc.addEntry(plan, s);
    const k = { uuid: 'Actor.n2', name: 'Kampfservitor', role: 'elite', tv: 9, origin: 'campaign' };
    enc.addEntry(plan, k); enc.addEntry(plan, k);
    enc.addEntry(plan, { uuid: 'Actor.t', name: 'Techpriester', role: 'elite', tv: 12, origin: 'campaign' });
    await store.savePlan(plan);
    const html = await w._renderHTML();
    for (const needle of ['Tactica Imperialis', 'imp-hero', 'DH2.Tactica.Tab.planner', '>5</span>', 'value="Maschinenkathedrale"', '50 / 50', '7 DH2.Tactica.EnemyCount', '100 %']) assert.ok(html.includes(needle), needle);
    assert.ok(html.includes('22,500') || html.includes('22500'), 'total XP');
    assert.ok(/Avg|AvgXp/.test(html) && html.includes('× 10'));
    assert.ok(!html.includes('NaN') && !html.includes('undefined'));
    await TacticaWindow.open('database');
    const db = await foundry.applications.instances.get('dh-tactica')._renderHTML();
    for (const needle of ['Wartungsservitor', 'Kampfservitor', 'DH2.Tactica.Origin.campaign', 'DH2.Tactica.Unrated']) assert.ok(db.includes(needle), needle);
    await TacticaWindow.open('threat');
    const th = await foundry.applications.instances.get('dh-tactica')._renderHTML();
    assert.ok(th.includes('DH2.Tactica.NoCalibration') && th.includes('DH2.Tactica.RefTemplate'));
    assert.ok(!th.includes('NaN') && !db.includes('NaN'));
});

test('a player never gets the window content', async () => {
    game.user.isGM = false;
    const html = await new TacticaWindow()._renderHTML();
    game.user.isGM = true;
    assert.ok(html.includes('GmOnly'));
    assert.ok(!html.includes('Maschinenkathedrale'));
});
