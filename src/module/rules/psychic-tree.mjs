/**
 * The paths between the psychic powers (pure). Every discipline is a tree: the top power can be reached at once, every other power
 * needs a way from the top that the psyker has already walked. Several ways in are alternatives: ONE complete way is enough.
 *
 * Draft: the lines were read from the diagrams of the rulebook by eye. A line that two readings disagree about is kept apart
 * (`maybe`): such a way is never counted as a sure way, it only lets the GM confirm. Costs and explicit prerequisites stay in the
 * compendium (one source); this module knows only the graph and the access to it. See docs/psychic-trees.md.
 */
import { normalizeName } from './prerequisites.mjs';

export const TREE_STATUS = 'draft';

/** sure: parents that every reading agrees on; maybe: lines that only one reading shows (horizontal lines in the Telepathy diagram) */
const DISCIPLINES = [
    {
        id: 'biomancy',
        name: 'Biomancy',
        nodes: {
            Invigourate: { sure: [] },
            Smite: { sure: ['Invigourate'] },
            'Shape Flesh': { sure: ['Smite'] },
            Enfeeble: { sure: ['Smite'] },
            'Iron Arm': { sure: ['Shape Flesh'] },
            Endurance: { sure: ['Shape Flesh'] },
            'Seal Wounds': { sure: ['Shape Flesh'] },
            'Life Leech': { sure: ['Enfeeble'] },
            'Warp Speed': { sure: ['Iron Arm', 'Endurance'] },
            Haemorrhage: { sure: ['Life Leech'] },
        },
    },
    {
        id: 'divination',
        name: 'Divination',
        nodes: {
            'Warp Perception': { sure: [] },
            Prescience: { sure: ['Warp Perception'] },
            Foreboding: { sure: ['Warp Perception'] },
            Misfortune: { sure: ['Foreboding'] },
            "Scrier's Gaze": { sure: ['Prescience'] },
            Forewarning: { sure: ['Foreboding'] },
            Precognition: { sure: ["Scrier's Gaze"] },
            'Winding Fate': { sure: ["Scrier's Gaze"] },
            'Perfect Timing': { sure: ['Forewarning'] },
        },
    },
    {
        id: 'pyromancy',
        name: 'Pyromancy',
        nodes: {
            'Manipulate Flame': { sure: [] },
            'Fire Shield': { sure: ['Manipulate Flame'] },
            'Fiery Form': { sure: ['Fire Shield'] },
            'Spontaneous Combustion': { sure: ['Manipulate Flame'] },
            'Flame Breath': { sure: ['Spontaneous Combustion'] },
            Cauterise: { sure: ['Fire Shield'] },
            'Molten Beam': { sure: ['Spontaneous Combustion'] },
            Sunburst: { sure: ['Flame Breath'] },
            Inferno: { sure: ['Molten Beam', 'Sunburst'] },
        },
    },
    {
        id: 'telekinesis',
        name: 'Telekinesis',
        nodes: {
            'Telekinetic Control': { sure: [] },
            Assail: { sure: ['Telekinetic Control'] },
            'Telekine Shield': { sure: ['Assail'] },
            Crush: { sure: ['Assail'] },
            'Objuration Mechanicum': { sure: ['Crush'] },
            'Telekine Dome': { sure: ['Telekine Shield'] },
            'Gate of Infinity': { sure: ['Telekine Dome'] },
            Shockwave: { sure: ['Crush'] },
            'Vortex of Doom': { sure: ['Telekine Dome', 'Shockwave'] },
        },
    },
    {
        id: 'telepathy',
        name: 'Telepathy',
        nodes: {
            'Telepathic Link': { sure: [] },
            Erasure: { sure: ['Telepathic Link'] },
            Hallucination: { sure: ['Telepathic Link'] },
            'Psychic Shriek': { sure: ['Hallucination'] },
            Dominate: { sure: ['Erasure'] },
            'Mental Fortitude': { sure: ['Dominate'], maybe: ['Terrify'] },
            Terrify: { sure: ['Hallucination'], maybe: ['Mental Fortitude'] },
            Invisibility: { sure: ['Terrify'] },
            'Puppet Master': { sure: ['Dominate', 'Terrify'], maybe: ['Mental Fortitude'] },
        },
    },
];

const key = normalizeName;

/** name -> { id, name, discipline, disciplineName, sure[], maybe[], root, depth } */
const NODES = new Map();
for (const d of DISCIPLINES) {
    for (const [name, def] of Object.entries(d.nodes)) {
        NODES.set(key(name), { id: key(name), name, discipline: d.id, disciplineName: d.name, sure: def.sure ?? [], maybe: def.maybe ?? [], root: (def.sure ?? []).length === 0 });
    }
}
// depth = the shortest sure way from the top
for (const node of NODES.values()) {
    const depthOf = (n, seen = new Set()) => {
        if (n.root) return 0;
        if (seen.has(n.id)) return Infinity;
        seen.add(n.id);
        return 1 + Math.min(...n.sure.map((p) => depthOf(NODES.get(key(p)), new Set(seen))));
    };
    node.depth = depthOf(node);
}

export const DISCIPLINE_LIST = DISCIPLINES.map((d) => ({ id: d.id, name: d.name, root: Object.entries(d.nodes).find(([, v]) => !v.sure.length)?.[0] }));
export const nodeOf = (name) => NODES.get(key(name)) ?? null;
export const isTreePower = (name) => NODES.has(key(name));
export const nodesOfDiscipline = (id) => [...NODES.values()].filter((n) => n.discipline === id);

