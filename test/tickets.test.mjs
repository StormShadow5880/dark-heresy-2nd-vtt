import test from 'node:test';
import assert from 'node:assert/strict';
import { applyOp, emptyState, normalizeState, findTicket } from '../src/module/rules/tickets/store.mjs';
import { listTickets, counts, isUnread, diffForUser, isMine, labelsUsed } from '../src/module/rules/tickets/view.mjs';

let n = 0;
const ctx = (userId, isGM = false, now = 1000 + ++n) => ({ userId, userName: userId, isGM, now, newId: () => `e${++n}` });
const run = (state, op, args, c) => { const r = applyOp(state, { op, args }, c); assert.ok(r.ok, `${op}: ${r.reason}`); return r; };

function base() {
    let r = run(emptyState(), 'create', { title: 'Lineal rot', body: 'Beschreibung', type: 'bug', labels: 'Bewegung, HUD ', priority: 'high' }, ctx('p1'));
    r = run(r.state, 'create', { title: 'Wunsch', type: 'wish' }, ctx('p2'));
    return r.state;
}

test('create: numbered, title required, labels cleaned, priority only by the GM', () => {
    const s = base();
    assert.equal(s.tickets[0].id, 1);
    assert.equal(s.tickets[1].id, 2);
    assert.deepEqual(s.tickets[0].labels, ['bewegung', 'hud']);
    assert.equal(s.tickets[0].priority, 'normal');
    assert.equal(applyOp(emptyState(), { op: 'create', args: { title: '  ' } }, ctx('p1')).reason, 'title');
    assert.equal(applyOp(emptyState(), { op: 'create', args: { title: 'x' } }, {}).reason, 'forbidden');
    assert.equal(s.tickets[0].events[0].kind, 'created');
    assert.deepEqual(s.tickets[0].watchers, ['p1']);
});

test('edit: author edits own text, not priority / assignee; others are refused; GM can do all', () => {
    let s = base();
    s = run(s, 'update', { id: 1, patch: { title: 'Lineal ist rot', type: 'task' } }, ctx('p1')).state;
    assert.equal(findTicket(s, 1).title, 'Lineal ist rot');
    assert.ok(findTicket(s, 1).events.some((e) => e.kind === 'change' && e.field === 'type'));
    assert.equal(applyOp(s, { op: 'update', args: { id: 1, patch: { priority: 'high' } } }, ctx('p1')).reason, 'gm-only');
    assert.equal(applyOp(s, { op: 'update', args: { id: 1, patch: { title: 'x' } } }, ctx('p2')).reason, 'forbidden');
    s = run(s, 'update', { id: 1, patch: { priority: 'high', assignee: 'gm' } }, ctx('gm', true)).state;
    assert.equal(findTicket(s, 1).assignee, 'gm');
    assert.ok(findTicket(s, 1).watchers.includes('gm'));
    assert.equal(applyOp(s, { op: 'update', args: { id: 1, patch: { assignee: 'ghost' } } }, { ...ctx('gm', true), users: new Set(['gm']) }).reason, 'user');
});

test('status: GM any, author only open/done', () => {
    let s = base();
    s = run(s, 'status', { id: 1, status: 'done' }, ctx('p1')).state;
    assert.equal(findTicket(s, 1).status, 'done');
    assert.equal(applyOp(s, { op: 'status', args: { id: 1, status: 'wontfix' } }, ctx('p1')).reason, 'forbidden');
    assert.equal(applyOp(s, { op: 'status', args: { id: 2, status: 'done' } }, ctx('p1')).reason, 'forbidden');
    s = run(s, 'status', { id: 1, status: 'progress' }, ctx('gm', true)).state;
    assert.equal(findTicket(s, 1).status, 'progress');
    assert.equal(applyOp(s, { op: 'status', args: { id: 1, status: 'nope' } }, ctx('gm', true)).reason, 'status');
});

test('comments: anybody adds, only the writer or the GM edits and deletes; watching follows', () => {
    let s = base();
    s = run(s, 'comment', { id: 1, text: 'Bei mir auch' }, ctx('p2')).state;
    const e = findTicket(s, 1).events.find((x) => x.kind === 'comment');
    assert.ok(findTicket(s, 1).watchers.includes('p2'));
    assert.equal(applyOp(s, { op: 'editComment', args: { id: 1, eventId: e.id, text: 'x' } }, ctx('p1')).reason, 'forbidden');
    s = run(s, 'editComment', { id: 1, eventId: e.id, text: 'Bei mir auch, 2x' }, ctx('p2')).state;
    assert.ok(findTicket(s, 1).events.find((x) => x.id === e.id).edited);
    s = run(s, 'deleteComment', { id: 1, eventId: e.id }, ctx('gm', true)).state;
    assert.equal(findTicket(s, 1).events.some((x) => x.kind === 'comment'), false);
    assert.equal(applyOp(s, { op: 'comment', args: { id: 1, text: ' ' } }, ctx('p2')).reason, 'text');
    s = run(s, 'unwatch', { id: 1 }, ctx('p2')).state;
    assert.equal(findTicket(s, 1).watchers.includes('p2'), false);
});

