/**
 * The view of one discipline tree for the picture and the list (pure): every power with its place, its state and the reasons, from the
 * layout and paths of psychic-tree.mjs and the rows of the "Spend EP" catalogue (prices and checks are calculated there, once).
 *
 * state: 'owned' | 'available' | 'confirm' | 'locked' | 'missing'
 */
import { DISCIPLINE_LIST, layoutOf, nodeOf, TREE_STATUS } from './psychic-tree.mjs';
import { normalizeName } from './prerequisites.mjs';

export const ROW_HEIGHT = 120;

const STATE = {
    owned: { icon: 'fa-solid fa-check', text: 'Learned' },
    available: { icon: 'fa-solid fa-circle-dot', text: 'Available' },
    confirm: { icon: 'fa-solid fa-circle-question', text: 'GM confirms' },
    locked: { icon: 'fa-solid fa-lock', text: 'Locked' },
    missing: { icon: 'fa-solid fa-triangle-exclamation', text: 'Not in the compendium' },
};
const MARK = { met: '✓', unmet: '✗', manual: '?' };

/** @param rows the power rows of buildCatalog(...).tabs.power */
export function buildTreeView(rows, disciplineId, { selected = null, available = 0 } = {}) {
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
            stateText: STATE[state].text,
            stateIcon: STATE[state].icon,
            reasons,
            note,
            canBuy: !!row?.canBuy,
            entryId: row?.entryId ?? null,
            selected: selected ? normalizeName(selected) === normalizeName(n.name) : false,
            root: !!nodeOf(n.name)?.root,
        };
    });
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
        }));
    return {
        disciplineId,
        disciplineName: discipline?.name ?? disciplineId,
        status: TREE_STATUS,
        available,
        height: layout.rows * ROW_HEIGHT,
        nodes,
        list,
        edges,
        hasMaybe: edges.some((e) => e.maybe),
        owned: nodes.filter((n) => n.state === 'owned').length,
        total: nodes.length,
    };
}
