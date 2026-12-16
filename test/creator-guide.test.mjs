import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setup } from './creator-helpers.mjs';

setup();
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const g = await import('../src/module/creator/guide.mjs');
const ch = await import('../src/module/creator/character.mjs');
const adv = await import('../src/module/rules/advancement.mjs');
const advData = await import('../src/module/rules/advancement-data.mjs');
const { CHARACTERISTICS } = await import('../src/module/creator/data.mjs');

const read = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, `src/lang/${l}.json`), 'utf8'));
const at = (obj, key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), obj);
const translator = (l) => {
    const lang = read(l);
    return (key, data) => {
        const v = at(lang, key);
        if (typeof v !== 'string') return key;
        return data ? v.replace(/\{(\w+)\}/g, (m, k) => (k in data ? data[k] : m)) : v;
    };
};
const words = (s) => String(s).split(/\s+/).filter(Boolean).length;

for (const l of ['de', 'en']) {
    const t = translator(l);
    test(`guide (${l}): every real creation step has a guide with title, explanation, why and watch`, () => {
        const stepIds = ch.STEPS.map((s) => s.id);
        assert.deepEqual([...stepIds].sort(), [...g.GUIDE_STEP_IDS].sort(), 'guide steps = creator steps');
        for (const id of stepIds) {
            const box = g.guideForStep(id, {}, t);
            for (const f of ['title', 'why', 'watch']) assert.ok(box[f] && !box[f].startsWith('DH2.'), `${id}.${f}`);
            assert.ok(box.paragraphs[0] && !box.paragraphs[0].startsWith('DH2.'), `${id}.intro`);
            const n = words(`${box.paragraphs[0]} ${box.why} ${box.watch}`);
            assert.ok(n >= 40 && n <= 150, `${id}: ${n} words`);
        }
    });

    test(`guide (${l}): tips exist for every characteristic, aptitude and term`, () => {
        for (const c of CHARACTERISTICS) assert.ok(g.tipHtml(`char:${c.key}`, {}, t)?.includes('dh-guide-tip'), c.key);
        for (const id of Object.keys(advData.APTITUDES)) assert.ok(g.tipHtml(`apt:${id}`, {}, t), id);
        for (const terms of Object.values(g.STEP_TERMS)) for (const id of terms) assert.ok(g.tipHtml(`term:${id}`, {}, t), id);
        assert.equal(g.tipHtml('term:doesNotExist', {}, t), null);
    });

    test(`guide (${l}): no Dark Heresy 2 / DH2 / Imperium Maledictum wording in the guide texts`, () => {
        const lang = JSON.stringify(read(l).DH2.Creator.Guide);
        assert.doesNotMatch(lang, /Dark Heresy|DH2|Imperium Maledictum|Rulebook|Regelwerk|Regelbuch/i);
    });
}

test('guide: German and English have the same keys', () => {
    const flat = (o, p = '') => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v, `${p}${k}.`) : [`${p}${k}`]));
    assert.deepEqual(flat(read('en').DH2.Creator.Guide).sort(), flat(read('de').DH2.Creator.Guide).sort());
});

test('guide: display state per player (auto, collapsed, hidden; a choice by hand is kept)', () => {
    assert.deepEqual(g.boxState('auto', {}, 'homeworld'), { visible: true, open: true });
    assert.deepEqual(g.boxState('collapsed', {}, 'homeworld'), { visible: true, open: false });
    assert.deepEqual(g.boxState('hidden', {}, 'homeworld'), { visible: false, open: false });
    assert.deepEqual(g.boxState('auto', { homeworld: false }, 'homeworld'), { visible: true, open: false }, 'closed by hand stays closed');
    assert.deepEqual(g.boxState('collapsed', { homeworld: true }, 'homeworld'), { visible: true, open: true });
    assert.deepEqual(g.boxState('hidden', { homeworld: true }, 'homeworld'), { visible: false, open: false });
    assert.deepEqual(g.boxState('modal', { xp: true }, 'xp'), { visible: true, open: false, modal: true }, 'default: a button that opens a window');
    assert.deepEqual(g.boxState('nonsense', {}, 'xp'), { visible: true, open: false, modal: true }, 'unknown mode falls back to the window');
    assert.deepEqual(g.normalizeOpenMap({ homeworld: true, bogus: true, xp: 'yes' }), { homeworld: true });
});

