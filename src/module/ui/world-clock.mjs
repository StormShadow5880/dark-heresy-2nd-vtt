/**
 * The imperial clock bar: date and time from Foundry's world time (`game.time.worldTime`), the same value the healing timers use.
 * Everybody sees it; only the GM gets the time jumps and the settings. A jump only advances the world time: it never heals anybody,
 * rest and treatment still have to be confirmed (docs/world-clock.md).
 */
import { attentionCount, onOrdersChanged } from '../market/orders-service.mjs';
import { MODES, normalizeMode } from '../rules/market/trade-mode.mjs';
import { clampPlace, defaultPlace, hasPlace, needsAttention, showsPill } from '../rules/clock-dock.mjs';
import { timerView } from '../rules/fatigue.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { timerRows } from '../rules/healing.mjs';
import { HOUR, currentWatch, hoursText, modeShort, roleplayFactorOf } from '../rules/rest.mjs';
import { tr } from '../i18n.mjs';
import { moduleOn } from '../modules.mjs';
import { clockLine, publicView, byIdOf } from '../rules/market/location-model.mjs';
import { currentLocation, marketState, onMarketChanged } from '../market/location-store.mjs';
import { ROLEPLAY_FACTOR, clockStatus, command, currentRest, decide, lastRunningMode, publicRest, roleplayFactor, setClockMode } from '../actions/time-runner.mjs';
import { DEFAULT_CLOCK, JUMPS, clockParts, normalizeClock, parseTime, timersInFuture } from '../rules/world-clock.mjs';
import { clockLabel as subtletyLabel } from './subtlety-panel.mjs';
import { FADE_MS, prefersReducedMotion } from './fade.mjs';

const ID = 'dh-clock';
const DOCK = 'dh-clock-dock';

/**
 * Smooth display during a rest: the runner writes the world time only a few times per second (6 game minutes per write at the default
 * time lapse), so the bar advances the shown time itself between two writes, at the speed of the lapse, and corrects it with every
 * real update. Only the DISPLAY is interpolated: the world time itself (and with it every timer) is the written value.
 */
let sync = { world: 0, at: 0, shown: 0 };

export function markSync() {
    sync = { world: game.time.worldTime, at: performance.now(), shown: Math.max(sync.shown, game.time.worldTime) };
}

/** The time the bar shows: the world time, or its smooth prediction while a rest runs */
export function displayTime() {
    const world = game.time.worldTime;
    const rest = game.user.isGM ? currentRest() : publicRest();
    const running = rest && rest.status === 'running' && !game.paused && !rest.skipping;
    if (!running) {
        sync.shown = world;
        return world;
    }
    const perHour = Number(game.user.isGM ? rest.plan.secondsPerHour : rest.secondsPerHour) || 5;
    const end = rest.startWorldTime + rest.plannedSeconds;
    // at most 1.5 s ahead of the last real update: if the writer stalls (GM left), the display stops with it
    const ahead = Math.min(1.5, (performance.now() - sync.at) / 1000);
    const predicted = Math.min(end, sync.world + ahead * (HOUR / perHour));
    sync.shown = Math.max(world, Math.max(sync.shown, predicted)); // never backwards while running
    return sync.shown;
}
export const CLOCK_CONFIG = 'clock-config';
export const CLOCK_VISIBLE = 'clock-visible';
export const CLOCK_COMPACT = 'clock-compact';
export const CLOCK_PLACE = 'clock-place';
export const CLOCK_HIDE_IN_COMBAT = 'clock-hide-in-combat';
const { DialogV2 } = foundry.applications.api;
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));

export const registerClockSettings = () => {
    game.settings.register(SYSTEM_ID, CLOCK_CONFIG, {
        scope: 'world',
        config: false,
        type: Object,
        default: {},
        onChange: () => renderClock(),
    });
    game.settings.register(SYSTEM_ID, CLOCK_VISIBLE, {
        name: 'Show the imperial clock',
        hint: 'A small window with date and time (this client only). Drag it where it does not cover anything. It can also be switched on and off with the clock button in the scene controls (token tools) or with Alt+K. The GM sets the date with the gear button.',
        scope: 'client',
        config: true,
        type: Boolean,
        default: true,
        onChange: () => renderClock(),
    });
    // the pill (date and time only) or the whole window; the place of the window: both are remembered per client
    game.settings.register(SYSTEM_ID, CLOCK_COMPACT, { scope: 'client', config: false, type: Boolean, default: true, onChange: () => updateClock(true) });
    game.settings.register(SYSTEM_ID, CLOCK_PLACE, { scope: 'client', config: false, type: Object, default: {}, onChange: () => applyDockLayout() });
    game.keybindings?.register(SYSTEM_ID, 'toggleClock', {
        name: 'Show or hide the imperial clock',
        editable: [{ key: 'KeyK', modifiers: ['Alt'] }],
        onDown: () => {
            toggleClock();
            return true;
        },
    });
    game.settings.register(SYSTEM_ID, CLOCK_HIDE_IN_COMBAT, {
        name: 'Clock: hide during combat',
        hint: 'The clock is hidden while a combat is running and shown again when it ends (this client only). The clock button or Alt+K shows it anyway until the combat ends.',
        scope: 'client',
        config: true,
        type: Boolean,
        default: true,
        onChange: () => applyClockLook(),
    });
};

