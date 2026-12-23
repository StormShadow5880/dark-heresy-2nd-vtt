import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as W from '../src/module/rules/warp-tables.mjs';

test('parseResult splits the title; text without a title stays whole', () => {
    assert.deepEqual(W.parseResult('Warp Echo: For a few  moments.'), { title: 'Warp Echo', body: 'For a few moments.' });
    assert.equal(W.parseResult('A very long sentence without any colon in the first characters of the text at all: here').title, '');
});

test('pickResult: ranges, below and above the table', () => {
    const r = [{ range: [1, 50], text: 'a' }, { range: [51, 100], text: 'b' }];
    assert.equal(W.pickResult(r, 50).text, 'a');
    assert.equal(W.pickResult(r, 51).text, 'b');
    assert.equal(W.pickResult(r, 130).text, 'b');
    assert.equal(W.pickResult(r, -5).text, 'a');
    assert.equal(W.pickResult([], 5), null);
});

test('the real tables: every total 1..100 has exactly one entry; 76-100 of the Phenomena is the Perils entry', async () => {
    const { default: yaml } = await import('js-yaml').catch(() => ({ default: null }));
    if (!yaml) return;
    const docs = yaml.loadAll(readFileSync(new URL('../src/packs/tables/tables.yml', import.meta.url), 'utf8'));
    for (const name of [W.PHENOMENA, W.PERILS]) {
        const t = docs.find((d) => d.name === name);
        for (let n = 1; n <= 100; n++) assert.equal(t.results.filter((r) => n >= r.range[0] && n <= r.range[1]).length, 1, `${name} ${n}`);
    }
    const ph = docs.find((d) => d.name === W.PHENOMENA);
    assert.equal(W.isPerils(W.pickResult(ph.results, 80).text), true);
    assert.equal(W.isPerils(W.pickResult(ph.results, 10).text), false);
    const pe = docs.find((d) => d.name === W.PERILS);
    assert.deepEqual(W.detectTests(W.parseResult(W.pickResult(pe.results, 3).text).body), [{ key: 'willpower', modifier: 0, label: 'Willpower +0', difficulty: 'Challenging' }]);
});

test('detectTests reads the number of the book; inline dice; table total', () => {
    assert.deepEqual(W.detectTests('must make a Hard (-20) Willpower Test or suffer 1d5').map((t) => [t.key, t.modifier]), [['willpower', -20]]);
    assert.deepEqual(W.detectTests('a Routine (+10) Willpower Test or a Challenging (+0) Strength Test').map((t) => t.key), ['willpower', 'strength']);
    assert.deepEqual(W.detectTests('no test here'), []);
    assert.equal(W.withInlineRolls('stunned for 1d5 Rounds, 3d10 metres, 2 Rounds'), 'stunned for [[/r 1d5]] Rounds, [[/r 3d10]] metres, 2 Rounds');
    assert.equal(W.tableTotal(47, 30), 77);
});

test('Favored by the Warp: both spellings; exactly one of the two results is taken', () => {
    assert.equal(W.hasFavoredByTheWarp(['Strong Minded', 'Favored by the Warp']), true);
    assert.equal(W.hasFavoredByTheWarp(['favoured by the warp']), true);
    assert.equal(W.hasFavoredByTheWarp(['Favored By The Warp (1)', ' FAVOURED  by the  Warp ', 'Favored-by-the-Warp']), true, 'spacing, case and suffixes do not matter');
    assert.equal(W.hasFavoredByTheWarp(['Warp Conduit']), false);
    const o = [{ roll: 10 }, { roll: 80 }];
    assert.equal(W.chooseOne(o, 1).roll, 80);
    assert.equal(W.chooseOne(o, '0').roll, 10);
    assert.equal(W.chooseOne(o, 2), null);
    assert.equal(W.chooseOne([{ roll: 1 }], 0), null);
});
