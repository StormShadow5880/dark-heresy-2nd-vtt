import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import yaml from 'js-yaml';
import { installFoundryStubs, makeActor } from './helpers.mjs';

installFoundryStubs();
const T = await import('../src/module/rules/psychic-tree.mjs');
const { powerQuote, powerPrerequisiteCheck } = await import('../src/module/rules/advancement.mjs');
const docs = yaml.loadAll(fs.readFileSync(new URL('../src/packs/psychic-powers/psychic-powers.yml', import.meta.url), 'utf8')).filter(Boolean);
const compendium = new Map(docs.map((d) => [d.name, d.system]));

const hero = ({ psy = 1, owned = [], chars = {}, psyniscience = 0 } = {}) => {
    const a = makeActor({ total: 5000 });
    a.system.psy.rating = psy;
    for (const [k, v] of Object.entries(chars)) a.system.characteristics[k].total = v;
    a.system.skills.psyniscience = { label: 'Psyniscience', characteristics: ['Per'], characteristic: 'Per', advance: psyniscience, isSpecialist: false, cost: 0, current: 30 };
    a.items = owned.map((name) => ({ type: 'psychicPower', name }));
    return a;
};
const power = (name) => ({ name, cost: compendium.get(name).cost, discipline: compendium.get(name).discipline, prerequisite: compendium.get(name).prerequisite });

test('the five trees: 46 powers, every one in the compendium, parents exist, no loops', () => {
    assert.equal(T.DISCIPLINE_LIST.length, 5);
    let count = 0;
    for (const d of T.DISCIPLINE_LIST) {
        const nodes = T.nodesOfDiscipline(d.id);
        count += nodes.length;
        assert.equal(nodes.filter((n) => n.root).length, 1, `${d.name} has exactly one top power`);
        for (const n of nodes) {
            assert.ok(compendium.has(n.name), `${n.name} is in the compendium`);
            assert.equal(compendium.get(n.name).discipline, d.name, n.name);
            for (const p of [...n.sure, ...n.maybe]) assert.ok(T.isTreePower(p), `${n.name}: parent ${p}`);
            assert.ok(Number.isFinite(n.depth), `${n.name} is reachable from the top`);
        }
    }
    assert.equal(count, 46);
});

test('the top power: open without a way', () => {
    assert.equal(T.accessOf('Invigourate', new Set()).status, 'open');
    assert.equal(T.accessOf('Smite', new Set()).status, 'blocked');
    assert.deepEqual(T.accessOf('Smite', new Set()).missing, ['Invigourate']);
});

test('a way must be learned completely: a parent alone is not a way', () => {
    // Iron Arm learned without Invigourate / Smite / Shape Flesh (e.g. entered by hand): no valid way to Warp Speed
    assert.equal(T.accessOf('Warp Speed', new Set(['Iron Arm'])).status, 'blocked');
    assert.equal(T.accessOf('Warp Speed', new Set(['Invigourate', 'Smite', 'Shape Flesh', 'Iron Arm'])).status, 'open');
    // the other way works as well, one complete way is enough
    assert.equal(T.accessOf('Warp Speed', new Set(['Invigourate', 'Smite', 'Shape Flesh', 'Endurance'])).status, 'open');
    assert.deepEqual(T.accessOf('Warp Speed', new Set(['Invigourate', 'Smite'])).missing.length, 2);
});

test('uncertain lines never open a way by themselves: the GM confirms', () => {
    const owned = new Set(['Telepathic Link', 'Hallucination', 'Terrify']);
    assert.equal(T.accessOf('Mental Fortitude', owned).status, 'maybe');
    assert.equal(T.accessOf('Mental Fortitude', new Set(['Telepathic Link', 'Erasure', 'Dominate'])).status, 'open');
    assert.equal(T.accessOf('Puppet Master', new Set(['Telepathic Link', 'Hallucination', 'Terrify'])).status, 'open');
    assert.equal(T.accessOf('Puppet Master', new Set(['Telepathic Link', 'Erasure', 'Dominate', 'Mental Fortitude'])).status, 'open');
    assert.equal(T.accessOf('Terrify', new Set(['Telepathic Link', 'Erasure', 'Dominate', 'Mental Fortitude'])).status, 'maybe');
    assert.equal(T.accessOf('Terrify', new Set()).status, 'blocked');
});

test('purchase check: Psy Rating 0 blocks, Psy Rating 1 opens only the way, not the values', () => {
    const none = powerPrerequisiteCheck(hero({ psy: 0 }), power('Invigourate'));
    assert.equal(none.status, 'unmet');
    const one = powerPrerequisiteCheck(hero({ psy: 1, chars: { toughness: 29 } }), power('Invigourate'));
    assert.equal(one.status, 'unmet');
    assert.match(one.unmet.join(), /Toughness 30/);
    assert.equal(powerPrerequisiteCheck(hero({ psy: 1, chars: { toughness: 30 } }), power('Invigourate')).status, 'met');
});

