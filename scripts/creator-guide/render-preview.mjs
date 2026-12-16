#!/usr/bin/env node
/**
 * Screenshots of the creator guide (closed and open box, tooltips): the REAL template creator.hbs and the real guide module are rendered
 * with Handlebars and the compiled stylesheet; no Foundry. Texts come from src/lang/de.json.   node scripts/creator-guide/render-preview.mjs <out-dir>
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import Handlebars from 'handlebars';
import sass from 'sass';
import { guideForStep, tipHtml } from '../../src/module/creator/guide.mjs';

const out = process.argv[2] ?? 'preview';
fs.mkdirSync(out, { recursive: true });
const lang = JSON.parse(fs.readFileSync('src/lang/de.json', 'utf8'));
const get = (o, k) => k.split('.').reduce((a, b) => (a ? a[b] : undefined), o);
const t = (k, d) => { const v = get(lang, k); return typeof v !== 'string' ? k : d ? v.replace(/\{(\w+)\}/g, (m, n) => (n in d ? d[n] : m)) : v; };
Handlebars.registerHelper({ eq: (a, b) => a === b, eqs: (a, b) => String(a) === String(b), concat: (...a) => a.slice(0, -1).join('') });
const hbs = fs.readFileSync('src/templates/creator/creator.hbs', 'utf8');
const template = Handlebars.compile(hbs);
const css = ['ui', 'creator'].map((f) => sass.renderSync({ file: `src/scss/${f}.scss`, includePaths: ['src/scss'] }).css.toString()).join('\n');

const chars = ['weaponSkill', 'ballisticSkill', 'strength', 'toughness', 'agility', 'intelligence', 'perception', 'willpower', 'fellowship', 'influence'];
const labels = { weaponSkill: ['Weapon Skill', 'WS'], ballisticSkill: ['Ballistic Skill', 'BS'], strength: ['Strength', 'S'], toughness: ['Toughness', 'T'], agility: ['Agility', 'Ag'], intelligence: ['Intelligence', 'Int'], perception: ['Perception', 'Per'], willpower: ['Willpower', 'WP'], fellowship: ['Fellowship', 'Fel'], influence: ['Influence', 'Inf'] };
const values = { weaponSkill: 31, ballisticSkill: 35, strength: 39, toughness: 42, agility: 40, intelligence: 28, perception: 33, willpower: 36, fellowship: 30, influence: 25 };
const ctxGuide = { chars: values, owned: new Set(['agility', 'finesse', 'general']), sampleValue: 40, talents: [], quotes: { char: { agility: { advanceable: true, label: 'Agility', fromName: 'Simple', toName: 'Intermediate', required: ['Agility', 'Finesse'], matched: ['Agility', 'Finesse'], matches: 2, cost: 250, valueFrom: 40, valueTo: 45 } } } };

function page(step, open, tipKey = null) {
    const box = guideForStep(step, ctxGuide, t);
    const context = {
        steps: [{ id: 'welcome', label: 'The Summons', index: 1, complete: true }, { id: 'homeworld', label: 'The World That Bore You', index: 2, complete: true }, { id: 'characteristics', label: 'Flesh and Spirit', index: 3, current: true }],
        progress: 25, stepLabel: step === 'characteristics' ? 'Flesh and Spirit' : 'Your Past', at: { [step]: true }, step, blockers: [], method: 'roll', veteran: false, rerollUsed: false,
        draft: { homeWorldId: 'x' }, pointBuy: { total: 60 }, canBack: true, canNext: true, isLast: false,
        legacyRule: false, swapping: 'strength', canResetDice: true,
        dice: Object.fromEntries(['Hint', 'Tip', 'Reset', 'Base', 'Roll', 'Home', 'Total', 'LegacyNote', 'Adopt'].map((k) => [k.toLowerCase(), t(`DH2.Creator.Dice.${k}`)])),
        chars: chars.map((k, i) => { const mod = { strength: 5, toughness: 5, influence: -5 }[k] ?? 0; const sum = 8 + ((i * 5) % 11); return { key: k, label: labels[k][0], short: labels[k][1], kind: mod > 0 ? 'positive' : mod < 0 ? 'negative' : 'normal', dice: '3 + 5', diceSum: sum, modifier: mod, modifierText: mod > 0 ? '+5' : mod < 0 ? '−5' : '–', modifierClass: mod > 0 ? 'pos' : mod < 0 ? 'neg' : '', rolled: true, base: 20, value: 20 + sum + mod, canSwap: k !== 'influence', swapFrom: k === 'strength', canReroll: true, calcText: `20 + 3 + 5 ${mod ? (mod > 0 ? '+ 5' : '− 5') : ''}` }; }),
        guide: { ...box, visible: true, open, label: t('DH2.Creator.Guide.Ui.Info'), glossary: t('DH2.Creator.Guide.Ui.Glossary') },
        guideMode: { label: 'Leitfaden', hint: '', options: [{ value: 'auto', label: 'Automatisch anzeigen', selected: true }, { value: 'collapsed', label: 'Eingeklappt anzeigen' }, { value: 'hidden', label: 'Ausblenden' }] },
        summary: { chars: [], aptitudes: [] },
    };
    const tip = tipKey ? tipHtml(tipKey, ctxGuide, t) : null;
    return `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#0c0c0b;font-family:Signika,sans-serif}${css}
    .dh-fake-tip{position:absolute;left:520px;top:470px;max-width:360px;padding:8px 10px;background:#1b1b19;border:1px solid #b69a62;color:#d9d0bd;font-size:13px}
    .dh-fake-tip .dh-guide-tip b{color:#c9ae78}.dh-fake-tip p{margin:4px 0 0}.dh-fake-tip ul{margin:4px 0 0;padding-left:16px}</style>
    <div class="application dh-creator dh-ui" style="width:1240px;height:780px;position:relative"><div class="window-content" style="height:100%">${template(context)}</div>${tip ? `<div class="dh-fake-tip">${tip}</div>` : ''}</div>`;
}

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch();
const p = await browser.newPage({ viewport: { width: 1260, height: 800 }, deviceScaleFactor: 1 });
const shots = [['guide-open', 'characteristics', true, null], ['guide-closed', 'characteristics', false, null], ['guide-tip-attribute', 'characteristics', false, 'char:agility'], ['guide-tip-aptitude', 'characteristics', true, 'apt:Finesse'], ['dice-swap', 'characteristics', false, null]];
for (const [name, step, open, tip] of shots) {
    await p.setContent(page(step, open, tip));
    await p.screenshot({ path: `${out}/${name}.png` });
}
await browser.close();
console.log('ok');