test('guide: the explanations stay available when the box is hidden (tips do not depend on the mode)', () => {
    const t = translator('de');
    assert.equal(g.boxState('hidden', {}, 'xp').visible, false);
    assert.ok(g.tipHtml('term:aptitude', {}, t));
});

test('guide: attribute bonus comes from the real rule (39 -> 3, 40 -> 4)', () => {
    const t = translator('de');
    assert.equal(g.bonusOfValue(39), 3);
    assert.equal(g.bonusOfValue(40), 4);
    const box = g.guideForStep('characteristics', { chars: { agility: 39 } }, t);
    assert.ok(box.example.lines.some((l) => l.includes('39') && l.includes('3') && l.includes('40') && l.includes('4')));
    const tip = g.tipHtml('char:agility', { chars: { agility: 39 } }, t);
    assert.match(tip, /39/);
    const after = g.tipHtml('char:agility', { chars: { agility: 40 } }, t);
    assert.match(after, /Attributswert 40 → Attributsbonus 4/, 'the explanation follows the value');
});

test('guide: aptitude XP examples come from the cost tables, no typed prices', () => {
    const t = translator('en');
    const box = g.guideForStep('aptitudes', {}, t);
    const text = box.example.lines.join(' ');
    for (const count of [2, 1, 0]) {
        assert.ok(text.includes(`${count} of 2 matching aptitudes: ${adv.lookupCost(advData.SKILL_COSTS, count, 2)} XP`));
        assert.ok(text.includes(`${adv.lookupCost(advData.CHARACTERISTIC_COSTS, count, 2)} XP`));
        assert.ok(text.includes(`${adv.lookupCost(advData.TALENT_COSTS, count, 1)} XP`));
    }
    // an aptitude gives cheaper advances
    assert.ok(adv.lookupCost(advData.SKILL_COSTS, 2, 2) < adv.lookupCost(advData.SKILL_COSTS, 0, 2));
});

test('guide: aptitude examples are derived from the rule tables and the talent index (nothing invented)', () => {
    const ex = g.aptitudeExamples('tech', { talents: [{ name: 'Tech Talent', aptitudes: 'Tech, Knowledge' }, { name: 'Other', aptitudes: 'Social, Finesse' }] });
    assert.ok(ex.skills.includes('Tech Use'));
    assert.deepEqual(ex.talents, ['Tech Talent']);
    for (const s of ex.skills) assert.ok(Object.keys(advData.SKILL_APTITUDES).some((k) => advData.SKILL_APTITUDES[k].includes('tech')));
    const t = translator('en');
    const html = g.tipHtml('apt:Tech', { talents: [{ name: 'Tech Talent', aptitudes: 'Tech' }], owned: new Set(['tech']) }, t);
    assert.match(html, /Tech Use/);
    assert.match(html, /Tech Talent/);
    assert.match(html, /You have this aptitude/);
    assert.match(g.tipHtml('apt:Tech', { owned: new Set() }, t), /do not have this aptitude/);
});

test('guide: skill training example uses the real bonuses (Unknown -20, Known 0, Trained +10, Experienced +20, Veteran +30)', () => {
    const t = translator('en');
    const box = g.guideForStep('skills', { sampleValue: 40 }, t);
    const targets = box.example.lines.filter((l) => /target/.test(l));
    assert.deepEqual(targets.map((l) => Number(l.match(/target (\d+)/)[1])), [20, 40, 50, 60, 70]);
});

test('guide: cost tip explains a real quote (aptitudes with check marks, matches, cost, bonus change)', () => {
    const t = translator('en');
    const quote = { advanceable: true, maxed: false, label: 'Agility', fromName: 'Simple', toName: 'Intermediate', required: ['Agility', 'Finesse'], matched: ['Agility'], matches: 1, cost: 500, valueFrom: 35, valueTo: 40 };
    const html = g.tipHtml('quote:char:agility', { quotes: { char: { agility: quote } } }, t);
    assert.match(html, /✓ Agility/);
    assert.match(html, /✗ Finesse/);
    assert.match(html, /1 of 2/);
    assert.match(html, /500 XP/);
    assert.match(html, /bonus 3 → 4/);
    const same = g.tipHtml('quote:char:agility', { quotes: { char: { agility: { ...quote, valueFrom: 31, valueTo: 36 } } } }, t);
    assert.match(same, /stays at 3/, 'a bonus that does not change is said so');
    assert.match(g.tipHtml('quote:char:agility', { quotes: { char: { agility: { ...quote, advanceable: false, error: 'Nope' } } } }, t), /Nope/);
});