test('Smite: 200 EP, Willpower 40 and the way over Invigourate, shown one by one', () => {
    assert.equal(compendium.get('Smite').cost, 200);
    const noWay = powerPrerequisiteCheck(hero({ chars: { willpower: 40 } }), power('Smite'));
    assert.equal(noWay.status, 'unmet');
    assert.ok(noWay.unmet.some((t) => /way/i.test(t)));
    assert.equal(noWay.unmet.length, 1);
    const both = powerPrerequisiteCheck(hero({ chars: { willpower: 39 } }), power('Smite'));
    assert.equal(both.unmet.length, 2);
    assert.equal(powerPrerequisiteCheck(hero({ chars: { willpower: 40 }, owned: ['Invigourate'] }), power('Smite')).status, 'met');
});

test('Warp Speed: 500 EP, Psy Rating 5 and a complete way', () => {
    assert.equal(compendium.get('Warp Speed').cost, 500);
    const way = ['Invigourate', 'Smite', 'Shape Flesh', 'Endurance'];
    assert.equal(powerPrerequisiteCheck(hero({ psy: 4, owned: way }), power('Warp Speed')).status, 'unmet');
    assert.equal(powerPrerequisiteCheck(hero({ psy: 5, owned: way }), power('Warp Speed')).status, 'met');
    assert.equal(powerPrerequisiteCheck(hero({ psy: 5, owned: ['Endurance'] }), power('Warp Speed')).status, 'unmet');
});

test('skill ranks, talents and characteristics are checked apart', () => {
    const chars = { perception: 50 };
    const base = ['Warp Perception', 'Prescience'];
    // Scrier's Gaze: Psyniscience rank 2
    assert.equal(powerPrerequisiteCheck(hero({ owned: base, psyniscience: 1 }), power("Scrier's Gaze")).status, 'unmet');
    assert.equal(powerPrerequisiteCheck(hero({ owned: base, psyniscience: 2 }), power("Scrier's Gaze")).status, 'met');
    void chars;
    // Mental Fortitude names a talent: not decided by the way
    const mf = powerPrerequisiteCheck(hero({ owned: ['Telepathic Link', 'Erasure', 'Dominate'] }), power('Mental Fortitude'));
    assert.ok(mf.clauses.some((c) => /Adamantium Faith/i.test(c.text)));
});

test('a purchase quote carries the check; learned powers stay learned', () => {
    const q = powerQuote(hero({ psy: 1 }), power('Smite'));
    assert.equal(q.cost, 200);
    assert.equal(q.prerequisiteCheck.status, 'unmet');
    const owned = powerQuote(hero({ owned: ['Smite'] }), power('Smite'));
    assert.equal(owned.maxed, true);
});

test('the layout puts every power in a row, the top power first, and keeps uncertain lines apart', () => {
    for (const d of T.DISCIPLINE_LIST) {
        const lay = T.layoutOf(d.id);
        assert.equal(lay.nodes.length, T.nodesOfDiscipline(d.id).length);
        assert.equal(lay.nodes.find((n) => n.name === d.root).row, 0);
        for (const n of lay.nodes) assert.ok(n.x > 0 && n.x < 1, n.name);
    }
    assert.equal(T.layoutOf('telepathy').edges.filter((e) => e.maybe).length, 3);
    assert.equal(T.layoutOf('biomancy').edges.filter((e) => e.maybe).length, 0);
});

test('the tree view: states with text and icon, reasons one by one, uncertain lines marked', async () => {
    const { buildTreeView } = await import('../src/module/rules/psychic-tree-view.mjs');
    const { buildCatalog } = await import('../src/module/rules/catalog.mjs');
    globalThis.game.packs = { get: () => ({ index: [] }) };
    const powers = [...compendium].map(([name, s], i) => ({ id: `p${i}`, name, discipline: s.discipline, cost: s.cost, prerequisite: s.prerequisite }));
    const actor = hero({ psy: 1, chars: { toughness: 30, willpower: 40 }, owned: ['Invigourate'] });
    const rows = buildCatalog(actor, { talents: [], powers }, { isGM: false }).tabs.power;
    const view = buildTreeView(rows, 'biomancy', { selected: 'Smite', available: 5000 });
    const by = Object.fromEntries(view.nodes.map((n) => [n.name, n]));
    assert.equal(by.Invigourate.state, 'owned');
    assert.equal(by.Smite.state, 'available');
    assert.equal(by.Smite.selected, true);
    assert.equal(by['Warp Speed'].state, 'locked');
    assert.ok(by['Warp Speed'].reasons.some((r) => r.status === 'unmet' && r.mark === '✗'));
    for (const n of view.nodes) assert.ok(n.stateText && n.stateIcon, n.name);
    assert.equal(view.owned, 1);
    assert.equal(view.total, 10);
    assert.equal(view.edges.length, 10 - 1 + 1); // 9 parents of the 9 lower powers + the second way into Warp Speed
    const tele = buildTreeView(rows, 'telepathy');
    assert.equal(tele.hasMaybe, true);
    assert.equal(tele.edges.filter((e) => e.maybe).length, 3);
});

