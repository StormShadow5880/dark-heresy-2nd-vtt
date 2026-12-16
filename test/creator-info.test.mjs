import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { choiceInfoHtml, refDetail } from '../src/module/creator/info.mjs';

const lang = JSON.parse(fs.readFileSync('src/lang/en.json', 'utf8'));
const get = (k) => k.split('.').reduce((o, p) => o?.[p], lang);
const t = (k) => get(k) ?? k;
const sources = { talents: new Map([['weapon training', { benefit: '<p>Use <b>weapons</b>.</p>', prerequisites: 'None', aptitudes: 'Finesse' }]]), traits: new Map() };

test('skill text and speciality list', () => {
    const o = (spec) => ({ value: spec, label: spec, ref: { type: 'skill', skill: 'scholasticLore', spec } });
    const html = choiceInfoHtml({ value: 'Tactica', options: [o('Tactica'), o('Legend')] }, sources, {}, t);
    assert.match(html, /Tactica/);
    assert.match(html, /Legend/);
    assert.match(html, /is-selected/);
});

test('talent text comes from the compendium, tags stripped', () => {
    const d = refDetail({ type: 'talent', name: 'Weapon Training', spec: 'Las' }, sources, {}, t);
    assert.match(d.html, /Use weapons\./);
    assert.doesNotMatch(d.html, /<b>weapons/);
    assert.match(d.html, /Finesse/);
});

test('empty choice and option without text', () => {
    const html = choiceInfoHtml({ value: '', options: [{ value: 'a', label: 'Alpha' }] }, sources, {}, t);
    assert.match(html, new RegExp(get('DH2.Creator.Info.Empty').slice(0, 10)));
    assert.match(html, new RegExp(get('DH2.Creator.Info.NoText').slice(0, 10)));
});

test('language files in parity for Skill and Info', () => {
    const de = JSON.parse(fs.readFileSync('src/lang/de.json', 'utf8'));
    for (const k of ['Skill', 'Info']) assert.deepEqual(Object.keys(de.DH2.Creator[k]).sort(), Object.keys(lang.DH2.Creator[k]).sort());
});