/** The player switched the clock on by hand during a combat: it stays shown until the combat ends (then the setting rules again) */
let shownInCombat = false;

/** The clock is hidden while a combat runs (client setting): a class on the body that the styles follow */
export function applyClockLook() {
    let hide = true;
    try {
        hide = !!game.settings.get(SYSTEM_ID, CLOCK_HIDE_IN_COMBAT);
    } catch {
        // settings not registered yet
    }
    const inCombat = !!game.combats?.some((c) => c.active && c.started);
    if (!inCombat) shownInCombat = false;
    document.body.classList.toggle('dh-clock-combat-hidden', hide && inCombat && !shownInCombat);
}

export const clockConfig = () => normalizeClock({ ...DEFAULT_CLOCK, ...(game.settings.get(SYSTEM_ID, CLOCK_CONFIG) ?? {}) });

/** The floating window that holds both rows (date and time, then the automatic clock and the rest) */
function dockElement() {
    let dock = document.getElementById(DOCK);
    if (!dock) {
        dock = document.createElement('div');
        dock.id = DOCK;
        dock.className = 'dh-ui dh-clock-dock';
        document.body.append(dock);
        bindDock(dock);
    }
    return dock;
}

function clockElement() {
    let el = document.getElementById(ID);
    if (!el) {
        el = document.createElement('div');
        el.id = ID;
        el.className = 'dh-clock';
        el.setAttribute('role', 'timer');
        dockElement().prepend(el);
        el.addEventListener('click', onClick);
        // the trade switch (GM only; the store refuses everybody else again)
        el.addEventListener('change', async (event) => {
            const sel = event.target.closest('[data-trade-mode]');
            if (sel && game.user.isGM) (await import('../market/location-store.mjs')).setTradeMode(sel.value);
        });
        el.addEventListener('dblclick', (event) => {
            if (!event.target.closest('button')) toggleCompact();
        });
    }
    return el;
}

/** Switches the clock on or off for this client (scene control button, key, setting) */
export async function toggleClock() {
    // hidden only because a combat runs: a click or Alt+K shows it anyway (before, it just flipped the setting and nothing was to be seen)
    if (document.body.classList.contains('dh-clock-combat-hidden')) {
        shownInCombat = true;
        if (!clockVisible()) await game.settings.set(SYSTEM_ID, CLOCK_VISIBLE, true);
        return applyClockLook();
    }
    return game.settings.set(SYSTEM_ID, CLOCK_VISIBLE, !game.settings.get(SYSTEM_ID, CLOCK_VISIBLE));
}
export const clockVisible = () => {
    try {
        return !!game.settings.get(SYSTEM_ID, CLOCK_VISIBLE);
    } catch {
        return true;
    }
};
const isCompact = () => {
    try {
        return !!game.settings.get(SYSTEM_ID, CLOCK_COMPACT);
    } catch {
        return true;
    }
};
const toggleCompact = () => game.settings.set(SYSTEM_ID, CLOCK_COMPACT, !isCompact());
const attentionNow = () => needsAttention(game.user.isGM ? currentRest() : null, game.user.isGM);

/** Pill or whole window, and the place: the saved one (kept on the screen) or the default */
export function applyDockLayout() {
    const dock = document.getElementById(DOCK);
    if (!dock) return;
    dock.classList.toggle('is-mini', showsPill({ compact: isCompact(), attention: attentionNow() }));
    let place = null;
    try {
        place = game.settings.get(SYSTEM_ID, CLOCK_PLACE);
    } catch {
        // setting not registered yet
    }
    const screen = { vw: window.innerWidth, vh: window.innerHeight };
    const rect = dock.getBoundingClientRect();
    const size = { width: rect.width, height: rect.height };
    const at = hasPlace(place) ? clampPlace(place, size, screen) : clampPlace(defaultPlace(size, screen), size, screen);
    dock.style.left = `${at.x}px`;
    dock.style.top = `${at.y}px`;
}

