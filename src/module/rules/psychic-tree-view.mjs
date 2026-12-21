/**
 * The view of one discipline tree for the picture and the list (pure): every power with its place, its state and the reasons, from the
 * layout and paths of psychic-tree.mjs and the rows of the "Spend EP" catalogue (prices and checks are calculated there, once).
 *
 * state: 'owned' | 'available' | 'confirm' | 'locked' | 'missing'
 */
import { DISCIPLINE_LIST, layoutOf, nodeOf, TREE_STATUS } from './psychic-tree.mjs';
import { normalizeName } from './prerequisites.mjs';
import { placeFigure, chartGrid, dustBand, skyStars, shootingStars } from './psychic-sky.mjs';

export const ROW_HEIGHT = 120;
/** the picture (SVG units): the width of the drawing, the radius of a node, the room around */
export const MAP = { width: 1000, radius: 34, marginX: 90, marginTop: 56, marginBottom: 80 };

/** the name of a power broken into at most three short lines for the label under the node (pure) */
export function labelLines(name, max = 16) {
    const words = String(name ?? '').split(/\s+/).filter(Boolean);
    const lines = [];
    for (const w of words) {
        const last = lines[lines.length - 1];
        if (last !== undefined && (last + ' ' + w).length <= max) lines[lines.length - 1] = last + ' ' + w;
        else lines.push(w);
    }
    return lines.slice(0, 3);
}

const STATE = {
    owned: { icon: 'fa-solid fa-check', text: 'Learned' },
    available: { icon: 'fa-solid fa-circle-dot', text: 'Available' },
    confirm: { icon: 'fa-solid fa-circle-question', text: 'GM confirms' },
    locked: { icon: 'fa-solid fa-lock', text: 'Locked' },
    missing: { icon: 'fa-solid fa-triangle-exclamation', text: 'Not in the compendium' },
};
const MARK = { met: '✓', unmet: '✗', manual: '?' };

/** Accent colour of every discipline (the constellation glows in it) */
export const ACCENTS = { biomancy: '#d0584f', divination: '#5fb3e0', pyromancy: '#f0913c', telekinesis: '#5fd0b4', telepathy: '#a98bd8' };

/** Small seeded generator: the same discipline always gets the same sky (pure) */
function seeded(text) {
    let h = 1779033703;
    for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353);
    let a = h >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** The background stars of a discipline: { x, y, r, o, twinkle } in SVG units, wider than the picture so panning shows more sky */
export function starfield(disciplineId, width, height, count = 110) {
    const rnd = seeded(`sky:${disciplineId}`);
    return Array.from({ length: count }, () => {
        const big = rnd() > 0.9;
        return {
            x: Math.round(-300 + rnd() * (width + 600)),
            y: Math.round(-200 + rnd() * (height + 400)),
            r: Math.round((big ? 1.6 + rnd() * 1.2 : 0.5 + rnd() * 0.9) * 10) / 10,
            o: Math.round((0.25 + rnd() * 0.6) * 100) / 100,
            twinkle: rnd() > 0.72,
            delay: Math.round(rnd() * 60) / 10,
        };
    });
}

/**
 * The cheapest way to every power that is not learned yet (pure): over the sure lines only, powers already learned cost nothing.
 * @param nodes [{ id, name, state, cost, sure: [id] }] (ids as in the view)
 * @returns Map id -> { steps: [names in learning order], cost, nodes: [ids], edges: ['from>to'] }
 */
export function previewPaths(nodes) {
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const memo = new Map();
    const plan = (id) => {
        if (memo.has(id)) return memo.get(id);
        const n = byId.get(id);
        memo.set(id, { cost: Infinity, ids: [], edges: [] }); // loop guard
        if (!n) return memo.get(id);
        const own = n.state === 'owned' ? 0 : Number(n.cost) || 0;
        let best = null;
        if (!n.sure.length) best = { cost: own, ids: n.state === 'owned' ? [] : [id], edges: [] };
        for (const p of n.sure) {
            const sub = plan(p);
            if (!Number.isFinite(sub.cost)) continue;
            const cand = { cost: sub.cost + own, ids: n.state === 'owned' ? sub.ids : [...sub.ids, id], edges: [...sub.edges, `${p}>${id}`] };
            if (!best || cand.cost < best.cost) best = cand;
        }
        const out = best ?? { cost: Infinity, ids: [], edges: [] };
        memo.set(id, out);
        return out;
    };
    const result = new Map();
    for (const n of nodes) {
        if (n.state === 'owned') continue;
        const w = plan(n.id);
        if (!Number.isFinite(w.cost)) continue;
        result.set(n.id, { steps: w.ids.map((i) => byId.get(i).name), cost: w.cost, nodes: [...new Set(w.ids)], edges: w.edges });
    }
    return result;
}

/** The star chart behind the tree: zodiac figure, astrolabe grid, dust band, bright stars, shooting stars */
export function skyOf(disciplineId, width, height) {
    return {
        figure: placeFigure(disciplineId, width, height),
        grid: chartGrid(width, height),
        dust: dustBand(disciplineId, width, height),
        stars: skyStars(disciplineId, width, height),
        shooting: shootingStars(disciplineId, width, height),
    };
}

