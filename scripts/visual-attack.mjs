/**
 * Visual check of the attack window outside of Foundry.
 * It renders the REAL template (src/templates/prompt/weapon-roll-prompt.hbs) with the REAL stylesheets (src/scss, compiled) and the production view functions
 * (src/module/rules/attack-view.mjs). Only the data (actor, weapon, talents, modifiers) is simulated, and Foundry's own window frame is reduced to a header and a body.
 * It is a look at the design, not a test of the rules, and no replacement for a run in Foundry.
 *
 * Run:  npm i --no-save handlebars sass   (once)   then   node scripts/visual-attack.mjs [--shots]
 * Output: docs/visual/*.html (open in a browser), with --shots also docs/visual/*.png (needs playwright).
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import Handlebars from 'handlebars';
import * as sassNs from 'sass';
const sass = sassNs.default ?? sassNs;
import { aimSegments, attackTiles, dialFill, dualView, rangedFacts, situationToggles, talentViews, weaponSummary, weaponTags } from '../src/module/rules/attack-view.mjs';
import { resultSummary } from '../src/module/rules/roll-summary.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'docs/visual');
mkdirSync(out, { recursive: true });
const lang = JSON.parse(readFileSync(resolve(root, 'src/lang/en.json'), 'utf8'));
const lookup = (key) => key.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), lang) ?? lang[key] ?? key;

const H = Handlebars.create();
H.registerHelper({
    dhlog: () => '', eq: (a, b) => a === b, gt: (a, b) => a > b, lowercase: (s) => String(s ?? '').toLowerCase(),
    signed: (v) => { const n = Math.trunc(Number(v)) || 0; return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : '0'; },
    localize: (k) => lookup(k), checked: (v) => (v ? 'checked' : ''),
    arrayToObject: (a) => Object.fromEntries((a ?? []).map((x) => [x, x])),
    selectOptions: (choices, opts) => new H.SafeString(Object.entries(choices ?? {}).map(([v, l]) => `<option value="${v}" ${String(opts.hash.selected) === String(v) ? 'selected' : ''}>${l}</option>`).join('')),
});
const template = H.compile(readFileSync(resolve(root, 'src/templates/prompt/weapon-roll-prompt.hbs'), 'utf8'));

const compile = (f) => (typeof sass.compile === 'function'
    ? sass.compile(resolve(root, 'src/scss', f), { loadPaths: [root], quietDeps: true }).css
    : sass.renderSync({ file: resolve(root, 'src/scss', f), includePaths: [root] }).css.toString()); // the older sass of the build
const css = ['ui.scss'].map(compile).join('\n');
const chrome = `
body{margin:0;min-height:100vh;background:#0b0b0c;display:flex;align-items:flex-start;justify-content:center;padding:16px;box-sizing:border-box}
.application.dh-dialog{display:flex;flex-direction:column;position:relative;font-size:14px}
.application.dh-dialog>.window-header{display:flex;align-items:center;gap:8px;padding:0 8px}
.application.dh-dialog>.window-header .window-title{flex:1}
.application.dh-dialog>.window-content{display:flex;flex-direction:column;min-height:0}
.dh-sidebar-sim{position:fixed;right:0;top:0;bottom:0;background:#222;color:#888;display:grid;place-items:center;writing-mode:vertical-rl;font:12px sans-serif}
`;
const layoutSource = readFileSync(resolve(root, 'src/module/ui/attack-layout.mjs'), 'utf8').replace(/^export /gm, '');
const script = layoutSource + `
fitTags(document);placeTwoWeapon(document);new ResizeObserver(()=>fitTags(document)).observe(document.querySelector('.dm-card__text'));
document.querySelectorAll('.dm-tag--more').forEach(b=>b.addEventListener('click',()=>toggleTagDetail(document)));
if(document.body.dataset.detail)toggleTagDetail(document,true);

// only the window mechanics of this page (Foundry does this in the application class): tabs and the panel
document.querySelectorAll('.dm-tab[data-tab]').forEach(b=>b.addEventListener('click',()=>{const r=document.querySelector('.dm-attack');r.dataset.tab=b.dataset.tab;r.dataset.open='true';document.querySelectorAll('.dm-tab[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)))}));
document.querySelectorAll('[data-dm-panel]').forEach(b=>b.addEventListener('click',()=>{const r=document.querySelector('.dm-attack');r.dataset.open=String(r.dataset.open!=='true')}));
document.querySelectorAll('.dm-mode,.dm-talent,.dm-toggle,.dm-aim').forEach(b=>b.addEventListener('click',()=>{if(b.getAttribute('aria-disabled')!=='true')b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'))}));
`;

const MOD_NAMES = ['Weapon bonus', 'Aim', 'Sight', 'Stunned target', 'Custom Grip', 'Range', 'Outnumbering', 'Double Team', 'Difficulty', 'Free modifier', 'Hatred (Orks)', 'One-on-One', 'Two-Weapon penalty', 'Hard target', 'Called shot', 'Size of the target', 'Cover', 'Charge', 'Inspire', 'Tactical Advance', 'Targeting', 'Prone target', 'Haywire', 'Fear', 'Sanctic Purity'];
const lines = (n) => Array.from({ length: n }, (_, i) => { const v = (i % 3 === 0 ? -1 : 1) * (5 + (i % 4) * 5); return { label: MOD_NAMES[i % MOD_NAMES.length] + (i >= MOD_NAMES.length ? ` ${i}` : ''), value: v, text: v > 0 ? `+${v}` : `−${Math.abs(v)}` }; });
const talents = (n, names) => Array.from({ length: n }, (_, i) => ({ tick: `t${i}`, name: names?.[i] ?? `Talent ${i + 1}`, label: names?.[i] ?? `Talent ${i + 1}`, tip: i % 2 ? 'Effect text of the talent as the rules module holds it.' : '', checked: i % 4 === 1, auto: i === 2, disabled: i === 5 ? 'no Fate Point left' : '', talent: 'x', source: 'GRW' }));

const MELEE_ACTIONS = ['Standard Attack', 'Swift Attack', 'Lightning Attack', 'All Out Attack', 'Charge', 'Called Shot', 'Feint', 'Knock Down'].map((name, i) => ({ name, disabled: i === 2, reason: 'needs the talent Lightning Attack', label: name }));
const RANGED_ACTIONS = ['Standard Attack', 'Semi-Auto Burst', 'Full Auto Burst', 'Suppressing Fire - Semi', 'Suppressing Fire - Full', 'Called Shot'].map((name, i) => ({ name, disabled: i === 4, reason: 'needs bracing', label: name }));
const MODS = (n) => Array.from({ length: n }, (_, i) => ({ name: ['Red-Dot Sight', 'Custom Grip', 'Mono-Edge', 'Suspensor', 'Telescopic Sight', 'Fire Selector', 'Silencer', 'Compact Frame', 'Reinforced Stock'][i % 9] + (i > 8 ? ` ${i}` : ''), isWeaponModification: true }));

function scenario(o) {
    const ranged = !!o.ranged;
    const weapon = {
        id: 'w1', name: o.weaponName ?? (ranged ? 'Hellgun' : 'Power Sword'), img: '', isMelee: !ranged, isRanged: ranged, usesAmmo: ranged, items: MODS(o.mods ?? 2),
        system: { damage: ranged ? '1d10+4' : '1d10+5', damageType: ranged ? 'Energy' : 'Energy', penetration: ranged ? 7 : 5, clip: { value: 24, max: 40 } },
    };
    const modLines = lines(o.lines ?? 6);
    const applied = modLines.reduce((n, l) => n + l.value, 0);
    const base = ranged ? 44 : 41;
    const result = { base, lines: modLines, applied: Math.max(-60, Math.min(60, applied)), capped: Math.abs(applied) > 60, target: base + Math.max(-60, Math.min(60, applied)) };
    const talentOptions = talents(o.talents ?? 4, o.talentNames);
    const data = {
        sourceActor: { name: 'Sister Hespera', img: '' }, weapon, weaponSelect: !!o.weaponSelect, weapons: [weapon, { ...weapon, id: 'w2', name: 'Chain Sword', isSelected: false }],
        actionOptions: ranged ? RANGED_ACTIONS : MELEE_ACTIONS, action: o.action ?? 'Standard Attack', baseChar: ranged ? 'BS' : 'WS', baseTarget: base, canAim: true,
        aims: { 0: 'None', 10: 'Half (+10)', 20: 'Full (+20)' }, difficulties: { 0: 'Challenging (+0)', 10: 'Routine (+10)' }, modifiers: { aim: 10, difficulty: 0, modifier: 0, attack: 0 },
        sightOptions: [{ value: 'none', label: 'Clear sight' }, { value: 'dim', label: 'Dim light (−10)' }], visibility: 'none', sightNote: o.sight ?? '', talentOptions, talentPlan: { applied: [] },
        result, trainingMissing: o.training ?? '', trainingNote: o.training ? 'Untrained weapon: −20 once on the attack (the penalty is not applied here).' : '', reachNote: o.reach ?? '',
        stunned: { source: o.autoStunned ? 'auto' : 'manual' }, targetStunnedManual: false, outnumbering: false, intoMelee: false, heavyText: ranged && o.heavy ? 'Heavy weapon' : '', braced: false,
        ammoText: ranged ? 'Hellgun Flasks' : '', distance: ranged ? 18 : 2, rangeName: ranged ? 'Short Range' : '', rangeBonus: ranged ? 10 : 0, fireRate: 1,
        twoWeaponOptions: o.dual ? [{ id: 'w3', name: o.dualName ?? (ranged ? 'Laspistol' : 'Chain Sword'), allowed: true, selected: true }] : [], twoWeaponActions: ['Standard Attack', 'Swift Attack'],
        twoWeaponChoice: { enabled: o.dual === 'on', weaponId: 'w3', action: 'Standard Attack' }, twoWeaponPlan: o.dual ? { allowed: true, enabled: o.dual === 'on', penalty: -20, penaltyFrom: 'Two-Weapon Attack', reasons: [] } : null,
        remembered: !!o.remembered,
    };
    const { tiles, more } = attackTiles(data.actionOptions, data.action, ranged);
    data.ui = {
        compact: true, open: !!o.open, tab: o.tab ?? 'options', icons: '../../src/icons/attack', tiles, more, fill: dialFill(result.target), fillFrom: dialFill(result.target), count: modLines.length,
        aim: aimSegments(data.aims, data.modifiers.aim), talents: talentViews(talentOptions), sights: data.sightOptions.map((s) => ({ ...s, selected: s.value === 'none' })),
        dual: dualView({ options: data.twoWeaponOptions, choice: data.twoWeaponChoice, plan: data.twoWeaponPlan, lookup: () => ({ id: 'w3', name: data.twoWeaponOptions[0]?.name, img: '', isRanged: ranged, usesAmmo: ranged, system: { damage: ranged ? '1d10+2' : '1d10+3', damageType: 'Energy', penetration: ranged ? 3 : 2, clip: { value: 18, max: 30 } } }) }),
        toggles: situationToggles(data), tags: weaponTags(weapon.items), facts: rangedFacts({ weapon, ammoText: data.ammoText, distance: data.distance, rangeName: data.rangeName, rangeBonus: data.rangeBonus, status: o.status ?? '' }),
    };
    return data;
}

function page(name, o) {
    const data = scenario(o);
    let body = template(data);
    // set the panel the way the application class does (data attributes), the rest is the real markup
    body = body.replace('class="dh-prompt-body dm-attack"', `class="dh-prompt-body dm-attack" data-overlay="${o.overlay ? 'true' : 'false'}"`);
    const width = o.width ?? (o.overlay ? 520 : o.open ? 860 : 520);
    const html = `<!doctype html><html><meta charset="utf-8"><title>${name}</title><style>${css}\n${chrome}</style>
<body ${o.detail ? 'data-detail="1"' : ''} style="${o.scale ? `zoom:${o.scale}` : ''}"><div class="dh-sidebar-sim">sidebar</div>
<form class="application dh-prompt dh-ui dh-dialog" style="width:${width}px"><header class="window-header"><span class="window-title">Weapon Attack</span></header><section class="window-content">${body}</section></form>
<script>${script}</script></html>`;
    writeFileSync(resolve(out, `${name}.html`), html);
    return { name, width: o.viewport?.[0] ?? 1366, height: o.viewport?.[1] ?? 800 };
}

const SHOTS = [
    ['01-melee-compact', { talents: 4 }],
    ['02-melee-modifiers-open', { talents: 4, lines: 8, open: true, tab: 'modifiers' }],
    ['03-melee-25-talents', { talents: 25, open: true, tab: 'talents', lines: 15 }],
    ['04-ranged-compact', { ranged: true, talents: 6, mods: 3, status: '' }],
    ['05-ranged-modifiers-open', { ranged: true, talents: 7, open: true, tab: 'modifiers', lines: 25 }],
    ['06-ranged-many-weapon-mods', { ranged: true, mods: 9, talents: 12, heavy: true, status: 'Jammed' }],
    ['07-small-screen-overlay', { open: true, tab: 'talents', talents: 12, overlay: true, viewport: [1024, 768] }],
    ['08-many-warnings', { training: 'Power', reach: 'The target is 8.5 m away: a melee attack needs it within reach (about 3 m).', sight: 'Darkness: −20 on the attack, no Blind Fighting', remembered: true, talents: 5, autoStunned: true }],
    ['10-scale-125-1366x768', { talents: 12, lines: 15, scale: 1.25, mods: 5, viewport: [1366, 768] }],
    ['11-dual-melee', { dual: 'on', talents: 4, mods: 3 }],
    ['12-dual-ranged', { ranged: true, dual: 'on', talents: 3, mods: 4 }],
    ['13-dual-switch-off', { dual: 'off', talents: 4 }],
    ['14-tags-narrow-window', { ranged: true, mods: 9, width: 400, talents: 0 }],
    ['15-tags-detail-open', { ranged: true, mods: 9, detail: true, talents: 2 }],
    ['09-long-german-names', { talents: 8, weaponName: 'Kettenschwert der Unerschütterlichen Schwesternschaft von Ophelia VII', talentNames: ['Meisterhafter Schwertkämpfer der Schwesternschaft', 'Waffenmeister (Nahkampfwaffen)', 'Unaufhaltsamer Ansturm', 'Beidhändigkeit', 'Zweiwaffenkämpfer (Nahkampf)', 'Blindkampf', 'Rechtschaffener Zorn', 'Eiserne Kiefer'], mods: 6 }],
];
const made = SHOTS.map(([n, o]) => page(n, o));
console.log(`${made.length} pages in docs/visual`);

if (process.argv.includes('--shots')) {
    const { chromium } = createRequire(import.meta.url)('playwright');
    const browser = await chromium.launch();
    for (const m of made) {
        const ctx = await browser.newContext({ viewport: { width: m.width, height: m.height }, deviceScaleFactor: 1 });
        const p = await ctx.newPage();
        await p.goto(`file://${resolve(out, m.name + '.html')}`);
        await p.waitForTimeout(450);
        await p.screenshot({ path: resolve(out, `${m.name}.png`) });
        await ctx.close();
    }
    await browser.close();
    console.log('screenshots written');
}
