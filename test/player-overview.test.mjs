import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { xpSummary, solarSummary, gearSummary, partyOverview, overviewText } from '../src/module/rules/overview.mjs';
import { regions } from '../src/module/ui/player-overview-html.mjs';

const xpLog = [
    { type: 'award', category: 'Award', cost: 500, timestamp: 1 },
    { type: 'spend', category: 'Skill', label: 'Dodge +10', cost: 200, timestamp: 2, user: 'GM' },
    { type: 'spend', category: 'Skill', label: 'Awareness', cost: 100, timestamp: 3 },
    { type: 'spend', category: 'Talent', label: 'Hatred', cost: 300, timestamp: 4, override: true },
];
const solarLog = [
    { id: 'a', kind: 'earn', amount: 500, note: 'start Solar', at: 1 },
    { id: 'b', kind: 'spend', amount: 120, note: 'Lasgun', who: 'P', at: 2, meta: { market: true } },
    { id: 'c', kind: 'spend', amount: 30, note: 'bribe', at: 3 },
    { id: 'd', kind: 'out', amount: 50, at: 4 }, { id: 'e', kind: 'in', amount: 10, at: 5 },
];
const chars = [
    { id: 'p1', name: 'Zed', xp: { total: 800, used: 700, log: xpLog }, solar: { balance: 310, log: solarLog }, startSolar: 500, items: [{ name: 'Lasgun', type: 'weapon', qty: 1, start: true }, { name: 'Stimm', type: 'drug', qty: 3 }] },
    { id: 'p2', name: '<b>Amy</b>', xp: { total: 100, used: 0, log: [] }, solar: { balance: 0, log: [] }, items: [] },
];

test('EP: spent per category from the log, free value, and what the log does not explain', () => {
    const x = xpSummary(chars[0].xp);
    assert.deepEqual([x.total, x.used, x.free, x.spent, x.awarded, x.unlogged], [800, 700, 100, 600, 500, 100]);
    assert.deepEqual(x.byCategory, [{ key: 'Talent', amount: 300 }, { key: 'Skill', amount: 300 }].sort((a, b) => b.amount - a.amount || a.key.localeCompare(b.key)));
    assert.equal(x.entries[0].label, 'Hatred', 'newest first');
    assert.equal(x.entries[0].override, true);
    assert.deepEqual(xpSummary({}).byCategory, []);
});

test('Solar: income, market purchases against other expenses, transfers; a full log is flagged as cut', () => {
    const s = solarSummary(chars[0].solar);
    assert.deepEqual([s.earned, s.spent, s.sent, s.received, s.balance], [500, 150, 50, 10, 310]);
    assert.deepEqual(s.bySpend, [{ key: 'market', amount: 120 }, { key: 'other', amount: 30 }]);
    assert.equal(s.cut, false);
    assert.equal(solarSummary({ log: Array.from({ length: 60 }, (_, i) => ({ kind: 'earn', amount: 1, id: `${i}` })) }).cut, true);
});

test('gear by type, quantities added, starting items counted', () => {
    const g = gearSummary(chars[0].items);
    assert.deepEqual(g.map((x) => [x.type, x.count, x.start]), [['drug', 3, 0], ['weapon', 1, 1]]);
});

test('party: sorted by name, totals and merged categories', () => {
    const p = partyOverview(chars);
    assert.deepEqual(p.list.map((c) => c.name), ['<b>Amy</b>', 'Zed']);
    assert.deepEqual([p.totals.total, p.totals.used, p.totals.balance, p.totals.solarSpent], [900, 700, 310, 150]);
    assert.equal(p.list[1].startItems, 1);
    assert.equal(p.list[1].startSolar, 500);
});

const lang = JSON.parse(readFileSync(new URL('../src/lang/en.json', import.meta.url), 'utf8')).DH2.Overview;
const langDe = JSON.parse(readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8')).DH2.Overview;
const pick = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const T = (k, p) => { const v = pick(lang, k); assert.equal(typeof v, 'string', `missing text ${k}`); return v.replace(/\{(\w+)\}/g, (_, n) => p?.[n] ?? ''); };
const ctx = (extra) => ({ tab: 'xp', char: '', fmt: (t) => `t${t}`, category: (c) => c, typeName: (t) => t, ...extra });

test('every tab renders for the party and for one character; names are escaped; all texts exist', () => {
    const p = partyOverview(chars);
    for (const tab of ['xp', 'solar', 'gear']) {
        const all = regions(p, ctx({ tab }), T);
        assert.ok(all.body.includes('po-table'));
        assert.ok(!all.body.includes('<b>Amy</b>') && all.body.includes('&lt;b&gt;Amy&lt;/b&gt;'), 'character names are escaped');
        const one = regions(p, ctx({ tab, char: 'p1' }), T);
        assert.ok(one.body.length > 50);
    }
    assert.match(regions(p, ctx({ tab: 'xp', char: 'p1' }), T).body, /po-warn/, 'unlogged EP are shown as a note');
    assert.match(regions(p, ctx({ tab: 'gear', char: 'p1' }), T).body, /po-chip/, 'starting item is marked');
    assert.match(regions(partyOverview([]), ctx(), T).body, /po-hint/);
});

test('the copy text lists every character', () => {
    const text = overviewText(partyOverview(chars), (k) => T(`Text.${k.replace(/^Text\./, '')}`));
    assert.match(text, /Zed: .*700\/800/);
    assert.match(text, /Lasgun \*/);
});

test('English and German have the same overview keys', () => {
    const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${pre}${k}.`) : [`${pre}${k}`]));
    assert.deepEqual(flat(langDe).sort(), flat(lang).sort());
});

test('every text the overview files ask for exists in both languages', () => {
    const src = ['../src/module/ui/player-overview-html.mjs', '../src/module/ui/player-overview.mjs', '../src/module/rules/overview.mjs'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
    const keys = new Set([...src.matchAll(/\bT\('([A-Za-z.]+)'/g)].map((m) => m[1]));
    assert.ok(keys.size > 30);
    for (const k of keys) for (const l of [lang, langDe]) assert.equal(typeof pick(l, k), 'string', `missing ${k}`);
    for (const k of ['Spend.market', 'Spend.other', 'Kind.earn', 'Kind.spend', 'Kind.in', 'Kind.out']) assert.equal(typeof pick(lang, k), 'string');
});
