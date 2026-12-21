import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { STATUSES, TYPES, PRIORITIES } from '../src/module/rules/tickets/store.mjs';

const load = (l) => JSON.parse(fs.readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8')).DH2.Tickets;
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const files = ['ticket-html', 'ticket-window', 'ticket-service'].map((f) => fs.readFileSync(new URL(`../src/module/tickets/${f}.mjs`, import.meta.url), 'utf8')).join('\n');
const keys = new Set([...files.matchAll(/\bT\('([A-Za-z.]+)'/g)].map((m) => m[1]));
// keys built from values
for (const s of STATUSES) keys.add(`Status.${s}`);
for (const s of TYPES) keys.add(`Type.${s}`);
for (const s of PRIORITIES) keys.add(`Prio.${s}`);
for (const k of ['EmptyMine', 'EmptyList', 'NewTitle', 'EditTitle', 'MarkDone', 'Reopen', 'Watch', 'Watching', 'Restore', 'ArchiveIt', 'Archived', 'Restored', 'BodyHint', 'NoticeNew', 'NoticeComment', 'NoticeStatus', 'NoticeAssigned', 'NoticeChange']) keys.add(k);
for (const f of ['status', 'type', 'priority', 'assignee', 'labels', 'archived']) keys.add(`Event.${f}`);
for (const r of ['title', 'text', 'forbidden', 'gm-only', 'no-ticket', 'no-comment', 'status', 'user', 'full', 'unknown-op']) keys.add(`Rejected.${r}`);

test('every ticket text exists in German and English with the same placeholders', () => {
    const de = load('de');
    const en = load('en');
    for (const k of keys) {
        const a = get(de, k);
        const b = get(en, k);
        assert.equal(typeof a, 'string', `de ${k}`);
        assert.equal(typeof b, 'string', `en ${k}`);
        const ph = (t) => (t.match(/\{\w+\}/g) ?? []).sort().join(',');
        assert.equal(ph(a), ph(b), `placeholders of ${k}`);
    }
});

test('the reasons of the reducer all have a text', () => {
    const src = fs.readFileSync(new URL('../src/module/rules/tickets/store.mjs', import.meta.url), 'utf8');
    const reasons = new Set([...src.matchAll(/reason: '([a-z-]+)'/g)].map((m) => m[1]));
    const en = load('en');
    for (const r of reasons) assert.equal(typeof en.Rejected[r], 'string', `Rejected.${r}`);
});

test('tickets and the live refresh listen to the first save too (createSetting)', () => {
    for (const f of ['ticket-window', 'ticket-service']) {
        assert.match(fs.readFileSync(new URL(`../src/module/tickets/${f}.mjs`, import.meta.url), 'utf8'), /'createSetting', 'updateSetting'/, f);
    }
});