/** Drag the window by any part that is not a button; the place is saved when the pointer is released */
function bindDock(dock) {
    let drag = null;
    dock.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || event.target.closest('button, a, input, select, textarea, .dh-clock-menu')) return;
        const rect = dock.getBoundingClientRect();
        drag = { dx: event.clientX - rect.left, dy: event.clientY - rect.top, moved: false };
        dock.setPointerCapture?.(event.pointerId);
    });
    dock.addEventListener('pointermove', (event) => {
        if (!drag) return;
        drag.moved = true;
        dock.classList.add('is-dragging');
        const rect = dock.getBoundingClientRect();
        const at = clampPlace({ x: event.clientX - drag.dx, y: event.clientY - drag.dy }, { width: rect.width, height: rect.height }, { vw: window.innerWidth, vh: window.innerHeight });
        dock.style.left = `${at.x}px`;
        dock.style.top = `${at.y}px`;
    });
    const end = async () => {
        if (!drag) return;
        const moved = drag.moved;
        drag = null;
        dock.classList.remove('is-dragging');
        if (!moved) return;
        const rect = dock.getBoundingClientRect();
        await game.settings.set(SYSTEM_ID, CLOCK_PLACE, { x: Math.round(rect.left), y: Math.round(rect.top) });
    };
    dock.addEventListener('pointerup', end);
    dock.addEventListener('pointercancel', end);
}

/** Names of the characters on watch at `elapsed` seconds of the rest (GM: from the full state, players: from the public part) */
function watchNamesAt(rest, gm, elapsed) {
    const plan = gm ? rest.plan : rest;
    const w = currentWatch({ watches: (plan?.watches ?? []).map((x) => ({ from: x.from, to: x.to, actors: x.actors ?? x.names ?? [] })) }, elapsed);
    return gm ? w.actors.map((id) => rest.characters[id]?.name ?? id) : w.actors;
}

const L = (key, data) => tr(`DH2.Clock.${key}`, data);

/** The rest that is shown (GM: full state, players: the public part), or null */
function activeRest() {
    const gm = game.user.isGM;
    const rest = gm ? currentRest() : publicRest();
    const on = rest && rest.status && !['done', 'cancelled'].includes(rest.status) && (gm ? true : rest.active);
    return on ? rest : null;
}

/**
 * Everything that changes the STRUCTURE of the clock (which buttons and texts exist). While it stays the same, a change of the world time
 * only repaints the texts: rebuilding the HTML several times per second during a rest would cost layout and repaints.
 */
let lastStructure = null;
function structureKey(parts) {
    const gm = game.user.isGM;
    const status = clockStatus();
    const rest = activeRest();
    let rest_ = '';
    if (rest) {
        const elapsed = Math.min(rest.plannedSeconds, Math.max(0, displayTime() - rest.startWorldTime));
        rest_ = `${rest.status}|${(gm ? rest.plan?.location : rest.location) ?? ''}|${watchNamesAt(rest, gm, elapsed).join(',')}`;
    }
    return [gm, !!(parts.mission || parts.missionShort), status.mode, status.running, status.halt, status.factor, rest_, isCompact(), attentionNow()].join('#');
}

/** World time changed: repaint the texts, rebuild the clock only if its structure changed */
export function updateClock(force = false) {
    const key = structureKey(clockParts(displayTime(), clockConfig()));
    if (force || key !== lastStructure || !document.getElementById(ID)) renderClock();
    else paintClock();
}

const btn = (attrs, inner, cls = 'dh-clock__btn') => `<button type="button" class="${cls}" ${attrs}>${inner}</button>`;
const chevron = '<i class="fa-solid fa-chevron-down dh-clock__chev" aria-hidden="true"></i>';

/** The GM controls: status dot with start/pause, speed menu, fast forward menu, rest menu, settings */
function controlsHtml(status, rest, attention) {
    const paused = status.mode === 'pause';
    const state = paused ? L('Paused') : status.halt ? L('Halted', { why: status.halt }) : L('Running');
    const startPause = paused ? L('Start') : L('Pause');
    return `
        <span class="dh-clock__sep" aria-hidden="true"></span>
        <span class="dh-clock__dot ${status.running ? 'is-on' : ''} ${status.halt ? 'is-halt' : ''}" role="img" aria-label="${esc(state)}" title="${esc(state)}"></span>
        ${btn(`data-act="run" title="${esc(startPause)}" aria-label="${esc(startPause)}"`, `<i class="fa-solid ${paused ? 'fa-play' : 'fa-pause'}" aria-hidden="true"></i>`, 'dh-clock__btn dh-clock__btn--icon')}
        ${btn(`data-menu="mode" aria-haspopup="menu" title="${esc(L('ModeTip'))}"`, `${esc(modeShort(status.mode, status.factor))}${chevron}`)}
        <span class="dh-clock__sep" aria-hidden="true"></span>
        ${btn(`data-menu="jump" aria-haspopup="menu" title="${esc(L('JumpTip'))}"`, `${esc(L('JumpLabel'))}${chevron}`)}
        ${btn(`data-menu="rest" aria-haspopup="menu" title="${esc(L('RestTip'))}" aria-label="${esc(L('RestTip'))}"`, '<i class="fa-solid fa-moon" aria-hidden="true"></i>', `dh-clock__btn dh-clock__btn--icon ${rest ? 'is-active' : ''} ${attention ? 'is-alert' : ''}`)}
        ${btn(`data-act="settings" title="${esc(L('Settings'))}" aria-label="${esc(L('Settings'))}"`, '<i class="fa-solid fa-gear" aria-hidden="true"></i>', 'dh-clock__btn dh-clock__btn--icon')}`;
}

