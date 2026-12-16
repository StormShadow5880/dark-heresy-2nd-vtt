import fs from 'node:fs';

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
const LANG = process.argv[2] || 'de';
const L = JSON.parse(fs.readFileSync(`src/lang/${LANG}.json`, 'utf8'));
const lookup = (k) => k.split('.').reduce((o, p) => o?.[p], L) ?? k;
const fmt = (k, d) => lookup(k).replace(/\{(\w+)\}/g, (m, n) => d?.[n] ?? m);
globalThis.game = { user: { isGM: true, id: 'gm', getFlag: () => [], setFlag: async () => {} }, i18n: { lang: LANG, localize: lookup, format: fmt }, journal: { find: (f) => journals.find(f) }, actors: Object.assign(actors, { get: (id) => actors.find((a) => a.id === id) }), users: [], packs: [], scenes: [{ uuid: 'Scene.s', name: 'Codex Ferreus' }], settings: { get: () => true } };
globalThis.fromUuidSync = (u) => actors.find((a) => a.uuid === u) ?? null;
globalThis.fromUuid = async (u) => fromUuidSync(u);
class FakeApp { static DEFAULT_OPTIONS = {}; render() { foundry.applications.instances.set(this.constructor.DEFAULT_OPTIONS.id, this); return Promise.resolve(this); } }
globalThis.foundry = {
    utils: { randomID: (n = 8) => Math.random().toString(36).slice(2, 2 + n).padEnd(n, 'x'), deepClone: (o) => JSON.parse(JSON.stringify(o)), escapeHTML: (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), parseUuid: () => ({}) },
    applications: { api: { ApplicationV2: FakeApp, DialogV2: {} }, instances: new Map() },
};
globalThis.Hooks = { on() {} };

const store = await import('../../src/module/tactica/store.mjs');
const world = await import('../../src/module/tactica/world.mjs');
const { TacticaWindow } = await import('../../src/module/tactica/window.mjs');
const enc = await import('../../src/module/tactica/encounter.mjs');

[['p1', 4500], ['p2', 4800], ['p3', 4200], ['p4', 4600], ['p5', 4400]].forEach(([id, used]) => actors.push(mkActor(id, 'acolyte', { name: id, used })));
actors.push(mkActor('n1', 'npc', { name: 'Wartungsservitor', tv: 5, role: 'troop', faction: 'Mechanicus' }), mkActor('n2', 'npc', { name: 'Kampfservitor', tv: 9, role: 'elite' }), mkActor('n3', 'npc', { name: 'Unbewertet', tv: 0, role: '' }));


actors.length = 0;
const names = [['Psioniker', 4500], ['Ex-Militarium', 4800], ['Gelehrter', 4200], ['Techadept', 4600], ['Diplomat', 4400]];
names.forEach(([n, used], i) => actors.push(mkActor(`p${i}`, 'acolyte', { name: n, used })));
[['Kultist', 3, 'troop'], ['Schachtläufer', 4, 'troop'], ['Wartungsservitor', 5, 'troop'], ['Kampfservitor', 9, 'elite'], ['Techpriester', 12, 'elite'], ['Warpmanifestation', 24, 'master']].forEach(([n, tv, role]) => actors.push(mkActor(n, 'npc', { name: n, tv, role })));
const plan = store.blankPlan('Maschinenkathedrale');
plan.sceneUuid = 'Scene.s';
plan.groupUuids = names.map((_, i) => `Actor.p${i}`);
for (const [n, c] of [['Wartungsservitor', 4], ['Kampfservitor', 2], ['Techpriester', 1]]) for (let i = 0; i < c; i++) enc.addEntry(plan, { uuid: `Actor.${n}`, name: n, role: n === 'Wartungsservitor' ? 'troop' : 'elite', tv: { Wartungsservitor: 5, Kampfservitor: 9, Techpriester: 12 }[n], origin: 'campaign' });
await store.savePlan(plan);
const out = {};
for (const tab of ['planner', 'database', 'threat']) {
    await TacticaWindow.open(tab);
    out[tab] = await foundry.applications.instances.get('dh-tactica')._renderHTML();
}
fs.writeFileSync(process.argv[3] || '/tmp/tactica.json', JSON.stringify(out));
