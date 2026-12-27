import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { KINDS, buildInbox, eliteItem, opItem, orderItem, ticketItem, xpItem } from '../src/module/rules/inbox.mjs';
import { inboxHtml, viewNav } from '../src/module/ui/gm-dashboard-html.mjs';

const items = () => [
    xpItem({ messageId: 'm2', request: { amount: 100, actorName: 'Zed', userName: 'P1', note: 'Session 4' }, at: 200 }),
    xpItem({ messageId: 'm1', request: { amount: 50, actorName: '<b>Amy</b>', userName: 'P2', note: 'x' }, at: 100 }),
    eliteItem({ actorId: 'a1', actorName: 'Zed', request: { id: 'r1', name: 'Psyker', cost: 600, status: 'pending', requestedAt: 150, userName: 'P1' } }),
    eliteItem({ actorId: 'a1', actorName: 'Zed', request: { id: 'r2', name: 'Inquisitor', cost: 1000, status: 'applying', requestedAt: 160 } }),
    orderItem({ actorId: 'a1', actorName: 'Zed', request: { orderId: 'o1', name: 'Lasgun', quantity: 2, createdAt: 120 }, record: { status: 'approval' } }),
    orderItem({ actorId: 'a2', actorName: 'Amy', request: { orderId: 'o2', name: 'Bolter', quantity: 1, createdAt: 300 }, record: { status: 'conflict' } }),
    opItem({ id: 'op1', label: 'Transfer 50', at: 90 }),
    ticketItem({ open: 3, unread: 1 }),
    ticketItem({ open: 0, unread: 0 }),
];

test('inbox: urgent first, then oldest first, tickets last; counts per kind and a total', () => {
    const inbox = buildInbox(items());
    assert.deepEqual(inbox.list.map((i) => i.id), ['order:o2', 'op:op1', 'xp:m1', 'order:o1', 'elite:a1:r1', 'elite:a1:r2', 'xp:m2', 'ticket:all']);
    assert.deepEqual(inbox.counts, { xp: 2, elite: 2, order: 2, op: 1, ticket: 1 });
    assert.equal(inbox.total, 8);
    assert.deepEqual(Object.keys(inbox.counts), KINDS);
    assert.equal(buildInbox([null, ticketItem({ open: 0, unread: 0 })]).total, 0);
});

test('actions: approve/reject only where a decision is possible, others only open', () => {
    const by = Object.fromEntries(buildInbox(items()).list.map((i) => [i.id, i.actions]));
    assert.deepEqual(by['xp:m1'], ['approve', 'reject']);
    assert.deepEqual(by['elite:a1:r1'], ['approve', 'reject', 'open']);
    assert.deepEqual(by['elite:a1:r2'], ['open'], 'being applied: nothing to decide');
    assert.deepEqual(by['order:o1'], ['approve', 'reject', 'open']);
    assert.deepEqual(by['order:o2'], ['open'], 'a conflict is solved in the market administration');
    assert.deepEqual(by['op:op1'], ['booked', 'notBooked']);
});

const lang = JSON.parse(readFileSync(new URL('../src/lang/en.json', import.meta.url), 'utf8')).DH2.Dashboard;
const langDe = JSON.parse(readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8')).DH2.Dashboard;
const pick = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const T = (k, p) => { const v = pick(lang, k); assert.equal(typeof v, 'string', `missing ${k}`); return v.replace(/\{(\w+)\}/g, (_, n) => p?.[n] ?? ''); };
const ctx = { view: 'inbox', ago: () => '5 min' };

test('inbox html: every kind renders, player text is escaped, amount field only for EP requests', () => {
    const inbox = buildInbox(items());
    const html = inboxHtml(inbox, ctx, T);
    assert.equal((html.match(/<li class="gd-item/g) ?? []).length, 8);
    assert.ok(!html.includes('<b>Amy</b>') && html.includes('&lt;b&gt;Amy&lt;/b&gt;'));
    assert.equal((html.match(/data-amount=/g) ?? []).length, 2);
    assert.match(html, /is-urgent/);
    assert.match(html, /3 open, 1 with news/);
    assert.match(inboxHtml(buildInbox([]), ctx, T), /gd-empty/);
    assert.match(viewNav(inbox, ctx, T), /gd-badge">8</);
});

test('every text the dashboard files ask for exists in both languages', () => {
    const src = ['../src/module/ui/gm-dashboard-html.mjs', '../src/module/ui/gm-dashboard.mjs'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
    const keys = new Set([...src.matchAll(/\bT\('([A-Za-z.]+)'/g)].map((m) => m[1]));
    for (const k of [...keys, 'Status.approval', 'Status.conflict', 'Status.requisition', 'Status.priceChanged', ...['xp', 'elite', 'order', 'op', 'ticket'].map((x) => `Kind.${x}`), ...['Party', 'Market', 'Tickets', 'Manufactorum'].map((x) => `LinkTo.${x}`)]) for (const l of [lang, langDe]) assert.equal(typeof pick(l, k), 'string', `missing ${k}`);
    const flat = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => (typeof v === 'object' ? flat(v, `${pre}${k}.`) : [`${pre}${k}`]));
    assert.deepEqual(flat(langDe).sort(), flat(lang).sort());
});
