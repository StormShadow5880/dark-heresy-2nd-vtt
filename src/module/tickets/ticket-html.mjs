/**
 * Tickets: the HTML of the window as pure functions (no Foundry). `T(key, params)` = DH2.Tickets.* ; ctx = { me: { userId, isGM }, fmt(ts), userName(id),
 * users: [{ id, name }] (for the assignment), filter, seen, selected (ticket id), mode: 'view' | 'new' | 'edit', editComment (event id), labels: [used labels] }
 */
import { STATUSES, TYPES, PRIORITIES, isClosed } from '../rules/tickets/store.mjs';
import { isUnread, counts } from '../rules/tickets/view.mjs';

const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const TYPE_ICON = { bug: 'fa-bug', question: 'fa-circle-question', wish: 'fa-star', task: 'fa-list-check' };

/** Plain text to safe HTML: line breaks, **bold**, `code`, and #12 as a link to another ticket */
export function richText(text) {
    return esc(text).replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])#(\d{1,5})\b/g, '$1<a class="tk-ref" data-act="goto" data-id="$2">#$2</a>').replace(/\n/g, '<br>');
}

const options = (list, current, label) => list.map((v) => `<option value="${esc(v)}" ${v === current ? 'selected' : ''}>${esc(label(v))}</option>`).join('');

/** Bar: counters, scope chips, filters, search, new ticket */
export function barHtml(state, ctx, T) {
    const c = counts(state, ctx.me, ctx.seen);
    const f = ctx.filter;
    const chip = (scope, label, n) => `<button type="button" class="tk-chip ${f.scope === scope ? 'on' : ''}" data-act="scope" data-scope="${scope}">${esc(label)}${n ? ` <em>${n}</em>` : ''}</button>`;
    return `<div class="tk-scopes">${chip('mine', T('Scope.mine'), c.mine)}${chip('all', T('Scope.all'), c.open)}${chip('unread', T('Scope.unread'), c.unread)}</div>
<div class="tk-filters"><input class="tk-input" type="search" data-filter="q" value="${esc(f.q ?? '')}" placeholder="${esc(T('Search'))}" aria-label="${esc(T('Search'))}">
<select class="tk-input" data-filter="status"><option value="active" ${f.status === 'active' ? 'selected' : ''}>${esc(T('Filter.active'))}</option><option value="closed" ${f.status === 'closed' ? 'selected' : ''}>${esc(T('Filter.closed'))}</option><option value="any" ${f.status === 'any' ? 'selected' : ''}>${esc(T('Filter.any'))}</option>${STATUSES.map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${esc(T(`Status.${s}`))}</option>`).join('')}</select>
<select class="tk-input" data-filter="type"><option value="">${esc(T('Filter.allTypes'))}</option>${options(TYPES, f.type, (v) => T(`Type.${v}`))}</select>
<select class="tk-input" data-filter="label"><option value="">${esc(T('Filter.allLabels'))}</option>${options(ctx.labels ?? [], f.label, (v) => v)}</select>
${ctx.me.isGM ? `<label class="tk-check"><input type="checkbox" data-filter="archived" ${f.archived ? 'checked' : ''}> ${esc(T('Archive'))}</label>` : ''}</div>`;
}

export function listHtml(tickets, ctx, T) {
    if (!tickets.length) return `<div class="tk-empty"><p>${esc(T(ctx.filter.scope === 'mine' ? 'EmptyMine' : 'EmptyList'))}</p></div>`;
    return tickets.map((t) => {
        const unread = isUnread(t, ctx.seen, ctx.me.userId);
        const comments = t.events.filter((e) => e.kind === 'comment').length;
        return `<button type="button" class="tk-row st-${t.status} ${ctx.selected === t.id ? 'is-sel' : ''} ${unread ? 'is-unread' : ''}" data-act="select" data-id="${t.id}" data-key="${t.id}">