/** Draws the clock from the current world time */
export function renderClock() {
    if (!clockVisible()) {
        document.getElementById(`${ID}-menu`)?.remove();
        return document.getElementById(DOCK)?.remove();
    }
    const gm = game.user.isGM;
    const parts = clockParts(displayTime(), clockConfig());
    lastStructure = structureKey(parts);
    const status = clockStatus();
    const rest = activeRest();
    const attention = attentionNow();
    const mini = showsPill({ compact: isCompact(), attention });
    const el = clockElement();
    el.title = '';
    // a player sees the date, the time, the mission day and a dot; the GM gets the controls
    const live = status.running || (rest && rest.status === 'running');
    const dot = `<span class="dh-clock__dot ${live ? 'is-on' : ''}" role="img" aria-label="${esc(live ? L('Running') : L('Paused'))}" title="${esc(live ? L('Running') : L('Paused'))}"></span>`;
    // row 1: icon, time, controls; row 2 (not collapsed): imperial date and the mission with its day (a click opens the context)
    const missionText = parts.mission || parts.missionShort;
    const sub = mini ? '' : `
        <div class="dh-clock__sub">
            <span class="dh-clock__date" title="${esc(L('DateTip'))}">${esc(parts.date)}</span>
            ${missionText ? `<span class="dh-clock__sep" aria-hidden="true"></span>${btn(`data-menu="context" aria-haspopup="dialog" title="${esc(L('DayTip'))}"`, `<span class="dh-clock__day">${esc(missionText)}</span>`, 'dh-clock__btn dh-clock__btn--text')}` : ''}
        </div>`;
    const where = marketOn() ? locationButton(gm) : '';
    const st = gm ? subtletyLabel() : null;
    const subtlety = gm ? `<div class="dh-clock__sub">${btn(`data-subtlety="1" title="${esc(st.tip)}"`, `<i class="fa-solid fa-user-secret" aria-hidden="true"></i> <span>${esc(st.label)}</span>`, 'dh-clock__btn')} ${btn('data-taint="1" title="Insanity &amp; Corruption for the selected tokens (GM only)"', '<i class="fa-solid fa-skull" aria-hidden="true"></i> <span>Insanity &amp; Corruption</span>', 'dh-clock__btn')}</div>` : '';
    el.innerHTML = `
        <div class="dh-clock__row">
            <i class="fa-solid fa-hourglass-half dh-clock__icon" aria-hidden="true"></i>
            <span class="dh-clock__time">${esc(parts.time)}</span>
            ${mini ? dot : gm ? controlsHtml(status, rest, attention) : dot}
            <span class="dh-clock__sep" aria-hidden="true"></span>
            ${btn(`data-collapse="1" title="${esc(isCompact() ? L('Expand') : L('Collapse'))}" aria-label="${esc(isCompact() ? L('Expand') : L('Collapse'))}"`, `<i class="fa-solid ${isCompact() ? 'fa-angles-right' : 'fa-angles-left'}" aria-hidden="true"></i>`, 'dh-clock__btn dh-clock__btn--icon')}
            ${btn(`data-close="1" title="${esc(L('Close'))}" aria-label="${esc(L('Close'))}"`, '<i class="fa-solid fa-xmark" aria-hidden="true"></i>', 'dh-clock__btn dh-clock__btn--icon')}
        </div>${sub}${where}${subtlety}
        ${rest ? `<span class="dh-clock__progress" aria-hidden="true"><i style="width:${progressPct(rest)}%"></i></span>` : ''}`;
    closeMenu({ instant: true });
    applyDockLayout();
}

const marketOn = () => moduleOn('market');