test('the window template: tabs, graph and list with text states, the draft note and the details', async () => {
    const Handlebars = (await import('handlebars')).default;
    const { buildTreeView } = await import('../src/module/rules/psychic-tree-view.mjs');
    const { buildCatalog } = await import('../src/module/rules/catalog.mjs');
    const powers = [...compendium].map(([name, s], i) => ({ id: `p${i}`, name, discipline: s.discipline, cost: s.cost, prerequisite: s.prerequisite }));
    const rows = buildCatalog(hero({ psy: 1, chars: { fellowship: 40 }, owned: ['Telepathic Link'] }), { talents: [], powers }, { isGM: false }).tabs.power;
    const tree = buildTreeView(rows, 'telepathy', { selected: 'Erasure', available: 900 });
    const tpl = Handlebars.compile(fs.readFileSync(new URL('../src/templates/prompt/psychic-tree.hbs', import.meta.url), 'utf8'));
    const html = tpl({ tabs: T.DISCIPLINE_LIST.map((d) => ({ id: d.id, name: d.name, active: d.id === 'telepathy', owned: 0, total: 9 })), tree, detail: tree.nodes.find((n) => n.selected) });
    assert.match(html, /Draft\./);
    assert.match(html, /Uncertain paths/);
    assert.match(html, /dh-psytree__list/);
    assert.match(html, /Learned/);
    assert.match(html, /Erasure/);
    assert.match(html, /<path d="M /);
    assert.match(html, /data-power="Erasure"/);
    assert.match(html, /data-zoom="reset"/);
    // the details are no longer under the picture: they come in a dialog
    assert.doesNotMatch(html, /data-learn=/);
    const detail = Handlebars.compile(fs.readFileSync(new URL('../src/templates/prompt/psychic-tree-detail.hbs', import.meta.url), 'utf8'));
    assert.match(detail({ detail: tree.nodes.find((n) => n.selected) }), /dh-psytree__reasons/);
    assert.equal((html.match(/data-discipline=/g) ?? []).length, 5);
});

test('constellation: the sky is the same every time, the preview is the cheapest way over sure lines, sustained powers are marked', async () => {
    const V = await import('../src/module/rules/psychic-tree-view.mjs');
    const { buildCatalog } = await import('../src/module/rules/catalog.mjs');
    const a = V.starfield('biomancy', 1000, 500);
    assert.deepEqual(a, V.starfield('biomancy', 1000, 500));
    assert.notDeepEqual(a, V.starfield('pyromancy', 1000, 500));
    assert.ok(a.length > 50 && a.every((s) => s.r > 0 && s.o > 0 && s.o <= 1));
    assert.ok(V.ACCENTS.biomancy && Object.keys(V.ACCENTS).length === 5);

    const powers = [...compendium].map(([name, s], i) => ({ id: `p${i}`, name, discipline: s.discipline, cost: s.cost, prerequisite: s.prerequisite }));
    const rows = buildCatalog(hero({ psy: 1, chars: { toughness: 40, willpower: 40 }, owned: ['Invigourate'] }), { talents: [], powers }, { isGM: false }).tabs.power;
    const { normalizeName } = await import('../src/module/rules/prerequisites.mjs');
    const view = V.buildTreeView(rows, 'biomancy', { active: new Set([normalizeName('Invigourate')]) });
    const by = Object.fromEntries(view.nodes.map((n) => [n.name, n]));
    // Smite is one step away: the way is Smite itself and the cost is its price
    assert.equal(by.Smite.previewNodes, by.Smite.id);
    assert.match(by.Smite.previewText, /1 power to learn/);
    assert.match(by.Smite.previewText, new RegExp(`${compendium.get('Smite').cost} EP`));
    // Warp Speed: Smite, Shape Flesh, then the cheaper of Iron Arm / Endurance, then itself
    const warp = by['Warp Speed'].previewNodes.split('|');
    assert.equal(warp.length, 4);
    assert.equal(warp[0], by.Smite.id);
    assert.ok(warp.includes(by['Shape Flesh'].id));
    assert.ok(warp.includes(by['Iron Arm'].id) !== warp.includes(by.Endurance.id), 'exactly one of the two ways in');
    assert.ok(by['Warp Speed'].previewEdges.split('|').every((e) => view.edges.some((x) => x.id === e)));
    // learned powers have no preview; the sustained one is marked and has the word under it
    assert.equal(by.Invigourate.previewNodes, '');
    assert.equal(by.Invigourate.active, true);
    assert.equal(by.Smite.active, false);
    assert.equal(view.activeCount, 1);
    assert.equal(view.accent, V.ACCENTS.biomancy);

    const Handlebars = (await import('handlebars')).default;
    const tpl = Handlebars.compile(fs.readFileSync(new URL('../src/templates/prompt/psychic-tree.hbs', import.meta.url), 'utf8'));
    const html = tpl({ tabs: T.DISCIPLINE_LIST.map((d) => ({ id: d.id, name: d.name, active: d.id === 'biomancy', owned: 0, total: 9, accent: V.ACCENTS[d.id] })), tree: view });
    assert.match(html, /dh-psytree__stars/);
    assert.match(html, /sustained/);
    assert.match(html, /data-preview-text="Smite: 1 power to learn/);
    assert.match(html, /--accent: #d0584f/);
});
