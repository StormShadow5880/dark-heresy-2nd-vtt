import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Handlebars from 'handlebars';

/**
 * ApplicationV2 (HandlebarsApplicationMixin) requires every part template to render exactly ONE root element.
 * A second top-level element makes the window fail to open (this once broke the weapon attack prompt).
 */
const ROOT = path.resolve('src/templates');
const hbs = Handlebars.create();

function walk(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const p = path.join(dir, e.name);
        return e.isDirectory() ? walk(p) : p.endsWith('.hbs') ? [p] : [];
    });
}
const all = walk(ROOT);
for (const file of all) hbs.registerPartial('systems/dark-heresy-2nd/templates/' + path.relative(ROOT, file).replaceAll('\\', '/'), fs.readFileSync(file, 'utf8'));
hbs.registerHelper('helperMissing', () => '');
for (const name of ['selectOptions', 'arrayToObject', 'checked', 'toLowerCase', 'gt', 'and', 'eq', 'not', 'concat', 'option', 'defaultVal', 'hideIf', 'hideIfNot', 'isExpanded', 'dhlog', 'getBioOptions', 'cleanFieldName', 'capitalize']) {
    hbs.registerHelper(name, () => '');
}

/** Real localize helper on the English texts, so the tests see the sheet texts */
const EN = JSON.parse(fs.readFileSync(new URL('../src/lang/en.json', import.meta.url), 'utf8'));
const lookup = (key) => key.split('.').reduce((o, p) => (o && typeof o === 'object' ? o[p] : undefined), EN);
hbs.registerHelper('localize', (key, opts) => {
    const text = lookup(key) ?? key;
    const hash = opts?.hash ?? {};
    return text.replace(/\{(\w+)\}/g, (m, k) => (k in hash ? String(hash[k]) : m));
});

hbs.registerHelper('eqs', (a, b) => String(a) === String(b));

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