<i class="fa-solid ${TYPE_ICON[t.type] ?? 'fa-ticket'} tk-ico" title="${esc(T(`Type.${t.type}`))}"></i>
<span class="tk-main"><b>${esc(t.title)}</b><small>#${t.id} · ${esc(t.author?.name ?? '?')} · ${esc(ctx.fmt(t.updatedAt))}</small>${t.labels.length ? `<span class="tk-labels">${t.labels.map((l) => `<span>${esc(l)}</span>`).join('')}</span>` : ''}</span>
<span class="tk-side"><span class="tk-pill st-${t.status}">${esc(T(`Status.${t.status}`))}</span>${t.priority === 'high' ? `<span class="tk-high" title="${esc(T('Prio.high'))}">▲</span>` : ''}${comments ? `<span class="tk-count"><i class="fa-regular fa-comment"></i> ${comments}</span>` : ''}${t.assignee ? `<span class="tk-who" title="${esc(ctx.userName(t.assignee))}">${esc(String(ctx.userName(t.assignee)).charAt(0).toUpperCase())}</span>` : ''}</span></button>`;
    }).join('');
}

function eventHtml(t, e, ctx, T) {
    const by = esc(e.by?.name ?? '?');
    const when = esc(ctx.fmt(e.at));
    const val = (field, v) => (field === 'status' ? T(`Status.${v}`) : field === 'type' ? T(`Type.${v}`) : field === 'priority' ? T(`Prio.${v}`) : field === 'assignee' ? (v ? ctx.userName(v) : T('Nobody')) : field === 'archived' ? T(v === 'true' ? 'Archived' : 'Restored') : v || '–');
    if (e.kind === 'created') return `<li class="tk-ev"><span>${by} ${esc(T('Event.created'))}</span><time>${when}</time></li>`;
    if (e.kind === 'edit') return `<li class="tk-ev"><span>${by} ${esc(T(e.field === 'title' ? 'Event.title' : 'Event.body'))}</span><time>${when}</time></li>`;
    if (e.kind === 'change') return `<li class="tk-ev"><span>${by}: ${esc(T(`Event.${e.field}`))} ${e.field === 'archived' ? `<b>${esc(val(e.field, e.to))}</b>` : `${esc(val(e.field, e.from))} → <b>${esc(val(e.field, e.to))}</b>`}</span><time>${when}</time></li>`;
    const mine = e.by?.id === ctx.me.userId || ctx.me.isGM;
    if (ctx.editComment === e.id) return `<li class="tk-comment"><textarea class="tk-input" data-draft="edit-${esc(e.id)}" rows="3">${esc(e.text)}</textarea><div class="tk-actions"><button type="button" class="tk-btn gold" data-act="savec" data-event="${esc(e.id)}">${esc(T('Save'))}</button><button type="button" class="tk-btn" data-act="cancelc">${esc(T('Cancel'))}</button></div></li>`;
    return `<li class="tk-comment"><div class="tk-chead"><b>${by}</b><time>${when}${e.edited ? ` · ${esc(T('Edited'))}` : ''}</time>${mine ? `<span class="tk-cact"><button type="button" class="tk-link" data-act="editc" data-event="${esc(e.id)}" title="${esc(T('Edit'))}"><i class="fa-solid fa-pen"></i> ${esc(T('Edit'))}</button><button type="button" class="tk-link" data-act="delc" data-event="${esc(e.id)}" title="${esc(T('Delete'))}"><i class="fa-solid fa-trash"></i> ${esc(T('Delete'))}</button></span>` : ''}</div><div class="tk-text">${richText(e.text)}</div></li>`;
}

/** The form for a new ticket or the edit of one */
export function formHtml(t, ctx, T) {
    const isNew = !t;
    const gm = ctx.me.isGM;
    const v = t ?? { title: '', body: '', type: 'bug', priority: 'normal', labels: [], assignee: null };
    return `<form class="tk-form" data-form="${isNew ? 'new' : 'edit'}"><h2>${esc(T(isNew ? 'NewTitle' : 'EditTitle'))}</h2>