/** The location line under the date: "📍 World · Type", or "-none-". A player sees public facts only. */
function locationButton(gm) {
    const loc = currentLocation();
    const M = (k, d) => tr(`DH2.Market.${k}`, d);
    const line = clockLine(loc);
    const text = line ? [line.place && line.world ? `${line.world}, ${line.place}` : line.world || line.place, line.worldType ? M(`Type.${line.worldType}`) : ''].filter(Boolean).join(' · ') : M('None');
    const view = publicView(loc, byIdOf(marketState()));
    const tip = view
        ? [view.worldName, view.name !== view.worldName ? view.name : '', view.worldType ? M(`Type.${view.worldType}`) : '', view.profile ? M(`Profile.${view.profile}`) : '', view.tradeOk ? M('TradeOn') : M(`Reason.${view.tradeReason}`), view.routesOpen ? '' : M('RoutesClosed'), view.text].filter(Boolean).join('\n')
        : M('NoneTip');
    return `<div class="dh-clock__sub dh-clock__where">${btn(`data-market="1" title="${esc(tip)}" ${gm ? '' : 'tabindex="-1"'}`, `<i class="fa-solid fa-location-dot" aria-hidden="true"></i> <span>${esc(text)}</span>`, 'dh-clock__btn dh-clock__btn--text')}${tradeSwitch(gm, loc)}</div>`;
}

/** The trade switch next to the place: the GM picks closed / orders / open, a player sees the mode (rules/market/trade-mode.mjs) */
function tradeSwitch(gm, loc) {
    const M = (k, d) => tr(`DH2.Market.${k}`, d);
    const state = marketState();
    const mode = loc ? normalizeMode(state.trade?.mode) : 'closed';
    const icon = { closed: '🔴', orders: '🟡', open: '🟢' }[mode];
    if (!gm || !loc) return `<span class="dh-clock__trade" title="${esc(M(`TradeMode.Tip.${mode}`))}">${icon} ${esc(M(`TradeMode.${mode}`))}</span>`;
    const options = MODES.map((m) => `<option value="${m}" ${m === mode ? 'selected' : ''}>${{ closed: '🔴', orders: '🟡', open: '🟢' }[m]} ${esc(M(`TradeMode.${m}`))}</option>`).join('');
    const n = attentionCount();
    return `<select class="dh-clock__trade" data-trade-mode="1" title="${esc(M('TradeMode.SwitchTip'))}" aria-label="${esc(M('TradeMode.SwitchTip'))}">${options}</select>${btn(`data-admin="1" title="${esc(M('Admin.Title'))}" aria-label="${esc(M('Admin.Title'))}"`, `<i class="fa-solid fa-scale-balanced" aria-hidden="true"></i>${n ? ` <span class="dh-clock__count">${n}</span>` : ''}`, 'dh-clock__btn dh-clock__btn--text')}`;
}

function progressPct(rest) {
    const planned = rest.plannedSeconds;
    const elapsed = Math.min(planned, Math.max(0, displayTime() - rest.startWorldTime));
    return planned ? Math.round((elapsed / planned) * 100) : 0;
}

/* ------------------------------ menus ------------------------------ */

