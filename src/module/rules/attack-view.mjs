/**
 * The compact attack window (pure): which tile belongs to which attack action, which tiles are shown directly, and the dial.
 * It only presents what the roll data already holds; nothing is calculated here that the roll does not use.
 */
export const MELEE_ICONS = { 'Standard Attack': 'standard', 'Swift Attack': 'swift', 'Lightning Attack': 'lightning', 'All Out Attack': 'assault' };
export const RANGED_ICONS = { 'Standard Attack': 'single', 'Semi-Auto Burst': 'burst', 'Full Auto Burst': 'auto', 'Suppressing Fire - Semi': 'suppress', 'Suppressing Fire - Full': 'suppress' };
export const MAX_TILES = 4;

/** Up to four tiles; the chosen action is always among them, the rest is "more" (the original list in the panel) */
const SHORT_ATTACK = {
    'Standard Attack': 'Standard', 'Semi-Auto Burst': 'Semi-auto', 'Full Auto Burst': 'Full auto',
    'Suppressing Fire - Semi': 'Suppress · S', 'Suppressing Fire - Full': 'Suppress · F',
    'Swift Attack': 'Swift', 'Lightning Attack': 'Lightning', 'All Out Attack': 'All out',
};
export function attackTiles(options = [], selected = '', ranged = false) {
    const icons = ranged ? RANGED_ICONS : MELEE_ICONS;
    const all = options.map((o) => ({ name: o.name, label: SHORT_ATTACK[o.name] ?? o.name, disabled: !!o.disabled, reason: o.reason ?? '', icon: icons[o.name] ?? (ranged ? 'single' : 'standard'), selected: o.name === selected }));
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
    const rows = options.map((o) => ({ tick: o.tick, name: o.name || o.label, label: o.label, tip: o.tip || '', source: o.source ?? '', status: talentStatus(o), statusKey: talentStatus(o).toLowerCase(), search: `${o.name || o.label || ''} ${talentStatus(o)}`.toLowerCase(), reason: typeof o.disabled === 'string' ? o.disabled : '', checked: !!o.checked, locked: !!o.auto || !!o.disabled }));
    const quick = rows.length > 6 ? rows.slice(0, max) : rows;
    const rank = { Active: 0, Automatic: 1, Available: 2, Locked: 3 };
    const panel = [...rows].sort((a, b) => rank[a.status] - rank[b.status]);
    return { quick, panel, more: rows.length - quick.length, count: rows.length };
}

/** The aim segments of the original select: [{ value, label, selected }] */
export const aimSegments = (aims = {}, current = 0) => Object.entries(aims).map(([value, label]) => ({ value: Number(value), label: String(label).replace(/\s*\(.*\)/, ''), selected: Number(value) === Number(current) }));

/** What a quick control sets in the original form: the one place where the value lives. Tiles, segments, selects and chips only produce this. */
export const tileIntent = (name) => ({ field: 'action', value: String(name) });
export const aimIntent = (value) => ({ field: 'modifiers.aim', value: Number(value) });
export const sightIntent = (value) => ({ field: 'visibility', value: String(value) });
export const talentIntent = (tick, checked) => ({ field: `talentSelected.${tick}`, value: !!checked });
export const toggleIntent = (field, checked) => ({ field, value: !!checked });

/**
 * The situational switches of the window (the checkboxes the form already has). A state that is detected by itself is shown as such and cannot be switched,
 * so it is never counted twice.
 * @param d the roll data (melee / ranged weapon, stunned, heavy, eye of vengeance, outnumbering ...)
 */
export function situationToggles(d = {}) {
    const out = [];
    const auto = d.stunned?.source === 'auto';
    out.push(auto
        ? { field: 'targetStunnedManual', label: 'Stunned', pressed: true, auto: true, hint: 'Detected on the target' }
        : { field: 'targetStunnedManual', label: 'Stunned', pressed: !!d.targetStunnedManual, auto: false, hint: 'The target is stunned' });
    if (d.weapon?.isRanged) out.push({ field: 'intoMelee', label: 'Into melee', pressed: !!d.intoMelee, auto: false, hint: 'Shooting into a close combat (−20)' });
    if (d.heavyText) out.push({ field: 'braced', label: 'Braced', pressed: !!d.braced, auto: false, hint: 'The heavy weapon is braced' });
    if (d.hasEyeOfVengeanceAvailable) out.push({ field: 'eyeOfVengeance', label: 'Eye of Vengeance', pressed: !!d.eyeOfVengeance, auto: false, hint: 'Use Eye of Vengeance' });
    return out;
}