/** Counts the top-level elements of an HTML fragment (comments and text are ignored). */
function countRoots(html) {
    const stripped = html.replace(/<!--[\s\S]*?-->/g, '');
    let depth = 0;
    let roots = 0;
    for (const m of stripped.matchAll(/<\/?([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
        const tag = m[1].toLowerCase();
        const closing = m[0].startsWith('</');
        const selfClosing = m[2] === '/' || VOID.has(tag);
        if (closing) depth--;
        else {
            if (depth === 0) roots++;
            if (!selfClosing) depth++;
        }
    }
    assert.equal(depth, 0, 'unbalanced tags');
    return roots;
}

// Templates that are used as the (only) part of an ApplicationV2 window
const parts = all
    .map((f) => path.relative(ROOT, f).replaceAll('\\', '/'))
    .filter((rel) => /^(actor\/dossier\/[^/]+|actor\/actor-[^/]+-sheet|item\/item-[^/]+-sheet|prompt\/(weapon|psychic|force|assign)[^/]*|creator\/creator)\.hbs$/.test(rel));

const context = {
    actor: { system: { bio: {} }, items: [] },
    item: { system: {}, effects: [] },
    dossier: { res: { wounds: { bar: {} }, fate: {}, fatigue: {} }, development: {}, psychic: {}, combat: {}, gear: {}, relations: {}, progression: {}, statusTiles: [] },
    rollData: {},
    weapons: [],
    dh: {},
};

test('there are window parts to check', () => {
    assert.ok(parts.length > 20, `found ${parts.length}`);
    assert.ok(parts.includes('prompt/weapon-roll-prompt.hbs'));
    assert.ok(parts.includes('actor/dossier/header.hbs'));
});

for (const rel of parts) {
    test(`${rel} renders exactly one root element`, () => {
        const html = hbs.compile(fs.readFileSync(path.join(ROOT, rel), 'utf8'))(context);
        assert.equal(countRoots(html), 1);
    });
}

const chatContext = {
    id: 'roll1',
    rollData: {
        name: 'Lasgun', action: 'Standard Attack', baseTarget: 55, modifiedTarget: 65, activeModifiers: { aim: 10 }, success: true, dos: 2, roll: { total: 41 },
        showDamage: true, targetActor: { uuid: 'Actor.abc' }, difficulties: {}, damage: 0,
    },
    effectOutput: [],
    damageData: { hits: [{ location: 'Body', totalDamage: 9, totalPenetration: 1, totalFatigue: 0, damageType: 'Energy', damageRoll: { formula: '1d10', result: 5 }, effects: [], righteousFury: [] }] },
    actor: { name: 'Severin', uuid: 'Actor.abc', system: { wounds: { value: 3, max: 12, critical: 0 }, fatigue: { value: 0, max: 5 } } },
    damage: 5, hit: { location: 'Body', damageType: 'Energy' }, hasDamage: true, damageTaken: 4,
};
const chatTemplates = all.map((f) => path.relative(ROOT, f).replaceAll('\\', '/')).filter((rel) => rel.startsWith('chat/') && !rel.includes('/partials/'));

for (const rel of chatTemplates) {
    test(`${rel} renders one dark card (dh-ui dh-card) and no legacy markup`, () => {
        const html = hbs.compile(fs.readFileSync(path.join(ROOT, rel), 'utf8'))(chatContext);
        assert.equal(countRoots(html), 1);
        assert.match(html, /class="dh-ui dh-card/);
        assert.doesNotMatch(html, /dh-wrapper|material-icons/);
    });
}

test('interactive chat controls keep the classes and data attributes the chat handlers rely on', () => {
    const action = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/action-roll-chat.hbs'), 'utf8'))(chatContext);
    assert.match(action, /roll-control__hide-control[^>]*data-toggle="roll1"/);
    assert.match(action, /roll-control__refund[^>]*data-roll-id="roll1"/);
    assert.match(action, /roll-control__fate-reroll[^>]*data-roll-id="roll1"/);
    assert.match(action, /id="roll1"[^>]*style="display: none"/); // the damage block the hide control toggles
    for (const attr of ['data-location', 'data-total-damage', 'data-total-penetration', 'data-total-fatigue', 'data-target-uuid', 'data-damage-type']) {
        assert.match(action, new RegExp(`roll-control__assign-damage[^>]*${attr}=`, 's'));
    }
    const psychic = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/psychic-action-chat.hbs'), 'utf8'))(chatContext);
    assert.match(psychic, /roll-control__hide-control[^>]*data-toggle="roll1"/);
    assert.match(psychic, /roll-control__fate-reroll[^>]*data-roll-id="roll1"/);
});

test('the root counter detects a second top-level element', () => {
    assert.equal(countRoots('<div><p>a</p></div>'), 1);
    assert.equal(countRoots('<div></div><div></div>'), 2);
    assert.equal(countRoots('<!-- c --><div><img src="x"><input></div>'), 1);
});

test('creator wizard: every step renders with exactly one root and a navigation', () => {
    const template = hbs.compile(fs.readFileSync(path.join(ROOT, 'creator/creator.hbs'), 'utf8'));
    for (const step of ['welcome', 'homeworld', 'characteristics', 'background', 'role', 'aptitudes', 'skills', 'vitals', 'elite', 'xp', 'equipment', 'biography', 'review']) {
        for (const method of ['roll', 'pointbuy']) {
            const html = template({
                at: { [step]: true },
                method,
                steps: [{ id: 'welcome', label: 'Welcome', index: 1, current: true }],
                chars: [{ key: 'strength', label: 'Strength', short: 'S', kind: 'positive', formula: '3d10', rolled: false }],
                xp: { talents: [], characteristics: [], skills: [], purchases: [], failed: [] },
                vitals: {},
                elite: {},
                state: { aptitudes: [], bonuses: [], talents: [], traits: [] },
                summary: { chars: [], aptitudes: [] },
                review: { checklist: [], warnings: [], ready: false },
                bio: {},
                pointBuy: { errors: [] },
            });
            assert.equal(countRoots(html), 1, `${step}/${method}`);
            assert.match(html, /creator__nav/);
            assert.match(html, /data-action="next"/);
        }
    }
});

test('barrage / storm and blast request cards', () => {
    const spread = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/spread-request-chat.hbs'), 'utf8'))({
        attackType: 'Psychic Barrage', powerName: 'Mind Lash', attackerName: 'Voss', targetName: 'Cultist', hitCount: 3, extraHits: 2, manyExtra: true, range: 2,
    });
    assert.match(spread, /Choose 2 targets/);
    assert.match(spread, /within 2 m of them/);
    assert.match(spread, /dh-spread__choose/);
    const blast = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/blast-request-chat.hbs'), 'utf8'))({ label: 'Psychic Blast', powerName: 'Flame', attackerName: 'Voss', targetName: 'Cultist', radius: 4 });
    assert.match(blast, /within 4 m/);
    assert.match(blast, /dh-blast__choose/);
});

test('attack card: one message, one row per target, open rows have buttons, answered rows the damage calculation', async () => {
    const { attackCardView } = await import('../src/module/rules/combat-resolution.mjs');
    hbs.registerPartial('systems/dark-heresy-2nd/templates/chat/partials/damage-calc.hbs', fs.readFileSync(path.join(ROOT, 'chat/partials/damage-calc.hbs'), 'utf8'));
    const hitCalc = {
        location: 'Body', rawDamage: 12, damageType: 'Energy', damageFormula: '1d10+3', damageDice: '7 + 3', damageModifiers: [{ name: 'strength bonus', value: 2, text: '+2' }],
        armour: 4, penetration: 1, penetrationModifiers: [], usableArmour: 3, toughnessBonus: 3, reduction: 6, reducedDamage: 6, woundsBefore: 12, woundsAfter: 6, wounds: 6, critical: 0, fatigue: 0,
    };
    const attack = {
        label: 'Psychic Blast', weaponName: 'Flame', attackerName: 'Voss', template: null,
        targets: [
            { uuid: 'A', name: 'Cultist', hits: [{}], state: 'open', notes: ['Dodging works if Cultist can leave the area: 2 m to the edge, Agility bonus 3.'], choices: [{ id: 'dodge', label: 'Dodge', icon: 'fa-person-running', target: 45 }, { id: 'none', label: 'Take the hit', icon: 'fa-burst', target: null }], area: { distance: 1.5 } },
            { uuid: 'B', name: 'Brute', hits: [{}], state: 'done', choice: 'dodge', evasion: { label: 'Dodge', roll: 80, target: 45, success: false, degrees: 0 }, outcome: { prevented: 0, missed: false }, maxWounds: 12, result: { damage: 6, critical: 0, wounds: 6, hits: [hitCalc] }, choices: [] },
            { uuid: 'C', name: 'Thug', hits: [{}, {}, {}], state: 'done', choice: 'dodge', evasion: { label: 'Dodge', roll: 10, target: 45, success: true, degrees: 4 }, outcome: { prevented: 3, missed: true }, maxWounds: 10, result: null, choices: [] },
        ],
    };
    const view = attackCardView(attack);
    assert.equal(view.answered, 2);
    assert.equal(view.allDone, false);
    assert.equal(view.totalWounds, 6);
    const html = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/attack-card-chat.hbs'), 'utf8'))(view);
    assert.match(html, /2 of 3 answered/);
    assert.match(html, /data-uuid="A"/);
    assert.match(html, /data-choice="dodge"/);
    assert.match(html, /Dodge failed|Dodge 80 vs 45 – failed/);
    assert.match(html, /12 − 6 = <b>6<\/b> → <b>6 wounds<\/b>/);
    assert.match(html, /dh-(verdict|target__word)--(missed|dodged|parried)/, 'a stopped attack is told as a verdict');
    assert.match(html, /3 of 3 hits prevented/);
    // an answered row has no buttons any more
    const done = hbs.compile(fs.readFileSync(path.join(ROOT, 'chat/attack-card-chat.hbs'), 'utf8'))(attackCardView({ ...attack, targets: attack.targets.slice(1) }));
    assert.ok(!done.includes('data-choice='));
    assert.match(done, /2 of 2 answered · 6 wounds in total/);
});

test('every partial used in a dossier template is preloaded', () => {
    const preload = fs.readFileSync(path.join(path.dirname(new URL(import.meta.url).pathname), '../src/module/handlebars/handlebars-manager.mjs'), 'utf8');
    for (const f of all) {
        const text = fs.readFileSync(f, 'utf8');
        for (const m of text.matchAll(/\{\{>\s*(systems\/dark-heresy-2nd\/templates\/[^\s}]+\.hbs)/g)) assert.ok(preload.includes(m[1]), `${m[1]} is used as a partial but not preloaded`);
    }
});

test('NPC dossier: the header shows the NPC fields, no experience banner, no aptitudes; the character keeps them', () => {
    const render = (name, dossier) => hbs.compile(fs.readFileSync(path.join(ROOT, 'actor/dossier', name), 'utf8'))({ actor: { name: 'Guard', img: '' }, dossier: { res: { wounds: { bar: { cells: [], criticalPips: [] }, max: 10 } }, fatigue: {}, statusTiles: [], quickSkills: [], weapons: [], combat: { movement: {} }, gear: { encumbrance: {} }, characteristics: [], ov: {}, traits: [], talents: [], abilities: [], aptitudes: [], bioFields: [], development: { available: 5 }, ...dossier } });
    const npcHeader = render('header.hbs', { isNpc: true, npcFields: { faction: 'Arbites', subfaction: '', type: 'troop', threatLevel: 2 } });
    assert.match(npcHeader, /name="system.faction" value="Arbites"/);
    assert.doesNotMatch(npcHeader, /banner__value/);
    const pcHeader = render('header.hbs', { isNpc: false });
    assert.match(pcHeader, /banner__value/);
    assert.doesNotMatch(pcHeader, /system.faction/);
    assert.doesNotMatch(render('overview.hbs', { isNpc: true }), /Aptitudes \(/);
    assert.match(render('overview.hbs', { isNpc: false }), /Aptitudes \(/);
    assert.doesNotMatch(render('talents.hbs', { isNpc: true }), /Aptitudes\s*\n?\s*<button|panel__title">Aptitudes/);
});

test('Vehicle sheet: dossier look, rear armour uses the rear value, weapons and traits are listed', () => {
    const html = hbs.compile(fs.readFileSync(path.join(ROOT, 'actor/actor-vehicle-sheet.hbs'), 'utf8'))({
        actor: { name: 'Chimera', img: '', system: { front: 30, side: 20, rear: 10, integrity: { value: 5, max: 10 }, speed: {} } },
        vehicle: { weapons: [{ id: 'w1', name: 'Heavy Bolter', class: 'heavy', type: 'basic' }], traits: [{ id: 't1', name: 'Tracked' }], integrityPct: 50 },
    });
    assert.match(html, /name="system.rear" value="10"/);
    assert.match(html, /Heavy Bolter/);
    assert.match(html, /Tracked/);
    assert.match(html, /dossier-header/);
});
