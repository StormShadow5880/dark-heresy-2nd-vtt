import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { applyOp, emptyState } from '../src/module/rules/tickets/store.mjs';
import { listTickets } from '../src/module/rules/tickets/view.mjs';
import * as H from '../src/module/tickets/ticket-html.mjs';

const lang = JSON.parse(fs.readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8')).DH2.Tickets;
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const T = (k, p = {}) => String(get(lang, k) ?? `!${k}`).replace(/\{(\w+)\}/g, (_, n) => p[n] ?? '');
let n = 0;
const op = (s, o, args, userId, isGM = false) => { const r = applyOp(s, { op: o, args }, { userId, userName: userId, isGM, now: 1000 + ++n, newId: () => `e${++n}` }); assert.ok(r.ok, r.reason); return r.state; };
function state() {
    let s = op(emptyState(), 'create', { title: 'Lineal <rot>', body: 'Siehe #2 und **fett**\nZeile 2', type: 'bug', labels: 'hud' }, 'p1');
    s = op(s, 'create', { title: 'Zweites', type: 'wish' }, 'p2');
    return op(s, 'comment', { id: 1, text: 'Bei mir auch <b>x</b>' }, 'p2');
}
const ctx = (userId, isGM, extra = {}) => ({ me: { userId, isGM }, fmt: (t) => `t${t}`, userName: (id) => id, users: [{ id: 'p1', name: 'p1' }, { id: 'gm', name: 'gm' }], filter: { scope: 'all', status: 'open', type: '', label: '', q: '' }, seen: { since: 0, ids: {} }, selected: 1, mode: 'view', labels: ['hud'], ...extra });

test('rich text escapes markup and links #numbers', () => {
    const h = H.richText('a <script> #12 **b** `c`\nx');
    assert.doesNotMatch(h, /<script>/);
    assert.match(h, /data-act="goto" data-id="12"/);
    assert.match(h, /<b>b<\/b>/);
    assert.match(h, /<br>/);
});

test('list and detail for the author: edit, close, watch, no GM controls, escaped', () => {
    const s = state();
    const c = ctx('p1', false);
    const r = H.regions(s, listTickets(s, c.filter, c.me, c.seen), c, T);
    assert.match(r.list, /is-sel/);
    assert.match(r.list, /Lineal &lt;rot&gt;/);
    assert.match(r.detail, /data-act="edit"/);
    assert.match(r.detail, /Als erledigt melden/);
    assert.doesNotMatch(r.detail, /data-set=|data-act="archive"/);
    assert.match(r.detail, /Bei mir auch &lt;b&gt;x&lt;\/b&gt;/);
    assert.match(r.detail, /data-draft="comment"/);
    assert.match(r.header, /2 offen/);
});

test('GM sees status buttons, assignment, priority, archive; others cannot edit foreign tickets', () => {
    const s = state();
    const gm = ctx('gm', true);
    const d = H.regions(s, [], gm, T).detail;
    assert.match(d, /data-status="progress"/);
    assert.match(d, /data-set="assignee"/);
    assert.match(d, /data-act="archive"/);
    const other = H.regions(s, [], ctx('p3', false), T).detail;
    assert.doesNotMatch(other, /data-act="edit"|data-status=/);
});

test('unread marker in the list, own change is not unread, forms for new and edit', () => {
    const s = state();
    const c = ctx('p1', false, { seen: { since: 1000, ids: {} } });
    assert.match(H.listHtml(listTickets(s, c.filter, c.me, c.seen), c, T), /is-unread/);
    const own = ctx('p2', false, { seen: { since: 1000, ids: {} } });
    assert.doesNotMatch(H.listHtml(listTickets(s, own.filter, own.me, own.seen), own, T).split('data-key="1"')[1] ?? '', /^[^>]*is-unread/);
    assert.match(H.regions(s, [], ctx('p1', false, { mode: 'new', selected: null }), T).detail, /data-form="new"/);
    assert.match(H.regions(s, [], ctx('p1', false, { mode: 'edit' }), T).detail, /data-form="edit"/);
    assert.doesNotMatch(H.formHtml(null, ctx('p1', false), T), /name="priority"/);
    assert.match(H.formHtml(null, ctx('gm', true), T), /name="priority"/);
});