test('guide: prerequisites tip reuses the result of the existing check', () => {
    const t = translator('en');
    const html = g.tipHtml('prereq', { talentQuote: { prerequisiteCheck: { empty: false, status: 'unmet', unmet: ['Per 40'], manual: [], clauses: [{ text: 'Ag 35', status: 'met' }, { text: 'Per 40', status: 'unmet' }] } } }, t);
    assert.match(html, /✓ Ag 35/);
    assert.match(html, /✗ Per 40/);
    assert.match(html, /1 prerequisite/);
    assert.match(g.tipHtml('prereq', { talentQuote: { prerequisiteCheck: { empty: true } } }, t), /No prerequisites/);
});

test('guide: craftsmanship table follows the Manufactorum rule (Poor x0.5 / -1, Good x2 / +2, Best x4 / +4)', () => {
    const t = translator('en');
    const lines = g.guideForStep('equipment', {}, t).example.lines;
    assert.match(lines[0], /Poor: price × 0.5, availability -1/);
    assert.match(lines[1], /Common: price × 1, availability ±0/);
    assert.match(lines[2], /Good: price × 2, availability \+2/);
    assert.match(lines[3], /Best: price × 4, availability \+4/);
});

test('guide: opening it changes nothing (inputs are frozen, outputs are plain text)', () => {
    const t = translator('de');
    const ctx = Object.freeze({ chars: Object.freeze({ agility: 41 }), owned: new Set(), quotes: Object.freeze({}), talents: Object.freeze([]), xp: Object.freeze({ total: 1000, spent: 0, available: 1000 }), fate: Object.freeze({ threshold: 3, current: 3 }) });
    for (const id of g.GUIDE_STEP_IDS) assert.doesNotThrow(() => g.guideForStep(id, ctx, t));
    assert.doesNotThrow(() => g.tipHtml('char:agility', ctx, t));
});

test('guide: it explains only, it does not touch the draft or the rules (static check of the module)', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/module/creator/guide.mjs'), 'utf8');
    assert.doesNotMatch(src, /from '\.\/draft\.mjs'|from '\.\/finalize\.mjs'|game\./);
    const wiz = fs.readFileSync(path.join(ROOT, 'src/module/creator/wizard.mjs'), 'utf8');
    // the guide actions only toggle the display and open tooltips: no draft mutation inside them
    const block = wiz.slice(wiz.indexOf('static async #onToggleGuide'), wiz.indexOf('static async #onToggleLog'));
    assert.doesNotMatch(block, /this\.draft|#changed|setHomeWorld|finalizeCharacter/);
});

test('guide: the settings are personal (client scope), no world-wide setting', () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/module/dark-heresy-settings.mjs'), 'utf8');
    for (const k of ['creatorGuide', 'creatorGuideOpen']) {
        const m = src.match(new RegExp(`SETTINGS\\.${k}, \\{[\\s\\S]*?\\n        \\}\\);`));
        assert.ok(m, k);
        assert.match(m[0], /scope: 'client'/);
    }
});

test('guide: every key the code asks for exists', () => {
    const de = read('de').DH2.Creator.Guide;
    const src = fs.readFileSync(path.join(ROOT, 'src/module/creator/guide.mjs'), 'utf8');
    const missing = [];
    for (const m of src.matchAll(/T\(t, '([A-Za-z0-9_.]+)'/g)) if (typeof at(de, m[1]) !== 'string') missing.push(m[1]);
    for (const key of ['Ui.Level0', 'Ui.Level4', 'Craft.poor', 'Craft.best']) if (typeof at(de, key) !== 'string') missing.push(key);
    assert.deepEqual(missing, []);
});

test('guide: the template carries the box, the tips and the personal mode switch', () => {
    const hbs = fs.readFileSync(path.join(ROOT, 'src/templates/creator/creator.hbs'), 'utf8');
    assert.match(hbs, /\{\{> guideBox\}\}/);
    assert.match(hbs, /toggleGuide/);
    assert.match(hbs, /openGuide/);
    assert.match(hbs, /data-guide-mode/);
    assert.match(hbs, /key=\(concat "char:" c\.key\)/);
});
