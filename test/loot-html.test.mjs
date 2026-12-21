import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as B from '../src/module/rules/loot/board.mjs';
import { buildViewModel } from '../src/module/rules/loot/view.mjs';
import * as H from '../src/module/loot/loot-html.mjs';

const lang = JSON.parse(fs.readFileSync(new URL('../src/lang/de.json', import.meta.url), 'utf8')).DH2.Loot;
const get = (o, k) => k.split('.').reduce((a, p) => a?.[p], o);
const T = (k, p = {}) => String(get(lang, k) ?? `!${k}`).replace(/\{(\w+)\}/g, (_, n) => p[n] ?? '');
const PLAYERS = [{ userId: 'uA', actorId: 'A', name: 'Lucius', img: 'a.webp', color: '#8fdac1' }, { userId: 'uB', actorId: 'B', name: 'Aiden', img: '', color: '#ceb1f1' }];

function board() {
    const b = B.emptyBoard({ id: 'b1', name: 'Lagerhaus' });
    B.addLines(b, B.linesFromItems('Kultistenführer', [
        { name: 'Boltpistole', type: 'weapon', img: 'bolt.webp', system: { class: 'pistol', damage: '1d10+5', penetration: 4, availability: 'veryRare', quantity: 1 } },
        { name: 'Medikit <b>', type: 'gear', img: 'm.webp', system: { quantity: 3, availability: 'average' } },
    ]).lines);
    B.openBoard(b, 1, PLAYERS);
    return b;
}
const vmOf = (b, userId, isGM = false) => buildViewModel(b, { userId, isGM }, () => ({}));

test('player: own mark is teal, dispute is red, buttons by role, no character dropdown', () => {
    const b = board();
    const id = b.lines[0].id;
    B.claimLine(b, id, 'A');
    let r = H.regions(vmOf(b, 'uA'), T);
    assert.match(r.list, /class="lb-row rar-violet cond-intact mine can-claim"/);
    assert.match(r.list, />Zurückziehen</);
    assert.match(H.regions(vmOf(b, 'uB'), T).list, />Vormerken</);
    assert.match(r.header, /Verteilung läuft/);
    assert.doesNotMatch(r.list + r.header + r.aside + r.footer, /<select/);
    assert.match(r.aside, /Du<\/small>/);
    B.claimLine(b, id, 'B');
    r = H.regions(vmOf(b, 'uA'), T);
    assert.match(r.list, /conflict/);
    assert.match(r.list, /Umstritten · Lucius und Aiden/);
    assert.match(r.aside, /1 umstritten/);
});

test('GM: tools, decide button gold on dispute, close disabled while disputed', () => {
    const b = board();
    const id = b.lines[0].id;
    B.claimLine(b, id, 'A');
    B.claimLine(b, id, 'B');
    const r = H.regions(vmOf(b, 'gm', true), T);
    assert.match(r.listhead, /data-act="tokens"/);
    assert.match(r.listhead, /data-act="fund"/);
    assert.match(r.list, /lb-btn lb-small gold" data-act="edit"/);
    assert.match(r.footer, /data-act="review" disabled/);
    B.assignLine(b, id, 'A');
    assert.doesNotMatch(H.regions(vmOf(b, 'gm', true), T).footer, /review" disabled/);
});

test('watcher has no buttons; the cash input is only for a live player; text is escaped', () => {
    const b = board();
    const w = H.regions(vmOf(b, 'uX'), T);
    assert.doesNotMatch(w.list, /data-act="claim"/);
    assert.doesNotMatch(w.aside, /data-money/);
    assert.match(H.regions(vmOf(b, 'uA'), T).aside, /data-money/);
    assert.doesNotMatch(H.regions(vmOf(b, 'uA'), T).list, /<b>/);
});

test('closed board: seal, no buttons, winner shown, no sheet button without data', () => {
    const b = board();
    B.claimLine(b, b.lines[0].id, 'A');
    B.markDelivered(b, b.lines[0].id, { actorId: 'A', actorName: 'Lucius', items: [] });
    B.closeBoard(b, 2);
    const r = H.regions(vmOf(b, 'uA'), T, { closed: true });
    assert.match(r.aside, /lb-wax stamp/);
    assert.doesNotMatch(r.list, /data-act="claim"|data-act="sheet"/);
    assert.match(r.list, /Lucius/);
});

test('new lines enter, new claims stamp, only when asked by fx', () => {
    const b = board();
    const id = b.lines[0].id;
    B.claimLine(b, id, 'A');
    assert.doesNotMatch(H.regions(vmOf(b, 'uA'), T).list, /enter|stamp/);
    const r = H.regions(vmOf(b, 'uA'), T, { added: new Set([id]), claims: new Set([`${id}:A`]) });
    assert.match(r.list, /lb-row[^"]* enter/);
    assert.match(r.list, /lb-seal is-you stamp/);
});

test('collapsed groups, review and decide dialogs', () => {
    const b = board();
    B.claimLine(b, b.lines[0].id, 'A');
    const vm = vmOf(b, 'gm', true);
    assert.match(H.groupsHtml(vm, T, {}, new Set(['Kultistenführer'])), /lb-group is-shut/);
    assert.match(H.decideHtml(b.lines[1], vm, T), /data-split/);
    assert.match(H.reviewHtml(b, vm, T), /Boltpistole/);
    assert.match(H.summaryHtml(b, vmOf(b, 'uA'), T), /Boltpistole/);
});
