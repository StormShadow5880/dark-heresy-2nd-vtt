/** GM dashboard: the HTML of the inbox (pure, tested). Everything that comes from players is escaped. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ACTION = { approve: ['Approve', 'fa-check', 'gold'], reject: ['Reject', 'fa-xmark', ''], open: ['Open', 'fa-arrow-up-right-from-square', ''], booked: ['Booked', 'fa-check', ''], notBooked: ['NotBooked', 'fa-rotate-left', ''] };

export function viewNav(inbox, ctx, T) {
    const tab = (id, label, n) => `<button type="button" data-view="${id}" class="${ctx.view === id ? 'on' : ''}">${esc(label)}${n ? ` <span class="gd-badge">${esc(n)}</span>` : ''}</button>`;
    return `<div class="gd-views">${tab('inbox', T('Inbox'), inbox.total)}${tab('players', T('Players'), 0)}
<span class="gd-links">${['Party', 'Market', 'Tickets', 'Manufactorum'].map((k) => `<button type="button" data-link="${k.toLowerCase()}">${esc(T(`LinkTo.${k}`))}</button>`).join('')}</span></div>`;
}

function rowHtml(i, ctx, T) {
    const kind = T(`Kind.${i.kind}`);
    const when = i.at ? esc(T('Waiting', { when: ctx.ago(i.at) })) : '';
    let title = i.title;
    let detail = i.detail;
    if (i.kind === 'order') detail = T(`Status.${i.status}`);
    if (i.kind === 'ticket') { title = T('TicketsLine', { open: i.open, unread: i.unread }); detail = ''; }
    const extra = i.kind === 'xp' ? `<label class="gd-amount">${esc(T('Amount'))} <input type="number" min="1" step="1" value="${esc(i.amount)}" data-amount="${esc(i.id)}"></label>` : '';
    const buttons = i.busy ? `<small>${esc(T('ElitePending'))}</small>` : i.actions.map((a) => { const [label, icon, cls] = ACTION[a]; return `<button type="button" class="${cls}" data-do="${a}" data-id="${esc(i.id)}"><i class="fa-solid ${icon}"></i> ${esc(T(label))}</button>`; }).join('');
    return `<li class="gd-item${i.urgent ? ' is-urgent' : ''}" data-kind="${i.kind}"><span class="gd-kind">${esc(kind)}</span>
<div class="gd-main"><b>${esc(title)}</b>${i.who ? ` <span>· ${esc(i.who)}</span>` : ''}${i.by && i.by !== i.who ? ` <small>(${esc(T('By', { who: i.by }))})</small>` : ''}
${detail ? `<p>${esc(detail)}</p>` : ''}${when ? `<small>${when}</small>` : ''}</div><div class="gd-act">${extra}${buttons}</div></li>`;
}

export function inboxHtml(inbox, ctx, T) {
    if (!inbox.list.length) return `<p class="po-hint gd-empty"><i class="fa-solid fa-circle-check"></i> ${esc(T('Empty'))}</p>`;
    return `<ul class="gd-list">${inbox.list.map((i) => rowHtml(i, ctx, T)).join('')}</ul>`;
}
