#!/usr/bin/env node
/**
 * Renders the REAL Manufactorum window (src/module/market/manufactorum-window.mjs) outside of Foundry for a screenshot: the Foundry globals are
 * small stubs, the data comes from the built compendia (npm run build first) and the real lang file. Nothing is written into the system.
 *   node scripts/market-list/preview/render-preview.mjs <out-dir>
 * Needs playwright (installed in the cloud environment): writes preview-gm.png, preview-player.png and preview-detail.png.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { readBuiltPacks } from '../read-built-packs.mjs';

const out = process.argv[2] ?? 'preview';
fs.mkdirSync(out, { recursive: true });
const lang = JSON.parse(fs.readFileSync('src/lang/de.json', 'utf8'));
const get = (obj, key) => key.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);
const built = await readBuiltPacks(['ammo', 'armour', 'consumables', 'cybernetics', 'tools', 'weapon-mods', 'weapons']);

const settings = new Map();
const state = {
    version: 2, rev: 1, activeId: 'loc1', visit: { worldId: 'w1', visitId: 'v1' },
    locations: { loc1: { id: 'loc1', worldId: 'w1', worldName: 'Krathos IV', name: 'Galgen-9', kind: 'planet', worldType: 'mining', marketProfile: 'agrarian', tradeEnabled: true, buyEnabled: true, sellEnabled: true, routesOpen: true, buyFactor: 100, sellFactor: 100, origin: 'CUSTOM', modifiers: [{ id: 'spec:easier:tools', source: 'worldType', scope: { level: 'tag', key: 'tools' }, mode: 'steps', steps: -2, unit: 'stage' }, { id: 'x', scope: { level: 'tag', key: 'luxury' }, mode: 'steps', steps: 2, unit: 'stage' }], releasedItems: [], authorizations: [], blockedItems: [], blockedCategories: [] } },
};
const stored = {};
for (const b of built.filter((x) => x.doc.system?.price > 0)) stored[b.uuid] = b;
// a few results the party "found" so the list shows real statuses
const found = ['Combi-tool', 'Auspex/Scanner', 'Lho-Sticks', 'Respirator'];
const areaId = 'w1';
const availability = { areas: { [areaId]: {} } };
for (const b of built) {
    if (found.includes(b.name)) availability.areas[areaId][`${b.uuid}|standard`] = { success: true, roll: 10, chance: 50, tier: 'scarce', visitId: 'v1', attemptedAt: 100, by: 'gm' };
}
settings.set('market-state', state);
settings.set('market-availability', availability);
settings.set('market-sales', { records: {} });
settings.set('market-history', { entries: [] });
settings.set('market-requests', { requests: [] });
settings.set('module-market', true);

class ApplicationV2 { constructor() {} render() { return this; } }
const makeGame = (isGM) => ({
    i18n: { lang: 'de', localize: (k) => get(lang, k) ?? k, format: (k, d = {}) => String(get(lang, k) ?? k).replace(/\{(\w+)\}/g, (_, n) => d[n] ?? '') },
    settings: { get: (_s, k) => structuredClone(settings.get(k) ?? null), register() {}, set: async () => {} },
    user: { isGM, id: 'u1', name: 'SL', character: null },
    users: { get: () => ({ isGM: true, name: 'SL' }) },
    time: { worldTime: 200 },
    actors: Object.assign([{ id: 'a1', name: 'Aldric Voss', type: 'acolyte', system: { solar: 1200 }, items: [], testUserPermission: () => true }], { get(id) { return this.find((a) => a.id === id); }, filter(f) { return Array.prototype.filter.call(this, f); } }),
    packs: [{ documentName: 'Item', collection: 'dark-heresy-2nd.x', metadata: { packageName: 'dark-heresy-2nd' }, getIndex: async () => built.map((b) => ({ _id: b.id, uuid: b.uuid, name: b.name, type: b.doc.type, img: b.doc.img, system: b.doc.system, flags: b.doc.flags })) }],
    socket: { on() {} }, journal: [],
});
globalThis.foundry = { applications: { api: { ApplicationV2, DialogV2: {} }, instances: new Map() }, utils: { escapeHTML: (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), randomID: () => 'id', deepClone: (x) => structuredClone(x) } };
globalThis.Hooks = { on() {}, callAll() {} };
globalThis.window = globalThis.window ?? { addEventListener() {}, dispatchEvent() {} };
globalThis.Event = globalThis.Event ?? class {};
globalThis.fromUuid = async () => null;
globalThis.ui = { notifications: { warn() {}, info() {} } };
globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { NONE: 0 } };

async function renderFor(isGM, select = null) {
    globalThis.game = makeGame(isGM);
    const { ManufactoriumWindow } = await import('../../../src/module/market/manufactorum-window.mjs');
    const w = new ManufactoriumWindow();
    if (select) {
        const pick = built.find((b) => b.name === select);
        // the window keeps the selection private: set it through the click handler's data attribute the same way a click does
        const html0 = await w._renderHTML();
        const holder = { innerHTML: '' };
        w._replaceHTML?.call?.(w, html0, { innerHTML: '', querySelectorAll: () => [], querySelector: () => null });
        w.__select = pick?.uuid;
    }
    return w;
}

const html = (inner) => `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#101010;font-family:Signika,Arial,sans-serif"><div style="width:1180px;height:700px">${inner}</div></body>`;
const results = {};
for (const [key, isGM] of [['gm', true], ['player', false]]) {
    const w = await renderFor(isGM);
    results[key] = await w._renderHTML();
}
// the detail view: select an item through the private field by a second render with the click simulated on a DOM-less stub
async function detailFor(name, isGM) {
    globalThis.game = makeGame(isGM);
    const { ManufactoriumWindow } = await import('../../../src/module/market/manufactorum-window.mjs');
    const w = new ManufactoriumWindow();
    const pick = built.find((b) => b.name === name);
    const handlers = [];
    const content = { innerHTML: '', querySelectorAll: (sel) => (sel === '[data-item]' ? [{ dataset: { item: pick.uuid }, addEventListener: (_e, fn) => handlers.push(fn) }] : []), querySelector: () => null };
    w._replaceHTML(await w._renderHTML(), content);
    handlers[0]?.();
    return w._renderHTML();
}
results.detailGm = await detailFor('Combi-tool', true);
results.detailPlayer = await detailFor('Rosarius', false);
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const browser = await chromium.launch();
for (const [name, inner] of Object.entries(results)) {
    const page = await browser.newPage({ viewport: { width: 1180, height: 700 }, deviceScaleFactor: 2 });
    await page.setContent(html(inner));
    await page.screenshot({ path: path.join(out, `preview-${name}.png`) });
    await page.close();
}
await browser.close();
console.log('written', Object.keys(results).map((k) => `preview-${k}.png`).join(', '));
