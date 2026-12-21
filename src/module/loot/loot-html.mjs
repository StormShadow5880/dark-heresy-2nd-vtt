/**
 * Treasure board: the HTML of the window as pure functions (no Foundry). The window (loot-window.mjs) puts the five regions in place and only
 * touches a region / group whose HTML really changed. `T(key, params)` is the translation (DH2.Loot.*).
 * View model: rules/loot/view.mjs (buildViewModel). Animations are only requested through `fx` (decided from the diff of two boards).
 */
import { rarityClass, categoryKey, lineCondition, passes, FILTERS } from '../rules/loot/view.mjs';
import { lineState } from '../rules/loot/board.mjs';
import { rangesOf, CAUSES } from '../rules/loot/damage-table.mjs';
import { ZONES } from '../rules/loot/zones.mjs';
import { MODES } from '../rules/loot/salvage.mjs';

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const colour = (c) => (/^#[0-9a-f]{3,8}$/i.test(c ?? '') ? c : '#c4a962');
export const EAGLE = 'systems/dark-heresy-2nd/images/dossier/card-aquila.webp';
export const HEADER_IMG = 'systems/dark-heresy-2nd/images/loot/header.webp';

/** Who gets a line when nothing is open any more: the assignee, or the only one who marked it */
export const winnerId = (l) => l.assignee ?? (l.claims.length === 1 ? l.claims[0] : null);

/** The round portrait token of a character: real portrait, own colour, "you" marked */
export function seal(p, { stamp = false, assigned = false } = {}) {
    const face = p.img && !/mystery-man/.test(p.img) ? `<img src="${esc(p.img)}" alt="">` : `<b>${esc(String(p.name ?? '?').trim().charAt(0).toUpperCase())}</b>`;
    return `<span class="lb-seal${p.you ? ' is-you' : ''}${stamp ? ' stamp' : ''}${assigned ? ' is-assigned' : ''}" style="--ink:${colour(p.color)}" title="${esc(p.name)}" data-actor="${esc(p.actorId)}">${face}</span>`;
}

/**
 * Hover tooltip of a line: stats, condition, repair and sale factor for everybody; the cause, zone, roll and table ranges only for the GM
 * (`secret` = { cause, roll, zone } from the GM-only store, null for players).
 */
export function tooltipHtml(tip, line, T, secret = null) {
    if (!tip) return `<div class="lb-tip"><h4>${esc(line.name)}</h4></div>`;
    const stats = tip.stats.map((s) => `<tr><th>${esc(T(`Stat.${s.key}`))}</th><td>${esc(s.value)}</td></tr>`).join('');
    const cond = tip.condition ?? 'intact';
    let state = '';
    const estimate = tip.estimate != null ? `<tr><th>${esc(T('Condition.Estimate'))}</th><td>≈ ${tip.estimate} ${esc(T('Condition.Solar'))}</td></tr>` : '';
    if (cond !== 'intact') {
        const rows = [`<tr><th>${esc(T('Condition.Label'))}</th><td class="c-${cond}">${esc(T(`Condition.${cond}`))}</td></tr>`];
        if (cond === 'damaged') rows.push(`<tr><th>${esc(T('Condition.Repair'))}</th><td>${esc(T('Condition.RepairMod', { mod: `${tip.repair.modifier >= 0 ? '+' : '−'}${Math.abs(tip.repair.modifier)}` }))}</td></tr>`);
        else rows.push(`<tr><th>${esc(T('Condition.Repair'))}</th><td>${esc(T('Condition.NoRepair'))}</td></tr>`);
        rows.push(`<tr><th>${esc(T('Condition.SaleFactor'))}</th><td>${tip.salePercent} %</td></tr>`);
        if (secret?.cause) {
            rows.push(`<tr><th>${esc(T('Condition.Cause'))}</th><td>${esc(T(`Cause.${secret.cause}`))}</td></tr>`);
            if (secret.zone) rows.push(`<tr><th>${esc(T('Condition.Zone'))}</th><td>${esc(T(`Zone.${secret.zone}`))}</td></tr>`);
            if (secret.roll) {
                const r = rangesOf(secret.cause);
                const f = (x) => (x ? `${String(x[0]).padStart(2, '0')}–${x[1]}` : '–');
                rows.push(`<tr><th>${esc(T('Condition.Roll'))}</th><td>${secret.roll}</td></tr>`);
                if (r) rows.push(`<tr><th>${esc(T('Condition.Intact'))}</th><td>${f(r.intact)}</td></tr><tr><th>${esc(T('Condition.damaged'))}</th><td>${f(r.damaged)}</td></tr><tr><th>${esc(T('Condition.destroyed'))}</th><td>${f(r.destroyed)}</td></tr>`);
            }
            if (line.damage?.manual) rows.push(`<tr><th></th><td>${esc(T('Condition.ByGm'))}</td></tr>`);
        }
        state = `<table class="lb-cond-table">${rows.join('')}</table>`;
    }
    return `<div class="lb-tip"><h4>${esc(line.name)}</h4><small>${esc(T(`Cat.${categoryKey(line)}`))}</small>${stats ? `<table>${stats}</table>` : ''}${state}${estimate ? `<table class="lb-cond-table">${estimate}</table>` : ''}${tip.tags.length ? `<p class="tags">${tip.tags.map((t) => `<span>${esc(t)}</span>`).join('')}</p>` : ''}${tip.text ? `<p>${esc(tip.text)}</p>` : ''}</div>`;
}

const COND_ICON = { damaged: 'fa-wrench', destroyed: 'fa-link-slash' };

/** One row of the list. The whole row is the click target for Mark / Withdraw; the icon opens the item, the Edit button the GM dialog. */
export function rowHtml(line, vm, T, fx = {}) {
    const people = new Map(vm.people.map((p) => [p.actorId, p]));
    const st = lineState(line);
    const cond = lineCondition(line);
    const mine = !!vm.myActorId && line.claims.includes(vm.myActorId);
    const live = vm.phase === 'live';
    const done = vm.phase === 'done';
    const faces = (line.assignee ? [line.assignee] : line.claims).map((id) => people.get(id)).filter(Boolean);
    let note;
    if (done) {
        const w = line.delivered ? people.get(line.delivered.actorId)?.name ?? line.delivered.actorName : null;
        note = `<p class="lb-note ${w ? 'ok' : ''}">${esc(w ?? T('LeftBehind'))}</p>`;
    } else if (st === 'disputed') note = `<p class="lb-note bad">◆ ${esc(T('DisputedBy', { names: faces.map((p) => p.name).join(` ${T('And')} `) }))}</p>`;
    else if (st === 'assigned') note = `<p class="lb-note ok">★ ${esc(T('AssignedTo', { name: people.get(line.assignee)?.name ?? '?' }))}</p>`;
    else if (mine) note = `<p class="lb-note ok">✓ ${esc(T('MarkedForYou'))}</p>`;
    else note = `<p class="lb-note lb-note--cat">${esc(line.kind === 'ammo' && line.loaded ? T('AmmoLoaded', { n: line.loaded }) : T(`Cat.${categoryKey(line)}`))}</p>`;
    if (line.wear) note = note.replace('</p>', ` <span class="lb-wear" title="${esc(T('Wear.Tip'))}">⚠ ${esc(T('Wear.Mark', { from: line.wear.from, to: line.wear.to }))}</span></p>`);
    const canClaim = !done && vm.role === 'player' && live && st !== 'assigned';
    let act = '';
    if (!done) {
        if (vm.role === 'gm') act = `<button type="button" class="lb-btn lb-small ${st === 'disputed' ? 'gold' : ''}" data-act="edit" data-line="${esc(line.id)}">${esc(st === 'disputed' ? T('Decide') : line.qty > 1 ? T('SplitMore') : T('Edit'))}</button>`;
        else if (canClaim) act = `<span class="lb-btn lb-small ${mine ? 'on' : ''}" aria-hidden="true">${esc(T(mine ? 'Withdraw' : 'Mark'))}</span>`;
    }
    const cls = ['lb-row', `rar-${rarityClass(line.stage)}`, `cond-${cond}`, st === 'disputed' ? 'conflict' : mine ? 'mine' : '', st === 'assigned' ? 'assigned' : '', line.kind === 'ammo' ? 'is-ammo' : '', canClaim ? 'can-claim' : '', fx.added?.has(line.id) ? 'enter' : '', fx.revealed?.has(line.id) ? 'reveal' : ''].filter(Boolean).join(' ');
    const art = line.img ? `<img src="${esc(line.img)}" alt="" loading="lazy">` : '<i class="fa-solid fa-box"></i>';
    const badge = cond !== 'intact' ? `<i class="lb-cond lb-cond--${cond} fa-solid ${COND_ICON[cond]}" title="${esc(T(`Condition.${cond}`))}" aria-label="${esc(T(`Condition.${cond}`))}"></i>` : '';
    const gmSeal = st === 'assigned' ? `<i class="lb-gmseal fa-solid fa-certificate" title="${esc(T('AssignedByGm'))}" aria-hidden="true"></i>` : '';
    const artEl = line.data ? `<button type="button" class="lb-art" data-act="sheet" data-line="${esc(line.id)}" aria-label="${esc(T('OpenSheet'))}">${art}${badge}</button>` : `<span class="lb-art">${art}${badge}</span>`;
    const delay = fx.order?.get?.(line.id);
    const style = delay !== undefined ? ` style="--lb-d:${Math.min(delay, 10) * 45}ms"` : '';
    const clickable = canClaim ? ` data-act="claim" role="button" tabindex="0" aria-pressed="${mine}"` : '';
    return `<div class="${cls}" data-key="${esc(line.id)}" data-line="${esc(line.id)}"${style}${clickable}>${artEl}<div class="lb-name" data-tip="${esc(line.id)}"><span class="lb-title">${esc(line.name)}</span>${line.qty > 1 ? ` <small class="lb-qty">× ${line.qty}</small>` : ''}${note}</div>${gmSeal}<div class="lb-faces">${faces.map((p) => seal(p, { stamp: fx.claims?.has(`${line.id}:${p.actorId}`), assigned: !!line.assignee })).join('')}</div>${act}</div>`;
}

/** The groups of the list: one block per defeated enemy / source, collapsible; the lines pass the filter of THIS user */
export function groupsHtml(vm, T, fx = {}, collapsed = new Set(), view = {}) {
    const active = view.filter && view.filter !== 'all' || !!(view.search || '').trim() || view.hideDestroyed;
    const opts = { filter: view.filter, search: view.search, hideDestroyed: view.hideDestroyed, myActorId: vm.myActorId };
    let n = 0;
    return vm.groups.map((g) => {
        const lines = g.lines.filter((l) => passes(l, opts));
        if (active && !lines.length) return '';
        n += 1;
        const shut = collapsed.has(g.source);
        const meta = g.meta?.cause ? `<div class="lb-groupmeta"><span>${esc(T('Condition.Cause'))}: <b>${esc(T(`Cause.${g.meta.cause}`))}</b>${g.meta.area ? ` · ${esc(T('AreaShort'))}` : g.meta.zone ? ` · ${esc(T(`Zone.${g.meta.zone}`))}` : ''}</span>${vm.phase !== 'done' ? `<button type="button" class="lb-btn lb-small" data-act="cause" data-death="${esc(g.deathId)}">${esc(T('ChangeCause'))}</button>` : ''}</div>` : g.deathId && vm.role === 'gm' && vm.phase !== 'done' ? `<div class="lb-groupmeta"><span>${esc(T('Condition.Cause'))}: <b>${esc(T('Cause.unknown'))}</b></span><button type="button" class="lb-btn lb-small" data-act="cause" data-death="${esc(g.deathId)}">${esc(T('ChangeCause'))}</button></div>` : '';
        return `<div class="lb-group${shut ? ' is-shut' : ''}" data-key="${esc(g.source)}" data-group="${esc(g.source)}"><button type="button" class="lb-grouphead" data-act="fold" data-group="${esc(g.source)}" aria-expanded="${shut ? 'false' : 'true'}"><span>${String(n).padStart(2, '0')}　${esc(g.source)}</span><em>${lines.length}</em></button>${meta}<div class="lb-rows">${lines.map((l) => rowHtml(l, vm, T, fx)).join('')}</div></div>`;
    }).join('');
}

/** The filter bar: counters (live), search, fold / unfold all, hide destroyed. State lives in the window (per user), not on the board. */
export function filterHtml(vm, T, view = {}) {
    if (!vm.counts) return '';
    const chip = (key) => `<button type="button" class="lb-chip${(view.filter ?? 'all') === key ? ' on' : ''}" data-act="filter" data-filter="${key}" aria-pressed="${(view.filter ?? 'all') === key}">${esc(T(`Filter.${key}`))} <b>${vm.counts[key]}</b></button>`;
    return `<div class="lb-chips">${FILTERS.filter((k) => k !== 'mine' || vm.myActorId).map(chip).join('')}</div><div class="lb-tools"><input class="lb-input lb-search" type="search" data-search placeholder="${esc(T('Filter.Search'))}" value="${esc(view.search ?? '')}" aria-label="${esc(T('Filter.Search'))}"><button type="button" class="lb-btn lb-small" data-act="unfold" title="${esc(T('Filter.Unfold'))}"><i class="fa-solid fa-angles-down"></i></button><button type="button" class="lb-btn lb-small" data-act="foldall" title="${esc(T('Filter.Fold'))}"><i class="fa-solid fa-angles-up"></i></button><button type="button" class="lb-btn lb-small${view.hideDestroyed ? ' on' : ''}" data-act="hidebroken" aria-pressed="${!!view.hideDestroyed}" title="${esc(T('Filter.HideDestroyed'))}"><i class="fa-solid fa-link-slash"></i></button></div>`;
}

export function headerHtml(vm, T) {
    const status = vm.phase === 'live' ? T('Status.open') : vm.phase === 'done' ? T('Status.closed') : vm.phase === 'draft' ? T('Status.draft') : T('Status.none');
    const me = vm.people.find((p) => p.you);
    const who = vm.role === 'gm' ? T('RoleGm') : me ? `${me.name} · ${T('Fixed')}` : T('RoleWatcher');
    return `<img class="lb-eagle" src="${EAGLE}" alt=""><div class="lb-title"><small>Dark Maledictum</small><h1>${esc(T('Title'))}</h1><p>${esc(vm.name || T('Subtitle'))}</p></div><div class="lb-right"><small class="${vm.phase === 'live' ? 'live' : ''}">${esc(status)}</small><p>${esc(who)}</p></div>`;
}

/** Head of the list: title and (GM) tools */
export function listHeadHtml(vm, T) {
    const tools = vm.role === 'gm' && vm.phase !== 'done'
        ? `<button type="button" class="lb-btn" data-act="tokens">+ ${esc(T('TokensShort'))}</button><button type="button" class="lb-btn" data-act="random" title="${esc(T('RandomLootTip'))}">⚄ ${esc(T('RandomShort'))}</button><button type="button" class="lb-btn" data-act="fund">+ Solar</button>`
        : `<small>${esc(T('Positions', { n: vm.count }))}</small>`;
    return `<h2>${esc(T('Loot'))}</h2><div class="lb-actions">${tools}</div>`;
}

export function emptyHtml(vm, T) {
    if (vm.role !== 'gm') return `<div class="lb-empty"><h2>${esc(T('NotOpenTitle'))}</h2><p>${esc(T('NotOpenYet'))}</p></div>`;
    return `<div class="lb-empty"><h2>${esc(T('EmptyTitle'))}</h2><p>${esc(T('EmptyText'))}</p><button type="button" class="lb-btn gold" data-act="tokens">${esc(T('AddFromTokens'))}</button></div>`;
}

export function asideHtml(vm, T, fx = {}) {
    const m = vm.money;
    const done = vm.phase === 'done';
    const people = vm.people.map((p) => `<div class="lb-person${p.active ? '' : ' away'}" data-actor="${esc(p.actorId)}">${seal(p)}<div><b>${esc(p.name)}</b>${p.you ? ` <small>${esc(T('You'))}</small>` : ''}<p>${esc(T(done ? 'Received' : 'MarkedCount', { n: done ? p.won : p.claimed }))}</p></div><strong>${done ? p.paid : p.solar} ☉</strong></div>`).join('');
    const bar = m.shares.map((s) => `<i style="background:${colour(s.color)};width:${m.total ? Math.min(100, (s.solar / m.total) * 100) : 0}%"></i>`).join('');
    const cash = vm.role === 'player' && vm.phase === 'live' ? `<div class="lb-cash"><input class="lb-input" type="number" min="0" step="1" max="${m.max}" data-money value="${m.mine}" aria-label="${esc(T('MyShare'))}"><button type="button" class="lb-btn" data-act="money">${esc(T('ChangeShare'))}</button></div><p>${esc(T('ShareMax', { max: m.max }))}</p>` : '';
    const box = done ? ''
        : `<div class="lb-box"><small class="${vm.phase === 'draft' ? '' : vm.conflicts ? 'bad' : 'ok'}">${esc(vm.phase === 'draft' ? T('OnlyGm') : vm.conflicts ? T('Conflicts', { n: vm.conflicts }) : T('NoConflicts'))}</small><p>${esc(vm.phase === 'draft' ? T('DraftNote') : vm.conflicts ? T(vm.role === 'gm' ? 'ConflictsGm' : 'ConflictsPlayer') : T('ReadyNote'))}</p></div>`;
    const wax = done ? `<div class="lb-wax${fx.closed ? ' stamp' : ''}"><span>${esc(T('Distributed'))}</span></div>` : '';
    return `${wax}<div class="lb-flex"><h2>${esc(T('Acolytes'))}</h2><small>${esc(T('ActiveCount', { n: vm.people.length }))}</small></div>${people || `<p>${esc(T('NoAcolytes'))}</p>`}<div class="lb-line"></div><small>${esc(T('Cash'))}</small><div class="lb-money"><b data-count="${m.rest}">${m.rest}</b><span> ${esc(T('OfFree', { total: m.total }))}</span></div><div class="lb-bar">${bar}</div><p>${esc(T(done ? 'SolarGiven' : 'SolarReserved', { n: m.taken }))}</p>${cash}<div class="lb-line"></div>${box}`;
}

export function footerHtml(vm, T) {
    const text = vm.role === 'gm' ? T('FooterGm') : vm.phase === 'done' ? T('FooterDone') : vm.role === 'player' ? T('FooterPlayer') : T('FooterWatcher');
    let acts = '';
    if (vm.role === 'gm') {
        if (vm.phase === 'draft') acts = `<button type="button" class="lb-btn" data-act="discard">${esc(T('Discard'))}</button><button type="button" class="lb-btn gold" data-act="open" ${vm.count || vm.money.total ? '' : 'disabled'}>${esc(T('OpenBoard'))}</button>`;
        else if (vm.phase === 'live') acts = `<button type="button" class="lb-btn" data-act="discard">${esc(T('Discard'))}</button><button type="button" class="lb-btn gold" data-act="review" ${vm.canClose ? '' : 'disabled'} title="${esc(vm.canClose ? '' : T('CloseDisputed'))}">${esc(T('CloseBoard'))}</button>`;
        else acts = `<button type="button" class="lb-btn gold" data-act="fresh">${esc(T('NewBoard'))}</button>`;
    } else if (vm.role === 'player') acts = `<button type="button" class="lb-btn" data-act="summary">${esc(T(vm.phase === 'done' ? 'Protocol' : 'MyLoot'))}</button>`;
    return `<p>${esc(text)}</p><div class="lb-actions">${acts}</div>`;
}

/** The window shell: the regions the window fills */
export const SHELL = '<div class="lb-main"><header class="lb-header" data-region="header"></header><div class="lb-panel"><section class="lb-left"><div class="lb-flex" data-region="listhead"></div><div class="lb-filters" data-region="filters"></div><div class="lb-list" data-region="list"></div></section><aside class="lb-aside" data-region="aside"></aside></div><footer class="lb-footer" data-region="footer"></footer></div>';

/** All five regions (HTML strings) for the current state */
export function regions(vm, T, fx = {}, collapsed = new Set(), view = {}) {
    const groups = vm.groups.length ? groupsHtml(vm, T, fx, collapsed, view) : '';
    const list = groups || (vm.groups.length ? `<div class="lb-empty"><p>${esc(T('Filter.None'))}</p></div>` : emptyHtml(vm, T));
    return { header: headerHtml(vm, T), listhead: listHeadHtml(vm, T), filters: vm.groups.length ? filterHtml(vm, T, view) : '', list, aside: asideHtml(vm, T, fx), footer: footerHtml(vm, T) };
}

/** Page for "there is no board": the GM can start one */
export function noBoardRegions(isGM, T) {
    const vm = { role: isGM ? 'gm' : 'watcher', phase: 'none', name: '', people: [] };
    const more = isGM ? `<p><input class="lb-input" data-name placeholder="${esc(T('BoardName'))}" maxlength="60"></p><button type="button" class="lb-btn gold" data-act="new">${esc(T('NewBoard'))}</button>` : '';
    return { header: headerHtml(vm, T), listhead: '', filters: '', list: `<div class="lb-empty"><h2>${esc(T('NoBoardTitle'))}</h2><p>${esc(T('NoBoard'))}</p>${more}</div>`, aside: '', footer: '' };
}

/* ------------------------------------ dialogs ------------------------------------ */

/** "Entscheiden": assign to a character, split, remove */
export function decideHtml(line, vm, T) {
    const st = lineState(line);
    const faces = vm.people.map((p) => `<button type="button" class="lb-pick${line.assignee === p.actorId ? ' on' : ''}" data-pick="${esc(p.actorId)}">${seal(p)}<span>${esc(p.name)}</span>${line.claims.includes(p.actorId) ? `<em>${esc(T('Wants'))}</em>` : ''}</button>`).join('');
    const assign = vm.phase === 'live' ? `<small>${esc(T('Assign'))}</small><div class="lb-picks">${faces}</div>${line.assignee ? `<p><button type="button" class="lb-btn" data-pick="">${esc(T('NoDecision'))}</button></p>` : ''}` : '';
    const split = line.qty > 1 ? `<p>${esc(T('SplitText', { name: line.name, n: line.qty }))}</p><div class="lb-cash"><input class="lb-input" type="number" name="qty" min="1" max="${line.qty - 1}" value="1"><button type="button" class="lb-btn" data-split>${esc(T('Split'))}</button></div>` : '';
    return `<div class="lb-dialog"><p>${esc(T(`Cat.${categoryKey(line)}`))} · ${line.qty} ${esc(T('Pieces'))}${st === 'disputed' ? ` · <span class="bad">${esc(T('Disputed'))}</span>` : ''}</p>${assign}${split}${line.data ? `<small>${esc(T('Condition.Set'))}</small><div class="lb-picks lb-cond-picks">${['intact', 'damaged', 'destroyed'].map((c) => `<button type="button" class="lb-pick${lineCondition(line) === c ? ' on' : ''}" data-cond="${c}"><span>${esc(T(c === 'intact' ? 'Condition.Intact' : `Condition.${c}`))}</span></button>`).join('')}</div>` : ''}${line.wear ? `<p><button type="button" class="lb-btn" data-unwear>${esc(T('Wear.Undo', { from: line.wear.from }))}</button></p>` : ''}<p><button type="button" class="lb-btn" data-remove>${esc(T('Remove'))}</button></p></div>`;
}

/** "Verteilung prüfen": who gets what */
export function reviewHtml(board, vm, T) {
    const rows = vm.people.map((p) => {
        const items = board.lines.filter((l) => winnerId(l) === p.actorId).map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${esc(l.name)}`);
        return `<div class="lb-review">${seal(p)}<div><b>${esc(p.name)} · ${p.solar} Solar</b><p>${items.length ? items.join(', ') : esc(T('NoItems'))}</p></div></div>`;
    }).join('');
    const left = board.lines.filter((l) => !winnerId(l)).length;
    return `<div class="lb-dialog">${rows}<p>${esc(T('Remaining', { solar: vm.money.rest, n: left }))}</p></div>`;
}

/** The own part (player) or the protocol of the closed board */
export function summaryHtml(board, vm, T) {
    const mine = board.lines.filter((l) => (l.delivered ? l.delivered.actorId === vm.myActorId : winnerId(l) === vm.myActorId));
    const dispute = board.lines.filter((l) => !l.delivered && !l.assignee && l.claims.length > 1 && l.claims.includes(vm.myActorId));
    return `<div class="lb-dialog"><p>${mine.length ? mine.map((l) => `${l.qty > 1 ? `${l.qty} × ` : ''}${esc(l.name)}`).join('<br>') : esc(T('NoItems'))}</p>${dispute.length ? `<p class="bad">◆ ${esc(T('DisputedBy', { names: dispute.map((l) => l.name).join(', ') }))}</p>` : ''}<p>Solar: ${vm.phase === 'done' ? vm.money.shares.find((s) => s.actorId === vm.myActorId)?.solar ?? 0 : vm.money.mine}</p></div>`;
}

/* ------------------------------ salvage overview (GM) ------------------------------ */

const zoneValue = (r) => (r.area ? 'area' : r.zone ?? '');

/** One table for all selected enemies: what killed them, where, how it is processed. One click when nothing needs a review. */
export function salvageHtml(rows, mode, T) {
    const opt = (v, label, cur) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
    const body = rows.map((r) => `<tr data-row="${esc(r.id)}" class="st-${r.status}"><td class="n">${esc(r.tokenName)}${r.processed ? ` <small>${esc(T('Salvage.Processed'))}</small>` : ''}${r.weaponName ? `<small>${esc(r.weaponName)}</small>` : ''}</td><td><select data-field="cause" aria-label="${esc(T('Condition.Cause'))}">${opt('', T('Cause.unknown'), r.cause ?? '')}${CAUSES.map((c) => opt(c, T(`Cause.${c}`), r.cause)).join('')}</select></td><td><select data-field="zone" aria-label="${esc(T('Condition.Zone'))}">${opt('', T('Zone.unknown'), zoneValue(r))}${opt('area', T('Zone.area'), zoneValue(r))}${ZONES.map((z) => opt(z, T(`Zone.${z}`), zoneValue(r))).join('')}</select></td><td class="c"><label title="${esc(T('Salvage.SkipTip'))}"><input type="checkbox" data-field="skip"${r.skip ? ' checked' : ''}> ${esc(T('Salvage.Skip'))}</label></td><td class="s"><span class="lb-status st-${r.status}">${esc(T(`Salvage.Status.${r.status}`))}</span></td></tr>`).join('');
    const modes = MODES.map((m) => `<label class="lb-mode"><input type="radio" name="mode" value="${m}"${mode === m ? ' checked' : ''}> <span>${esc(T(`Salvage.Mode.${m}`))}</span></label>`).join('');
    return `<div class="lb-dialog lb-salvage"><div class="lb-modes">${modes}</div><table class="lb-salvage-table"><thead><tr><th>${esc(T('Salvage.Enemy'))}</th><th>${esc(T('Condition.Cause'))}</th><th>${esc(T('Condition.Zone'))}</th><th></th><th>${esc(T('Salvage.Processing'))}</th></tr></thead><tbody>${body}</tbody></table><p class="lb-hint">${esc(T('Salvage.Hint'))}</p></div>`;
}

/** The cause dialog of a group already on the board (GM) */
export function causeHtml(meta, T) {
    const row = { id: 'x', tokenName: '', cause: meta?.cause ?? null, zone: meta?.zone ?? null, area: !!meta?.area, status: 'auto', skip: false };
    const opt = (v, label, cur) => `<option value="${esc(v)}"${String(cur ?? '') === String(v) ? ' selected' : ''}>${esc(label)}</option>`;
    return `<div class="lb-dialog"><p>${esc(T('Salvage.CauseText'))}</p><label class="lb-wearrow"><span>${esc(T('Condition.Cause'))}</span><select name="cause">${opt('', T('Cause.unknown'), row.cause ?? '')}${CAUSES.map((c) => opt(c, T(`Cause.${c}`), row.cause)).join('')}</select></label><label class="lb-wearrow"><span>${esc(T('Condition.Zone'))}</span><select name="zone">${opt('', T('Zone.unknown'), zoneValue(row))}${opt('area', T('Zone.area'), zoneValue(row))}${ZONES.map((z) => opt(z, T(`Zone.${z}`), zoneValue(row))).join('')}</select></label><p class="lb-hint">${esc(T('Salvage.RerollNote'))}</p></div>`;
}