const MENU = `${ID}-menu`;
const closeMenu = ({ instant = false } = {}) => {
    const m = document.getElementById(MENU);
    if (m && !instant && !prefersReducedMotion()) {
        // fade out under the old id so that a new menu can open at once
        m.removeAttribute('id');
        m.classList.add('is-closing');
        setTimeout(() => m.remove(), FADE_MS);
    } else m?.remove();
    document.querySelectorAll('.dh-clock [aria-expanded="true"]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
};
const item = (attrs, label, value = '', checked = null) => `<button type="button" role="${checked === null ? 'menuitem' : 'menuitemradio'}" ${checked === null ? '' : `aria-checked="${checked}"`} class="dh-clock-menu__item ${checked ? 'is-checked' : ''}" ${attrs}><span>${label}</span>${value ? `<small>${esc(value)}</small>` : ''}</button>`;
const header = (text) => `<div class="dh-clock-menu__head">${esc(text)}</div>`;

/** The content of one menu */
function menuHtml(kind) {
    const status = clockStatus();
    if (kind === 'mode') {
        const rp = status.factor;
        return `${header(L('ModeHeader'))}
            ${item('data-mode="normal"', esc(L('ModeNormal')), '1:1', status.mode === 'normal')}
            ${item('data-mode="roleplay"', esc(L('ModeRoleplay')), `1:${rp}`, status.mode === 'roleplay')}
            ${item('data-mode="pause"', esc(L('ModePause')), '', status.mode === 'pause')}`;
    }
    if (kind === 'jump') {
        return `${header(L('JumpHeader'))}${JUMPS.map((j) => item(`data-jump="${j.seconds}"`, esc(L(`Jump${j.seconds}`)), j.label.slice(1))).join('')}`;
    }
    if (kind === 'context') {
        const parts = clockParts(displayTime(), clockConfig());
        return `${header(L('ContextHeader'))}<p class="dh-clock-menu__text">${parts.mission ? esc(parts.mission) : esc(L('NoContext'))}</p>
            ${game.user.isGM ? item('data-act="settings"', esc(L('ContextEdit'))) : ''}`;
    }
    // rest
    const rest = activeRest();
    if (!rest) {
        return `${header(L('RestHeader'))}
            ${item('data-rest-hours="1"', esc(L('RestShort')), '1 h')}
            ${item('data-rest-hours="8"', esc(L('RestLong')), '8 h')}
            ${item('data-rest-plan="1"', esc(L('RestPlan')))}
            ${item('data-rest-settle="1"', esc(L('RestSettle')))}`;
    }
    const gm = game.user.isGM;
    const plan = gm ? rest.plan : rest;
    const planned = rest.plannedSeconds;
    const elapsed = Math.min(planned, Math.max(0, displayTime() - rest.startWorldTime));
    const names = watchNamesAt(rest, gm, elapsed);
    const label = { running: L('Resting'), paused: L('RestPaused'), encounter: gm ? L('RestEncounter') : L('RestPaused'), interrupted: gm ? L('RestInterrupted') : L('RestPaused'), recovery: gm ? L('RestRecovery') : L('RestPaused') }[rest.status] ?? L('RestHeader');
    const needs = gm && ['encounter', 'interrupted', 'recovery'].includes(rest.status);
    const buttons = gm
        ? `${needs ? item('data-rest="decide"', esc(L('Decide'))) : ''}
           ${rest.status === 'paused' ? item('data-rest="resume"', esc(L('Resume'))) : rest.status === 'running' ? item('data-rest="pause"', esc(L('RestPause'))) : ''}
           ${rest.status === 'running' ? item('data-rest="skip" title="' + esc(L('SkipTip')) + '"', esc(L('Skip'))) : ''}
           ${item('data-rest="cancel" title="' + esc(L('CancelTip')) + '"', esc(L('Cancel')))}`
        : '';
    return `${header(L('RestHeader'))}
        <p class="dh-clock-menu__text" role="status"><b>${esc(label)}</b>${plan.location ? ` · ${esc(plan.location)}` : ''}<br>
            <span data-elapsed>${esc(hoursText(elapsed / HOUR))}</span> / ${esc(hoursText(planned / HOUR))}${(plan.watches ?? []).length ? `<br>${esc(L('RestWatch'))}: ${names.length ? esc(names.join(', ')) : esc(L('RestNone'))}` : ''}</p>
        ${buttons}`;
}

function openMenu(kind, anchor) {
    const dock = document.getElementById(DOCK);
    if (!dock || !anchor) return;
    const same = anchor.getAttribute('aria-expanded') === 'true';
    closeMenu();
    if (same) return;
    const menu = document.createElement('div');
    menu.id = MENU;
    menu.className = 'dh-clock-menu';
    menu.setAttribute('role', 'menu');
    menu.dataset.kind = kind;
    menu.innerHTML = menuHtml(kind);
    dock.append(menu);
    anchor.setAttribute('aria-expanded', 'true');
    // under the button; kept inside the screen
    const d = dock.getBoundingClientRect();
    const a = anchor.getBoundingClientRect();
    const w = menu.offsetWidth;
    let left = a.left - d.left;
    if (a.left + w > window.innerWidth - 8) left = a.right - d.left - w;
    menu.style.left = `${Math.max(-d.left + 8, left)}px`;
    menu.style.top = `${a.bottom - d.top + 6}px`;
    menu.addEventListener('click', onMenuClick);
    menu.querySelector('button')?.focus();
}

async function onMenuClick(event) {
    const b = event.target.closest('button');
    if (!b) return;
    const gm = game.user.isGM;
    closeMenu();
    if (!gm) return;
    if (b.dataset.mode) return setClockMode(b.dataset.mode);
    if (b.dataset.jump) return game.time.advance(Number(b.dataset.jump));
    if (b.dataset.act === 'settings') return openClockConfig();
    if (b.dataset.restHours) return (await import('./rest-dialog.mjs')).openRestDialog({ hours: Number(b.dataset.restHours) });
    if (b.dataset.restPlan) return (await import('./rest-dialog.mjs')).openRestDialog();
    if (b.dataset.restSettle) return (await import('./../actions/healing-manager.mjs')).finishRest();
    const act = b.dataset.rest;
    if (act === 'decide') return decide();
    if (act) await command(act);
}

/** Click on the bar: reduce / hide for everybody, the menus, and the GM controls */
async function onClick(event) {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.taint) return game.user.isGM ? (await import('../combat/taint.mjs')).openTaintDialog() : null;
    if (b.dataset.subtlety) return game.user.isGM ? (await import('./subtlety-panel.mjs')).openSubtletyPanel() : null;
    if (b.dataset.admin) return game.user.isGM ? (await import('../market/market-admin.mjs')).MarketAdmin.open() : null;
    if (b.dataset.market) return game.user.isGM ? (await import('../market/location-window.mjs')).LocationWindow.open() : null;
    if (b.dataset.collapse) return toggleCompact();
    if (b.dataset.close) return toggleClock();
    if (b.dataset.menu) return openMenu(b.dataset.menu, b);
    if (!game.user.isGM) return;
    if (b.dataset.act === 'settings') return openClockConfig();
    if (b.dataset.act === 'run') return setClockMode(clockStatus().mode === 'pause' ? lastRunningMode() : 'pause');
}

