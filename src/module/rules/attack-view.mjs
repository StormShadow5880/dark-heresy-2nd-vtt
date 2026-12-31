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