test('archive is GM only; archived tickets are hidden from the normal list', () => {
    let s = base();
    assert.equal(applyOp(s, { op: 'archive', args: { id: 1 } }, ctx('p1')).reason, 'gm-only');
    s = run(s, 'archive', { id: 1 }, ctx('gm', true)).state;
    assert.equal(listTickets(s, {}, { userId: 'p1' }).length, 1);
    assert.equal(listTickets(s, { archived: true }, { userId: 'p1' }).length, 1);
});

test('list: scopes, status groups, type, label, search by words and number, newest first', () => {
    let s = base();
    s = run(s, 'comment', { id: 1, text: 'Farbe stimmt nicht' }, ctx('p2', false, 99999)).state;
    s = run(s, 'status', { id: 2, status: 'done' }, ctx('gm', true)).state;
    const me = { userId: 'p1' };
    assert.equal(listTickets(s, {}, me)[0].id, 1);
    assert.deepEqual(listTickets(s, { scope: 'mine' }, me).map((t) => t.id), [1]);
    assert.deepEqual(listTickets(s, { status: 'active' }, me).map((t) => t.id), [1]);
    assert.deepEqual(listTickets(s, { status: 'open' }, me).map((t) => t.id), [1], 'exactly the status open');
    assert.deepEqual(listTickets(s, { status: 'progress' }, me).map((t) => t.id), [], 'a single status filters exactly');
    assert.deepEqual(listTickets(s, { status: 'closed' }, me).map((t) => t.id), [2]);
    assert.deepEqual(listTickets(s, { type: 'wish' }, me).map((t) => t.id), [2]);
    assert.deepEqual(listTickets(s, { label: 'hud' }, me).map((t) => t.id), [1]);
    assert.deepEqual(listTickets(s, { q: 'farbe stimmt' }, me).map((t) => t.id), [1]);
    assert.deepEqual(listTickets(s, { q: '#2' }, me).map((t) => t.id), [2]);
    assert.deepEqual(labelsUsed(s), ['bewegung', 'hud']);
    assert.ok(isMine(findTicket(s, 1), 'p2'));
});

test('unread: after the baseline and the last look, never for my own change', () => {
    let s = base();
    const seen = { since: 100000, ids: {} };
    assert.equal(isUnread(findTicket(s, 1), seen, 'p2'), false);
    s = run(s, 'comment', { id: 1, text: 'neu' }, ctx('p2', false, 200000)).state;
    assert.equal(isUnread(findTicket(s, 1), seen, 'p1'), true);
    assert.equal(isUnread(findTicket(s, 1), seen, 'p2'), false);
    assert.equal(isUnread(findTicket(s, 1), { since: 100000, ids: { 1: 200000 } }, 'p1'), false);
    assert.equal(counts(s, { userId: 'p1' }, seen).unread, 1);
    assert.equal(counts(s, { userId: 'p1' }, seen).mine, 1);
});

test('notices: comments of others on my tickets, new tickets for the GM, nothing for my own actions', () => {
    const a = base();
    const b = run(a, 'comment', { id: 1, text: 'x' }, ctx('p2')).state;
    assert.deepEqual(diffForUser(a, b, 'p1').map((d) => d.kind), ['comment']);
    assert.deepEqual(diffForUser(a, b, 'p2'), []);
    const c = run(b, 'create', { title: 'Neu' }, ctx('p2')).state;
    assert.deepEqual(diffForUser(b, c, 'gm', true).map((d) => d.kind), ['new']);
    assert.deepEqual(diffForUser(b, c, 'p1'), []);
    assert.deepEqual(diffForUser(null, c, 'gm', true), []);
});

test('normalize repairs, next number never repeats', () => {
    const s = normalizeState({ v: 1, next: 1, tickets: [{ id: 7, title: 'x' }] });
    assert.equal(s.next, 8);
    assert.deepEqual(s.tickets[0].labels, []);
    assert.equal(normalizeState(null).tickets.length, 0);
});

import { unreadFor } from '../src/module/rules/tickets/view.mjs';
test('news for a returning user: only changes by others after his last look; a player only on his own tickets', () => {
    const mk = (id, author, updatedAt, lastBy, extra = {}) => ({ id, title: `T${id}`, author: { id: author }, assignee: null, watchers: [author], status: 'open', labels: [], archived: false, updatedAt, events: [{ kind: 'comment', by: { id: lastBy }, at: updatedAt }], ...extra });
    const state = { tickets: [mk(1, 'P', 500, 'GM'), mk(2, 'P', 500, 'P'), mk(3, 'Q', 500, 'GM'), mk(4, 'P', 100, 'GM'), mk(5, 'P', 900, 'GM', { archived: true })] };
    const seen = { since: 200, ids: {} };
    assert.deepEqual(unreadFor(state, { userId: 'P' }, seen).map((t) => t.id), [1], 'own, changed by the GM, after the baseline');
    assert.deepEqual(unreadFor(state, { userId: 'GM', isGM: true }, seen).map((t) => t.id), [2], 'the GM hears about what others did, not his own changes');
    assert.deepEqual(unreadFor(state, { userId: 'P' }, { since: 200, ids: { 1: 500 } }), [], 'after opening it is read');
});
