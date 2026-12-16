import test from 'node:test';
import assert from 'node:assert/strict';

const setPath = (obj, path, value) => {
    const keys = path.split('.');
    let o = obj;
    keys.slice(0, -1).forEach((k) => { o = o[k] ??= {}; });
    const last = keys.at(-1);
    if (last.startsWith('-=')) delete o[last.slice(2)]; else o[last] = value;
};
const journals = [];
class FakeJournal {
    constructor(d) { Object.assign(this, { flags: d.flags ?? {}, ownership: d.ownership }); }
    getFlag(scope, key) { return key.split('.').reduce((o, k) => o?.[k], this.flags?.[scope]); }
    async update(obj) { for (const [k, v] of Object.entries(obj)) setPath(this, k, v); }
}
const tokens = [];
const scene = { id: 's1', uuid: 'Scene.s1', grid: { size: 100 }, dimensions: { sceneX: 0, sceneY: 0, sceneWidth: 2000, sceneHeight: 2000 }, tokens: tokens, async createEmbeddedDocuments(type, data) { const out = data.map((d, i) => ({ id: `t${tokens.length + i}`, actorId: d.actorId, hidden: d.hidden, getFlag: (s, k) => d.flags?.[s]?.[k], ...d })); tokens.push(...out); return out; } };
scene.tokens[Symbol.iterator] = Array.prototype[Symbol.iterator];
const actor = { id: 'n1', uuid: 'Actor.n1', name: 'Servitor', async getTokenDocument(pos) { return { toObject: () => ({ actorId: 'n1', ...pos, flags: {} }) }; } };
const combatants = [];
const combat = { id: 'c1', scene: { id: 's1' }, combatants: combatants, getFlag: () => [], setFlag: async () => {}, async createEmbeddedDocuments(t, d) { combatants.push(...d.map((x, i) => ({ tokenId: x.tokenId, id: `cb${combatants.length + i}` }))); return d; } };
globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };
globalThis.JournalEntry = { create: async (d) => { const j = new FakeJournal(d); journals.push(j); return j; } };
const notes = { w: [], i: [] };
globalThis.ui = { notifications: { warn: (m) => notes.w.push(m), info: (m) => notes.i.push(m), error() {} } };
globalThis.canvas = { scene, stage: { pivot: { x: 1000, y: 1000 } } };
globalThis.Hooks = { on() {} };
globalThis.Folder = { create: async (d) => ({ id: 'f1', ...d }) };
globalThis.Combat = { create: async () => combat };
globalThis.game = { user: { isGM: true, id: 'gm' }, i18n: { lang: 'en', localize: (k) => k, format: (k) => k }, journal: { find: (f) => journals.find(f) }, folders: [], actors: [], scenes: [scene], combats: [combat], users: { activeGM: { id: 'gm' } } };
globalThis.fromUuid = async (u) => (u === 'Scene.s1' ? scene : u === 'Actor.n1' ? actor : null);
globalThis.fromUuidSync = () => null;
globalThis.foundry = { utils: { randomID: (n = 8) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, 'x'), deepClone: (o) => JSON.parse(JSON.stringify(o)), escapeHTML: String }, applications: { api: { DialogV2: {}, ApplicationV2: class {} }, instances: new Map() } };

const store = await import('../src/module/tactica/store.mjs');
const sc = await import('../src/module/tactica/scene.mjs');
const enc = await import('../src/module/tactica/encounter.mjs');

const makePlan = async () => {
    const p = store.blankPlan('Hangar');
    enc.addEntry(p, { uuid: 'Actor.n1', name: 'Servitor', role: 'troop', tv: 5, origin: 'campaign' });
    enc.addEntry(p, { uuid: 'Actor.n1', name: 'Servitor', role: 'troop', tv: 5, origin: 'campaign' });
    enc.addEntry(p, { uuid: 'Actor.gone', name: 'Verschwunden', role: 'troop', tv: 3 });
    await store.savePlan(p);
    return p;
};

test('scene preparation creates the tokens once; a second run (double click, second GM) creates nothing', async () => {
    const p = await makePlan();
    const opts = { scene: 'Scene.s1', wave: 'w1', placement: 'center', hidden: true };
    const r1 = await sc.executePrepare(p.id, opts);
    assert.equal(r1.created.length, 2);
    assert.deepEqual(r1.unresolved, ['Actor.gone']);
    assert.ok(tokens.every((t) => t.hidden === true), 'hidden placement is the default');
    const again = await sc.executePrepare(p.id, opts);
    assert.equal(again.created.length, 0);
    assert.equal(tokens.length, 2);
    const saved = store.getPlan(p.id);
    assert.equal(saved.waves[0].prepared.status, 'done');
});

test('a wave that is being prepared right now is refused (claim), the plan stays intact', async () => {
    const p = await makePlan();
    const plan = store.getPlan(p.id);
    plan.waves[0].prepared = { status: 'running', claim: 'other', at: Date.now(), by: 'gm2' };
    await store.savePlan(plan);
    const before = tokens.length;
    await sc.executePrepare(p.id, { scene: 'Scene.s1', wave: 'w1', placement: 'center', hidden: true });
    assert.equal(tokens.length, before);
    assert.ok(notes.w.includes('DH2.Tactica.AlreadyRunning'));
});

test('add to combat: every token once, an existing combat is kept, nothing is started', async () => {
    const p = await makePlan();
    await sc.executePrepare(p.id, { scene: 'Scene.s1', wave: 'w1', placement: 'center', hidden: true });
    const first = await sc.addWaveToCombat(p.id, 'w1');
    const second = await sc.addWaveToCombat(p.id, 'w1');
    assert.ok(first.added > 0);
    assert.equal(second.added, 0);
    assert.equal(new Set(combatants.map((c) => c.tokenId)).size, combatants.length);
    assert.equal(combat.started, undefined);
});

test('a player can not prepare a scene', async () => {
    game.user.isGM = false;
    const r = await sc.executePrepare('x', { scene: 'Scene.s1', wave: 'w1' });
    game.user.isGM = true;
    assert.equal(r, null);
});