/** Names of the parents (sure, plus the uncertain ones when `withMaybe`) */
const parentsOf = (node, withMaybe) => [...node.sure, ...(withMaybe ? node.maybe : [])].map((p) => NODES.get(key(p))).filter(Boolean);

/**
 * The ways from the top to this power (every way is the list of the powers in front of it, top first). The power itself is not part of
 * the way. `withMaybe`: also use the uncertain lines.
 */
export function waysTo(name, { withMaybe = false } = {}) {
    const node = nodeOf(name);
    if (!node || node.root) return node ? [[]] : [];
    const result = [];
    // walks upwards; `trail` = the powers between the current one and the target (top-most last found first)
    const go = (n, trail, seen) => {
        if (n.root) {
            result.push([n.name, ...trail]);
            return;
        }
        for (const p of parentsOf(n, withMaybe)) {
            if (!seen.has(p.id)) go(p, [n.name, ...trail], new Set([...seen, p.id]));
        }
    };
    for (const p of parentsOf(node, withMaybe)) go(p, [], new Set([node.id, p.id]));
    return result;
}

/**
 * Access to the tree for one power. `owned`: names of the powers the character has learned.
 *   status 'open'    the top power, or a complete sure way is learned
 *   status 'maybe'   only a way over an uncertain line is learned: the GM confirms
 *   status 'blocked' no complete way; `missing` lists, for the nearest way, what is still to learn
 *   status 'none'    not a power of the five trees (no tree check)
 */
export function accessOf(name, owned) {
    const node = nodeOf(name);
    if (!node) return { status: 'none', missing: [], text: '' };
    if (node.root) return { status: 'open', via: [], missing: [], text: `${node.name} is the first power of ${node.disciplineName}.` };
    const have = new Set([...owned].map(key));
    const ownedWay = (ways) => ways.find((w) => w.every((n) => have.has(key(n))));
    const sure = ownedWay(waysTo(name));
    if (sure) return { status: 'open', via: sure, missing: [], text: `The way is open through ${sure[sure.length - 1]}.` };
    const maybe = ownedWay(waysTo(name, { withMaybe: true }));
    if (maybe) return { status: 'maybe', via: maybe, missing: [], text: `Open through ${maybe[maybe.length - 1]}, but that line of the diagram is uncertain: the GM confirms it.` };
    // the nearest way: the fewest powers still to learn
    const ways = waysTo(name);
    const gaps = ways.map((w) => w.filter((n) => !have.has(key(n))));
    const best = gaps.reduce((a, b) => (b.length < a.length ? b : a), gaps[0] ?? []);
    return { status: 'blocked', via: [], missing: best, text: best.length ? `The way is closed: learn ${best.join(', then ')} first.` : 'No way leads here.' };
}

/** Does a requirement clause only name powers of the trees? (the trees decide those, see accessOf) */
export function isPowerOnlyClause(clause) {
    return clause.alternatives.length > 0 && clause.alternatives.every((a) => isTreePower(String(a.text ?? a).replace(/\s+/g, ' ').trim()));
}

/** The short forms of the compendium ("T 30", "WP 40") written out, so that the prerequisite check reads them */
const SHORT = { ws: 'Weapon Skill', bs: 'Ballistic Skill', s: 'Strength', str: 'Strength', t: 'Toughness', ag: 'Agility', int: 'Intelligence', per: 'Perception', wp: 'Willpower', fel: 'Fellowship', inf: 'Influence' };
const expandShort = (part) => part.replace(/^([A-Za-z]{1,3})\s+(\d{2,3})$/, (all, abbr, n) => (SHORT[abbr.toLowerCase()] ? `${SHORT[abbr.toLowerCase()]} ${n}` : all));

/**
 * The explicit prerequisites of a power without the parts that name tree powers (the way through the tree covers those), short forms
 * written out.
 */
export function stripTreeNames(text) {
    return String(text ?? '')
        .split(',')
        .map((part) => part.trim())
        .filter((part) => part && !part.split(/\s+or\s+/i).every((alt) => isTreePower(alt.trim())))
        .map(expandShort)
        .join(', ');
}

/**
 * Layout of one discipline for the picture: rows by depth, order inside a row by the mean position of the parents. x in 0..1.
 * Returns { nodes: [{ name, row, x }], edges: [{ from, to, maybe }], rows }.
 */
export function layoutOf(disciplineId) {
    const nodes = nodesOfDiscipline(disciplineId);
    const rows = Math.max(...nodes.map((n) => n.depth)) + 1;
    const pos = new Map();
    const byRow = Array.from({ length: rows }, (_, r) => nodes.filter((n) => n.depth === r));
    byRow.forEach((row, r) => {
        const keyed = row.map((n, i) => {
            const ps = n.sure.map((p) => pos.get(key(p))?.x).filter((x) => x !== undefined);
            return { n, order: ps.length ? ps.reduce((a, b) => a + b, 0) / ps.length : 0.5, i };
        });
        keyed.sort((a, b) => a.order - b.order || a.i - b.i);
        keyed.forEach((k, idx) => pos.set(k.n.id, { row: r, x: (idx + 0.5) / keyed.length }));
    });
    const edges = [];
    for (const n of nodes) {
        for (const p of n.sure) edges.push({ from: p, to: n.name, maybe: false });
        for (const p of n.maybe) edges.push({ from: p, to: n.name, maybe: true });
    }
    return { nodes: nodes.map((n) => ({ name: n.name, ...pos.get(n.id) })), edges, rows };
}