/** Outside click and Escape close the menu */
function bindMenuClosing() {
    document.addEventListener('pointerdown', (event) => {
        if (!document.getElementById(MENU)) return;
        if (event.target.closest(`#${MENU}`) || event.target.closest('[data-menu]')) return;
        closeMenu();
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && document.getElementById(MENU)) closeMenu();
    });
}

/** GM dialog: date, time, calendar and mission. "Apply" fixes the entered date/time to the CURRENT world time. */
export async function openClockConfig() {
    if (!game.user.isGM) return;
    const c = clockConfig();
    const now = clockParts(game.time.worldTime, c);
    const field = (label, name, value, type = 'text', extra = '') => `<div class="form-group"><label>${label}</label><input type="${type}" name="${name}" value="${esc(value)}" ${extra} /></div>`;
    const data = await DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: 'Imperial clock' },
        content: `
            <p class="notes">GM configuration, not an official calendar. The world time (${game.time.worldTime} s) is the only clock: the values below are fixed to the CURRENT world time.</p>
            <div class="form-group"><label><input type="checkbox" name="applyDate" checked /> Set date and time to these values now</label></div>
            ${field('Year number', 'year', now.year, 'number')}
            ${field('Day of the year', 'day', now.day, 'number', 'min="1"')}
            ${field('Time (hh:mm)', 'time', now.time)}
            ${field('Millennium text', 'mil', c.millennium)}
            ${field('Days per year', 'dpy', c.daysPerYear, 'number', 'min="1"')}
            ${field('Date template ({year} {day} {mil})', 'template', c.template)}
            <hr />
            ${field('Roleplay speed: game minutes per real minute (2 to 60)', 'rpFactor', roleplayFactor(), 'number', 'min="2" max="60" step="1"')}
            <hr />
            <div class="form-group"><label><input type="checkbox" name="missionEnabled" ${c.missionEnabled ? 'checked' : ''} /> Show the mission day</label></div>
            ${field('Mission name', 'missionName', c.missionName)}
            ${field('Short text on the clock ({n})', 'missionDayLabel', c.missionDayLabel)}
            ${field('Context text when the day is clicked ({n} {name})', 'missionLabel', c.missionLabel)}
            <div class="form-group"><label><input type="checkbox" name="missionNow" /> The mission starts today (day 1)${c.missionStart !== null ? ' — replaces the current start' : ''}</label></div>
            <p class="notes">Changing the date does not heal anybody and does not touch stored treatment times.</p>`,
        ok: { label: 'Apply', callback: (ev, button) => new foundry.applications.ux.FormDataExtended(button.form).object },
        rejectClose: false,
        modal: false,
    });
    if (!data) return;
    const next = { ...(game.settings.get(SYSTEM_ID, CLOCK_CONFIG) ?? {}), millennium: data.mil || c.millennium, daysPerYear: data.dpy, template: data.template || c.template, missionEnabled: !!data.missionEnabled, missionName: data.missionName, missionLabel: data.missionLabel, missionDayLabel: data.missionDayLabel || c.missionDayLabel };
    if (data.applyDate) {
        if (parseTime(data.time) === null) return ui.notifications.warn('The hour must look like 08:35.');
        Object.assign(next, { anchor: game.time.worldTime, startYear: Number(data.year), startDay: Number(data.day), startTime: data.time });
    } else Object.assign(next, { anchor: c.anchor, startYear: c.startYear, startDay: c.startDay, startTime: c.startTime });
    if (data.missionNow) next.missionStart = game.time.worldTime;
    await game.settings.set(SYSTEM_ID, CLOCK_CONFIG, normalizeClock({ ...DEFAULT_CLOCK, ...next }));
    await game.settings.set(SYSTEM_ID, ROLEPLAY_FACTOR, roleplayFactorOf(data.rpFactor));
}

