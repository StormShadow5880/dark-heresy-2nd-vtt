import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import yaml from 'js-yaml';
import { effectView } from '../src/module/rules/item-effect-view.mjs';

const wm = new Map(Object.entries(yaml.load(readFileSync(new URL('../src/data/weapon-mod-effects.yml', import.meta.url), 'utf8'))));
const ie = new Map(Object.entries(yaml.load(readFileSync(new URL('../src/data/item-effects.yml', import.meta.url), 'utf8'))).map(([k, v]) => [k.slice(k.indexOf('/') + 1), v]));
const view = (item) => effectView(item, { wmDefaults: wm, itemDefaults: ie });

test('a weapon modification shows the compendium definition of its name, automatic and manual rows apart', () => {
    const v = view({ type: 'weaponModification', name: 'Compact', system: { effects: [] } });
    assert.equal(v.source, 'compendium');
    assert.ok(v.rows.some((r) => !r.manual && /damage -1/.test(r.text)));
    assert.ok(v.rows.some((r) => r.manual && /-20/.test(r.text)));
});

test('an ordinary item shows its data; one without data says so; homebrew uses its own list; custom is marked', () => {
    assert.equal(view({ type: 'tool', name: 'Medi-kit' }).source, 'compendium');
    assert.deepEqual(view({ type: 'tool', name: 'Rope' }), { source: 'none', rows: [] });
    const home = view({ type: 'tool', name: 'Gold Kit', system: { effects: [{ op: 'test-bonus', value: 5, skills: ['medicae'] }] } });
    assert.equal(home.source, 'item');
    assert.match(home.rows[0].text, /\+5 to medicae/);
    assert.equal(view({ type: 'tool', name: 'Medi-kit', flags: { 'dark-heresy-2nd': { customEffects: true } }, system: { effects: [] } }).source, 'custom');
});

test('talents and attack specials say their rules are code; ammunition, psychic powers and unrelated types have no panel', () => {
    assert.deepEqual(view({ type: 'talent', name: 'Sprint' }), { source: 'code', rows: [] });
    assert.equal(view({ type: 'attackSpecial', name: 'Tearing' }).source, 'code');
    assert.equal(view({ type: 'ammunition', name: 'Hotshot' }), null);
    assert.equal(view({ type: 'psychicPower', name: 'Smite' }), null);
    assert.equal(view({ type: 'journalEntry', name: 'x' }), null);
});