<label>${esc(T('Field.title'))}<input class="tk-input" name="title" maxlength="120" value="${esc(v.title)}" data-draft="f-title" required></label>
<div class="tk-grid"><label>${esc(T('Field.type'))}<select class="tk-input" name="type">${options(TYPES, v.type, (x) => T(`Type.${x}`))}</select></label>
${gm ? `<label>${esc(T('Field.priority'))}<select class="tk-input" name="priority">${options(PRIORITIES, v.priority, (x) => T(`Prio.${x}`))}</select></label>
<label>${esc(T('Field.assignee'))}<select class="tk-input" name="assignee"><option value="">${esc(T('Nobody'))}</option>${(ctx.users ?? []).map((u) => `<option value="${esc(u.id)}" ${u.id === v.assignee ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select></label>` : ''}</div>
<label>${esc(T('Field.labels'))}<input class="tk-input" name="labels" list="tk-labels" value="${esc(v.labels.join(', '))}" placeholder="${esc(T('LabelsHint'))}" data-draft="f-labels"><datalist id="tk-labels">${(ctx.labels ?? []).map((l) => `<option value="${esc(l)}">`).join('')}</datalist></label>
<label>${esc(T('Field.body'))}<textarea class="tk-input" name="body" rows="9" data-draft="f-body" placeholder="${esc(T(isNew ? 'BodyHint' : 'Field.body'))}">${esc(v.body)}</textarea></label>
${isNew ? `<p class="tk-hint"><i class="fa-solid fa-paperclip"></i> ${esc(T('ContextHint'))}</p>` : ''}
<div class="tk-actions"><button type="submit" class="tk-btn gold" data-act="save">${esc(T('Save'))}</button><button type="button" class="tk-btn" data-act="cancel">${esc(T('Cancel'))}</button></div></form>`;
}

export function detailHtml(t, ctx, T) {
    if (!t) return `<div class="tk-empty big"><i class="fa-solid fa-ticket"></i><h2>${esc(T('NoSelectionTitle'))}</h2><p>${esc(T('NoSelection'))}</p><button type="button" class="tk-btn gold" data-act="new">${esc(T('New'))}</button></div>`;
    const me = ctx.me;
    const author = t.author?.id === me.userId;
    const canEdit = me.isGM || author;
    const watching = t.watchers.includes(me.userId);
    const statusButtons = me.isGM
        ? STATUSES.map((s) => `<button type="button" class="tk-btn st-${s} ${t.status === s ? 'on' : ''}" data-act="status" data-status="${s}">${esc(T(`Status.${s}`))}</button>`).join('')
        : author ? `<button type="button" class="tk-btn ${isClosed(t) ? '' : 'gold'}" data-act="status" data-status="${isClosed(t) ? 'open' : 'done'}">${esc(T(isClosed(t) ? 'Reopen' : 'MarkDone'))}</button>` : '';
    const answered = t.events.some((e) => e.kind === 'comment' && e.by?.id !== me.userId) || !!t.assignee || t.status !== 'open';
    const gmActs = (me.isGM ? `<button type="button" class="tk-btn" data-act="${t.archived ? 'unarchive' : 'archive'}">${esc(T(t.archived ? 'Restore' : 'ArchiveIt'))}</button>` : '')
        + (me.isGM || (author && !answered) ? `<button type="button" class="tk-btn" data-act="deleteTicket" title="${esc(T('DeleteTicketTip'))}"><i class="fa-solid fa-trash"></i> ${esc(T('DeleteTicket'))}</button>` : '');
    const assignee = me.isGM
        ? `<select class="tk-input" data-set="assignee"><option value="">${esc(T('Nobody'))}</option>${(ctx.users ?? []).map((u) => `<option value="${esc(u.id)}" ${u.id === t.assignee ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}</select>`
        : esc(t.assignee ? ctx.userName(t.assignee) : T('Nobody'));
    const prio = me.isGM ? `<select class="tk-input" data-set="priority">${options(PRIORITIES, t.priority, (x) => T(`Prio.${x}`))}</select>` : esc(T(`Prio.${t.priority}`));
    return `<article class="tk-detail${t.archived ? ' is-archived' : ''}"><header><div><small>#${t.id} · <i class="fa-solid ${TYPE_ICON[t.type]}"></i> ${esc(T(`Type.${t.type}`))}</small><h2>${esc(t.title)}</h2></div><span class="tk-pill st-${t.status}">${esc(T(`Status.${t.status}`))}</span></header>
<div class="tk-actions top">${canEdit ? `<button type="button" class="tk-btn" data-act="edit">${esc(T('Edit'))}</button>` : ''}<button type="button" class="tk-btn ${watching ? 'on' : ''}" data-act="${watching ? 'unwatch' : 'watch'}" title="${esc(T('WatchTip'))}"><i class="fa-regular fa-eye${watching ? '' : '-slash'}"></i> ${esc(T(watching ? 'Watching' : 'Watch'))}</button>${gmActs}</div>
${statusButtons ? `<div class="tk-actions status">${statusButtons}</div>` : ''}
<dl class="tk-meta"><div><dt>${esc(T('Field.assignee'))}</dt><dd>${assignee}</dd></div><div><dt>${esc(T('Field.priority'))}</dt><dd>${prio}</dd></div><div><dt>${esc(T('Author'))}</dt><dd>${esc(t.author?.name ?? '?')}</dd></div><div><dt>${esc(T('Created'))}</dt><dd>${esc(ctx.fmt(t.createdAt))}</dd></div></dl>
${t.labels.length ? `<div class="tk-labels big">${t.labels.map((l) => `<span>${esc(l)}</span>`).join('')}</div>` : ''}
<div class="tk-body">${t.body ? richText(t.body) : `<p class="tk-hint">${esc(T('NoBody'))}</p>`}</div>
${t.context ? `<details class="tk-context"><summary>${esc(T('Context'))}</summary><pre>${esc(t.context)}</pre></details>` : ''}
${(() => { const comments = t.events.filter((e) => e.kind === 'comment'); const others = t.events.filter((e) => e.kind !== 'comment'); return `<h3>${esc(T('Comments'))}</h3><ul class="tk-timeline">${comments.map((e) => eventHtml(t, e, ctx, T)).join('')}${(ctx.pending ?? []).filter((w) => w.op === 'comment' && Number(w.args?.id) === t.id).map((w) => `<li class="tk-comment is-pending"><div class="tk-chead"><b>${esc(ctx.userName(w.userId))}</b><time>${esc(ctx.fmt(w.at))} · <i class="fa-regular fa-hourglass-half"></i> ${esc(T('Pending.waiting'))}</time><span class="tk-cact"><button type="button" class="tk-link" data-act="withdraw" data-op="${esc(w.opId)}">${esc(T('Pending.withdraw'))}</button></span></div><p>${richText(w.args?.text)}</p></li>`).join('')}</ul>
<details class="tk-history" data-keep="history" ${ctx.historyOpen ? 'open' : ''}><summary>${esc(T('History'))} <em>${others.length}</em></summary><ul class="tk-timeline">${others.map((e) => eventHtml(t, e, ctx, T)).join('')}</ul></details>`; })()}
<div class="tk-reply"><textarea class="tk-input" data-draft="comment" rows="3" placeholder="${esc(T('CommentHint'))}"></textarea><div class="tk-actions"><button type="button" class="tk-btn gold" data-act="comment">${esc(T('Comment'))}</button><small>${esc(T('CtrlEnter'))}</small></div></div></article>`;
}

export const SHELL = '<div class="tk-main"><header class="tk-header" data-region="header"></header><div class="tk-panel"><section class="tk-left"><div class="tk-bar" data-region="bar"></div><div class="tk-list" data-region="list"></div></section><section class="tk-right" data-region="detail"></section></div></div>';

/** Entries that wait for a GM: shown at the top so that nobody has to wonder (with the time, and a way to take them back) */
export function pendingHtml(ctx, T) {
    const list = ctx.pending ?? [];
    if (!list.length) return '';
    const label = (w) => (w.op === 'create' ? T('Pending.create', { title: String(w.args?.title ?? '') }) : w.op === 'comment' ? T('Pending.comment', { id: w.args?.id }) : T('Pending.other', { id: w.args?.id ?? '–' }));
    return `<div class="tk-pending" role="status"><b><i class="fa-regular fa-hourglass-half"></i> ${esc(T('Pending.title', { n: list.length }))}</b><small>${esc(T('Pending.hint'))}</small>
<ul>${list.map((w) => `<li>${esc(label(w))} <time>${esc(ctx.fmt(w.at))}</time> <button type="button" class="tk-link" data-act="withdraw" data-op="${esc(w.opId)}">${esc(T('Pending.withdraw'))}</button></li>`).join('')}</ul></div>`;
}

export function headerHtml(state, ctx, T) {
    const c = counts(state, ctx.me, ctx.seen);
    return `<div class="tk-title"><i class="fa-solid fa-ticket"></i><div><h1>${esc(T('Title'))}</h1><p>${esc(T('Counts', { open: c.open, all: c.all }))}</p></div></div><button type="button" class="tk-btn gold" data-act="new"><i class="fa-solid fa-plus"></i> ${esc(T('New'))}</button>${pendingHtml(ctx, T)}`;
}

/** The five regions for the current state */
export function regions(state, tickets, ctx, T) {
    const t = ctx.selected ? state.tickets.find((x) => x.id === ctx.selected) : null;
    const detail = ctx.mode === 'new' ? formHtml(null, ctx, T) : ctx.mode === 'edit' && t ? formHtml(t, ctx, T) : detailHtml(t, ctx, T);
    return { header: headerHtml(state, ctx, T), bar: barHtml(state, ctx, T), list: listHtml(tickets, ctx, T), detail };
}
