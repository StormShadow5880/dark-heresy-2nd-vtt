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

test('ticket view: the comments come first and the history (created, status, assignment) is folded away in a closed details row', () => {
    let s = state();
    s = op(s, 'status', { id: 1, status: 'progress' }, 'gm', true);
    const t = s.tickets.find((x) => x.id === 1);
    const html = H.detailHtml(t, ctx('gm', true), T);
    const [beforeDetails, history] = html.split('<details class="tk-history"');
    assert.ok(history, 'history details row exists');
    assert.doesNotMatch(history.split('>')[0], /\bopen\b/); // closed by default
    assert.match(beforeDetails, /Bei mir auch/); // the comment is outside the fold
    assert.doesNotMatch(beforeDetails, /class="tk-ev"/); // no history events outside
    assert.match(history, /class="tk-ev"/); // created / status events inside
    assert.doesNotMatch(history, /class="tk-comment"/);
    // the open state survives a redraw
    assert.match(H.detailHtml(t, ctx('gm', true, { historyOpen: true }), T), /<details class="tk-history"[^>]* open/);
});

test('tickets: the Mine tab starts with every status (a finished ticket stays visible to its author), the other tabs hide finished ones', async () => {
    const V = await import('../src/module/rules/tickets/view.mjs');
    assert.equal(V.defaultStatus('mine'), 'any');
    assert.equal(V.defaultStatus('all'), 'active');
    assert.equal(V.defaultStatus('unread'), 'active');
    let s = state();
    s = op(s, 'status', { id: 1, status: 'done' }, 'gm', true);
    const me = { userId: 'p1', isGM: false };
    assert.deepEqual(V.listTickets(s, { scope: 'mine', status: V.defaultStatus('mine') }, me, {}).map((t) => t.id), [1]);
    assert.deepEqual(V.listTickets(s, { scope: 'mine', status: 'active' }, me, {}).map((t) => t.id), []);
    const src = fs.readFileSync(new URL('../src/module/tickets/ticket-window.mjs', import.meta.url), 'utf8');
    assert.match(src, /status: game\.user\.isGM \? 'active' : 'any'/);
    assert.match(src, /#statusChosen/);
});