/** The world time was set back: tell the GM, change nothing (the stored treatment times stay as they are) */
function warnRewind() {
    if (!game.user.isGM) return;
    const now = game.time.worldTime;
    const affected = (game.actors ?? []).filter((a) => timersInFuture(a.getFlag?.(SYSTEM_ID, 'healingTimers'), now).length);
    ui.notifications.warn(
        `The world time was set back. ${affected.length ? `${affected.map((a) => a.name).join(', ')} have treatment or recovery times in the future: their locks stay until the time catches up (a GM can override a lock). ` : ''}Nothing was healed or changed.`,
        { permanent: !!affected.length },
    );
}

/**
 * Open character sheets show timers. Only the text of the timer rows is patched: re-rendering a part of the sheet would bind its
 * click handlers a second time (every handler is bound on the whole sheet element after each render), which made buttons such as
 * "new entry" fire several times.
 */
let lastSheetRefresh = 0;
function refreshSheets(delta = 0) {
    // the timers show minutes: once every 5 s is enough, a big jump (manual time jump, rest) refreshes at once
    const now = performance.now();
    if (Math.abs(Number(delta)) < 60 && now - lastSheetRefresh < 5000) return;
    lastSheetRefresh = now;
    for (const app of foundry.applications.instances.values()) {
        if (!(app.actor && app.options?.classes?.includes('dossier') && app.rendered)) continue;
        // the unconscious time of fatigue runs on the same clock
        const wake = app.element.querySelector('[data-wake-text]');
        if (wake) {
            const v = timerView(app.actor.getFlag(SYSTEM_ID, 'fatigueTimer'), game.time.worldTime);
            const text = v.active ? (v.ready ? 'Ready to wake up.' : `Wakes up in ${v.text}.`) : '';
            if (wake.textContent !== text) wake.textContent = text;
        }
        const list = app.element.querySelector('.healing-timers');
        const rows = timerRows(app.actor.getFlag(SYSTEM_ID, 'healingTimers'), game.time.worldTime);
        if (!list) {
            if (rows.length && app.element.querySelector('.panel--healing')) app.render(); // a timer appeared: one full render
            continue;
        }
        const html = rows
            .map((t) => `<li class="healing-timers__row is-${t.state}"><span>${esc(t.label)} <small>(${t.hours} h)</small></span><b>${esc(t.ready ? t.text || 'ready' : t.text)}</b></li>`)
            .join('');
        if (list.innerHTML !== html) list.innerHTML = html;
    }
}

/** Light redraw: only the texts that change with the time (the buttons keep their focus and clicks) */
function paintClock() {
    const el = document.getElementById(ID);
    if (!el) return;
    const shown = displayTime();
    const parts = clockParts(shown, clockConfig());
    const set = (root, selector, text) => {
        const node = root.querySelector(selector);
        if (node && node.textContent !== text) node.textContent = text;
    };
    set(el, '.dh-clock__date', parts.date);
    set(el, '.dh-clock__time', parts.time);
    set(el, '.dh-clock__day', parts.mission || parts.missionShort);
    const rest = activeRest();
    if (!rest) return;
    const bar = el.querySelector('.dh-clock__progress i');
    const pct = `${progressPct(rest)}%`;
    if (bar && bar.style.width !== pct) bar.style.width = pct;
    const menu = document.getElementById(MENU);
    if (menu) set(menu, '[data-elapsed]', hoursText(Math.min(rest.plannedSeconds, Math.max(0, shown - rest.startWorldTime)) / HOUR));
}

export function initWorldClock() {
    markSync();
    renderClock();
    applyClockLook();
    // a smaller browser window must not leave the clock outside of the screen
    window.addEventListener('resize', () => applyDockLayout());
    bindMenuClosing();
    for (const hook of ['createCombat', 'combatStart', 'updateCombat', 'deleteCombat', 'canvasReady']) Hooks.on(hook, () => applyClockLook());
    window.addEventListener('dh-clock-changed', () => updateClock());
    onMarketChanged(() => updateClock(true));
    if (game.user.isGM) onOrdersChanged(() => updateClock(true));
    if (game.user.isGM) Hooks.on('updateJournalEntry', (doc) => { if (doc.getFlag(SYSTEM_ID, 'subtlety')) updateClock(true); });
    // while a rest runs the texts are repainted ~5 times per second with the predicted time (minute by minute); nothing in a hidden tab
    setInterval(() => {
        if (document.hidden) return;
        const rest = game.user.isGM ? currentRest() : publicRest();
        if (rest?.status === 'running' && !game.paused) paintClock();
    }, 200);
    Hooks.on('updateWorldTime', (worldTime, delta) => {
        markSync();
        updateClock();
        refreshSheets(delta);
        if (Number(delta) < 0) warnRewind();
    });
}
