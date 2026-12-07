/**
 * The view of one discipline tree for the picture and the list (pure): every power with its place, its state and the reasons, from the
 * layout and paths of psychic-tree.mjs and the rows of the "Spend EP" catalogue (prices and checks are calculated there, once).
 *
 * state: 'owned' | 'available' | 'confirm' | 'locked' | 'missing'
 */
import { DISCIPLINE_LIST, layoutOf, nodeOf, TREE_STATUS } from './psychic-tree.mjs';
import { normalizeName } from './prerequisites.mjs';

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

/** the path of a connection (pure): a cubic curve between two nodes of the picture */
export function curve(a, b) {
    // the line starts below the name of the power, so it never runs through the lettering
    const y1 = a.cy + MAP.radius + 14 + 17 * (a.labelLines?.length ?? 1);
    const y2 = b.cy - MAP.radius;
    const mid = (y1 + y2) / 2;
    return `M ${a.cx} ${y1} C ${a.cx} ${mid}, ${b.cx} ${mid}, ${b.cx} ${y2}`;
}

/** @param rows the power rows of buildCatalog(...).tabs.power */
export function buildTreeView(rows, disciplineId, { selected = null, available = 0, images = null } = {}) {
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
            // the picture: the centre in SVG units, the picture of the power, the label
            cx: Math.round(MAP.marginX + n.x * (MAP.width - 2 * MAP.marginX)),
            cy: MAP.marginTop + n.row * ROW_HEIGHT,
            img: images?.get?.(normalizeName(n.name)) ?? null,
            labelLines: labelLines(n.name),
        };
    });
    for (const n of nodes) Object.assign(n, { ix: n.cx - 30, iy: n.cy - 30, tx: n.cx + 26, ty: n.cy - 22, ly: n.cy + MAP.radius + 20 });
    // list order: by row, then from left to right
    const list = [...nodes].sort((a, b) => a.row - b.row || a.left - b.left);
    const pos = new Map(nodes.map((n) => [n.name, n]));
    const edges = layout.edges
        .map((e) => ({ from: pos.get(e.from), to: pos.get(e.to), maybe: e.maybe }))
        .filter((e) => e.from && e.to)
        .map((e) => ({
            x1: e.from.left,
            y1: e.from.top + ROW_HEIGHT * 0.78,
            x2: e.to.left,
            y2: e.to.top + 6,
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
        nodes,
        list,
        edges,
        hasMaybe: edges.some((e) => e.maybe),
        owned: nodes.filter((n) => n.state === 'owned').length,
        total: nodes.length,
    };
}