/** the line of a connection (pure): straight from star to star like in a constellation, it starts and ends just outside the stars */
export function curve(a, b) {
    const gap = 30;
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const len = Math.hypot(dx, dy) || 1;
    const x1 = Math.round(a.cx + (dx / len) * gap);
    const y1 = Math.round(a.cy + (dy / len) * gap);
    const x2 = Math.round(b.cx - (dx / len) * gap);
    const y2 = Math.round(b.cy - (dy / len) * gap);
    return `M ${x1} ${y1} L ${x2} ${y2}`;
}

/** @param rows the power rows of buildCatalog(...).tabs.power */
export function buildTreeView(rows, disciplineId, { selected = null, available = 0, images = null, active = null } = {}) {
    const byName = new Map(rows.map((r) => [normalizeName(r.name), r]));
    const layout = layoutOf(disciplineId);
    const discipline = DISCIPLINE_LIST.find((d) => d.id === disciplineId);
    const nodes = layout.nodes.map((n) => {
        const row = byName.get(normalizeName(n.name));
        let state = 'missing';
        if (row) state = row.learned ? 'owned' : row.status === 'unmet' ? 'locked' : row.status === 'manual' ? 'confirm' : 'available';
        const reasons = (row?.check?.clauses ?? []).map((c) => ({
            status: c.status,
            mark: MARK[c.status],
            text: c.text,
            detail: c.status === 'met' ? '' : (c.alternatives ?? []).map((a) => a.detail).filter(Boolean).join(' / '),
        }));
        const note = row && !row.learned && state !== 'locked' && !row.canBuy ? row.reason : '';
        return {
            id: normalizeName(n.name),
            name: n.name,
            row: n.row,
            left: Math.round(n.x * 1000) / 10,
            top: n.row * ROW_HEIGHT,
            cost: row?.cost ?? null,
            state,
            isOwned: state === 'owned',
            stateText: STATE[state].text,
            stateIcon: STATE[state].icon,
            reasons,
            note,
            canBuy: !!row?.canBuy,
            entryId: row?.entryId ?? null,
            selected: selected ? normalizeName(selected) === normalizeName(n.name) : false,
            root: !!nodeOf(n.name)?.root,
            sure: (nodeOf(n.name)?.sure ?? []).map(normalizeName),
            // a sustained power: shown as an aura and with the word, never colour alone
            active: !!(active && state === 'owned' && active.has?.(normalizeName(n.name))),
            // the picture: the centre in SVG units, the picture of the power, the label
            cx: Math.round(MAP.marginX + n.x * (MAP.width - 2 * MAP.marginX)),
            cy: MAP.marginTop + n.row * ROW_HEIGHT,
            img: images?.get?.(normalizeName(n.name)) ?? null,
            labelLines: labelLines(n.name),
        };
    });
    for (const n of nodes) Object.assign(n, { ix: n.cx - 30, iy: n.cy - 30, tx: n.cx + 20, ty: n.cy - 20, lx: n.cx + 34, ly: n.cy + 5 - (n.labelLines.length - 1) * 8.5, sustainDy: `${n.labelLines.length * 1.15}em` });
    // list order: by row, then from left to right
    const list = [...nodes].sort((a, b) => a.row - b.row || a.left - b.left);
    const pos = new Map(nodes.map((n) => [n.name, n]));
    const previews = previewPaths(nodes);
    for (const n of nodes) {
        const w = previews.get(n.id);
        n.previewNodes = w ? w.nodes.join('|') : '';
        n.previewEdges = w ? w.edges.join('|') : '';
        n.previewText = w ? `${n.name}: ${w.steps.length} power${w.steps.length === 1 ? '' : 's'} to learn (${w.steps.join(' → ')}) · ${w.cost} EP` : '';
    }
    const edges = layout.edges
        .map((e) => ({ from: pos.get(e.from), to: pos.get(e.to), maybe: e.maybe }))
        .filter((e) => e.from && e.to)
        .map((e) => ({
            x1: e.from.left,
            y1: e.from.top + ROW_HEIGHT * 0.78,
            x2: e.to.left,
            y2: e.to.top + 6,
            id: `${e.from.id}>${e.to.id}`,
            maybe: e.maybe,
            owned: e.from.state === 'owned' && e.to.state === 'owned',
            // a soft curve from the foot of one node to the head of the next
            path: curve(e.from, e.to),
            reached: e.from.state === 'owned',
        }));
    return {
        disciplineId,
        disciplineName: discipline?.name ?? disciplineId,
        status: TREE_STATUS,
        available,
        height: layout.rows * ROW_HEIGHT,
        map: { width: MAP.width, height: MAP.marginTop + (layout.rows - 1) * ROW_HEIGHT + MAP.marginBottom },
        accent: ACCENTS[disciplineId] ?? '#7b6aa8',
        stars: starfield(disciplineId, MAP.width, MAP.marginTop + (layout.rows - 1) * ROW_HEIGHT + MAP.marginBottom),
        sky: skyOf(disciplineId, MAP.width, MAP.marginTop + (layout.rows - 1) * ROW_HEIGHT + MAP.marginBottom),
        activeCount: nodes.filter((n) => n.active).length,
        nodes,
        list,
        edges,
        hasMaybe: edges.some((e) => e.maybe),
        owned: nodes.filter((n) => n.state === 'owned').length,
        total: nodes.length,
    };
}
