/**
 * The compact attack window (pure): which tile belongs to which attack action, which tiles are shown directly, and the dial.
 * It only presents what the roll data already holds; nothing is calculated here that the roll does not use.
 */
export const MELEE_ICONS = { 'Standard Attack': 'standard', 'Swift Attack': 'swift', 'Lightning Attack': 'lightning', 'All Out Attack': 'assault' };
export const RANGED_ICONS = { 'Standard Attack': 'single', 'Semi-Auto Burst': 'burst', 'Full Auto Burst': 'auto', 'Suppressing Fire - Semi': 'suppress', 'Suppressing Fire - Full': 'suppress' };
export const MAX_TILES = 4;

/** Up to four tiles; the chosen action is always among them, the rest is "more" (the original list in the panel) */
export function attackTiles(options = [], selected = '', ranged = false) {
    const icons = ranged ? RANGED_ICONS : MELEE_ICONS;
    const all = options.map((o) => ({ name: o.name, label: o.name, disabled: !!o.disabled, reason: o.reason ?? '', icon: icons[o.name] ?? (ranged ? 'single' : 'standard'), selected: o.name === selected }));
    const known = all.filter((t) => icons[t.name]);
    const pool = known.length ? known : all;
    let shown = pool.slice(0, MAX_TILES);
    const chosen = all.find((t) => t.selected);
    if (chosen && !shown.includes(chosen)) shown = [...shown.slice(0, MAX_TILES - 1), chosen];
    return { tiles: shown, more: all.length - shown.length };
}

/** The dial: only the drawing is limited to 0..100, the number is the real target number */
export const dialFill = (target) => Math.max(0, Math.min(100, Number(target) || 0));

export const QUICK_TALENTS = 5;

/** The state of one talent option in the lists: Active, Automatic, Locked (with the reason) or Available */
export function talentStatus(o = {}) {
    if (o.auto) return 'Automatic';
    if (o.disabled) return 'Locked';
    return o.checked ? 'Active' : 'Available';
}

/**
 * The talents of the window. Order is stable (the quick bar never jumps while the player ticks): the options as the rules list them.
 * The panel list shows the active ones first. 0 talents: no bar; up to 6 all of them; from 7 five and "+N".
 */
export function talentViews(options = [], max = QUICK_TALENTS) {
    const rows = options.map((o) => ({ tick: o.tick, name: o.name || o.label, label: o.label, tip: o.tip || '', source: o.source ?? '', status: talentStatus(o), reason: typeof o.disabled === 'string' ? o.disabled : '', checked: !!o.checked, locked: !!o.auto || !!o.disabled }));
    const quick = rows.length > 6 ? rows.slice(0, max) : rows;
    const rank = { Active: 0, Automatic: 1, Available: 2, Locked: 3 };
    const panel = [...rows].sort((a, b) => rank[a.status] - rank[b.status]);
    return { quick, panel, more: rows.length - quick.length, count: rows.length };
}

/** The aim segments of the original select: [{ value, label, selected }] */
export const aimSegments = (aims = {}, current = 0) => Object.entries(aims).map(([value, label]) => ({ value: Number(value), label: String(label).replace(/\s*\(.*\)/, ''), selected: Number(value) === Number(current) }));