/** Tags of the weapon (modifications, specials): `max` shown, the rest is "+N" with the names in the tooltip */
export function weaponTags(items = [], max = 3) {
    const tags = [...items].filter((i) => i && (i.isWeaponModification || i.isAttackSpecial || i.type === 'weaponModification' || i.type === 'attackSpecial')).map((i) => ({ name: String(i.name ?? ''), kind: i.isWeaponModification || i.type === 'weaponModification' ? 'mod' : 'special' }));
    const shown = tags.slice(0, max);
    const rest = tags.slice(max);
    return { all: tags, shown, more: rest.length, moreTitle: rest.map((t) => t.name).join(', ') };
}

/** The facts of the weapon card of a ranged weapon, only what the system already holds (no calculation) */
export function rangedFacts({ weapon, ammoText = '', distance = 0, rangeName = '', rangeBonus = 0, status = '' } = {}) {
    if (!weapon?.isRanged) return null;
    const clip = weapon.system?.clip ?? {};
    return {
        magazine: weapon.usesAmmo ? `${clip.value ?? 0} / ${clip.max ?? 0}` : '',
        ammo: ammoText || '',
        status: status || '',
        distance: Number(distance) > 0 ? `${Math.round(Number(distance) * 10) / 10} m` : '',
        range: rangeName ? `${rangeName}${Number(rangeBonus) ? ` (${Number(rangeBonus) > 0 ? '+' : ''}${rangeBonus})` : ''}` : '',
    };
}

/**
 * Where the panel opens. Inputs in CSS pixels of the viewport; `sidebar` = the width the Foundry sidebar takes on the right; `scale` = the UI scale.
 * 'right': the window grows to the right; 'shift': the window is moved left so that it fits; 'overlay': the panel covers the main part (no width change).
 */
export function panelPlacement({ left = 0, mainWidth = 520, panelWidth = 340, viewport = 1366, sidebar = 0, scale = 1, margin = 8 } = {}) {
    const total = (mainWidth + panelWidth) * (Number(scale) || 1);
    const usable = Math.max(0, viewport - sidebar - margin);
    if (left + total <= usable) return { mode: 'right', width: mainWidth + panelWidth, left };
    const shifted = usable - total;
    if (shifted >= margin) return { mode: 'shift', width: mainWidth + panelWidth, left: Math.round(shifted) };
    return { mode: 'overlay', width: mainWidth, left };
}

/** Per window state of the panel (every dialog its own): open, tab, filter, scroll; persisted without ticks, targets or numbers of a roll */
export class PanelState {
    static TABS = ['modifiers', 'talents', 'options'];
    constructor(saved = {}) {
        this.open = !!saved.open;
        this.tab = PanelState.TABS.includes(saved.tab) ? saved.tab : 'options';
        this.filter = '';
        this.scroll = 0;
    }
    setTab(tab) { if (PanelState.TABS.includes(tab)) this.tab = tab; return this; }
    toJSON() { return { open: this.open, tab: this.tab }; }
}

/** One run at a time: a second call while the first is still running does nothing (the double click guard of the roll button) */
export function onceAtATime(fn) {
    let busy = false;
    return async (...args) => {
        if (busy) return undefined;
        busy = true;
        try { return await fn(...args); } finally { busy = false; }
    };
}

/** The facts of a weapon card (main hand and off hand), only what the item holds */
export function weaponSummary(weapon) {
    if (!weapon) return null;
    const sys = weapon.system ?? {};
    const clip = sys.clip ?? {};
    return {
        id: weapon.id ?? '',
        name: String(weapon.name ?? ''),
        img: weapon.img ?? '',
        damage: sys.damage ?? '',
        damageType: sys.damageType ?? '',
        penetration: Number(sys.penetration) || 0,
        isRanged: !!weapon.isRanged,
        magazine: weapon.isRanged && weapon.usesAmmo ? `${clip.value ?? 0} / ${clip.max ?? 0}` : '',
    };
}

/** Two-weapon view: shown when the character may attack with two weapons and the switch is on; the numbers are the plan the rules already hold */
export function dualView({ options = [], choice = {}, plan = null, lookup = () => null } = {}) {
    if (!options.length) return { available: false, on: false, second: null };
    const on = !!choice.enabled;
    const item = on ? lookup(choice.weaponId) : null;
    const second = on && item ? { ...weaponSummary(item), action: choice.action ?? '', penalty: plan?.allowed ? plan.penalty : null, penaltyFrom: plan?.allowed ? plan.penaltyFrom : '', problem: plan && !plan.allowed ? (plan.reasons ?? []).join('; ') : '' } : null;
    return { available: true, on, second };
}

/** Centre on the viewport, shifting only if the sidebar or a screen edge would cover it. */
export function openingPosition({ width, height }, viewportWidth, viewportHeight, sidebar = 0) {
    const right = viewportWidth - sidebar - width - 8;
    const x = Math.round((viewportWidth - width) / 2);
    return {
        left: Math.max(0, right < 0 ? x : Math.min(right, x)),
        top: Math.max(0, Math.round((viewportHeight - height) / 2)),
    };
}
