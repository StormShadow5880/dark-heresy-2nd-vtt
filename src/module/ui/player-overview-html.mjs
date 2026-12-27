/** Player overview: the HTML (pure, tested). Everything that comes from the characters is escaped. */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const bars = (rows, total, fmt = (n) => n) => (rows.length ? `<ul class="po-bars">${rows.map((r) => `<li><span>${esc(r.label ?? r.key)}</span><i style="width:${total > 0 ? Math.max(2, Math.round((r.amount / total) * 100)) : 0}%"></i><b>${esc(fmt(r.amount))}</b></li>`).join('')}</ul>` : '');

export function nav(party, ctx, T) {
    const tab = (id, label) => `<button type="button" data-tab="${id}" class="${ctx.tab === id ? 'on' : ''}">${esc(label)}</button>`;
    return `<div class="po-nav"><select data-pick aria-label="${esc(T('Who'))}"><option value="">${esc(T('Party'))}</option>${party.list.map((c) => `<option value="${esc(c.id)}" ${ctx.char === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
<span class="po-tabs">${tab('xp', T('Xp'))}${tab('solar', T('Solar'))}${tab('gear', T('Gear'))}</span>
<button type="button" data-copy title="${esc(T('CopyTip'))}"><i class="fa-regular fa-copy"></i> ${esc(T('Copy'))}</button></div>`;
}

function partyTable(party, ctx, T) {
    const t = party.totals;
    const head = {
        xp: [T('Total'), T('Used'), T('Free'), T('Unlogged')],
        solar: [T('Balance'), T('Earned'), T('Spent'), T('Start')],
        gear: [T('Items'), T('StartItems')],
    }[ctx.tab];
    const cells = (c) => ({
        xp: [c.xp.total, c.xp.used, c.xp.free, c.xp.unlogged || '–'],
        solar: [c.solar.balance, c.solar.earned, c.solar.spent, c.startSolar || '–'],
        gear: [c.itemCount, c.startItems || '–'],
    }[ctx.tab]);
    const foot = {
        xp: [t.total, t.used, t.total - t.used, ''],
        solar: [t.balance, t.earned, t.solarSpent, ''],
        gear: [party.list.reduce((n, c) => n + c.itemCount, 0), party.list.reduce((n, c) => n + c.startItems, 0)],
    }[ctx.tab];
    const by = ctx.tab === 'xp' ? bars(party.xpByCategory.map((r) => ({ ...r, label: ctx.category(r.key) })), t.spent) : ctx.tab === 'solar' ? bars(party.solarBySpend.map((r) => ({ ...r, label: T(`Spend.${r.key}`) })), t.solarSpent) : '';
    return `<table class="po-table po-numeric"><thead><tr><th>${esc(T('Character'))}</th>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead>
<tbody>${party.list.map((c) => `<tr><td><button type="button" class="po-link" data-char="${esc(c.id)}">${esc(c.name)}</button></td>${cells(c).map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody>
<tfoot><tr><th>${esc(T('Sum'))}</th>${foot.map((v) => `<th>${esc(v)}</th>`).join('')}</tr></tfoot></table>${by ? `<h3>${esc(ctx.tab === 'xp' ? T('XpBy') : T('SolarBy'))}</h3>${by}` : ''}`;
}

const when = (ctx, at) => (at ? esc(ctx.fmt(at)) : '–');

function xpChar(c, ctx, T) {
    const x = c.xp;
    return `<p class="po-sum"><b>${esc(x.used)}</b> / ${esc(x.total)} ${esc(T('XpUnit'))} · ${esc(T('Free'))}: <b>${esc(x.free)}</b>${x.awarded ? ` · ${esc(T('Awarded'))}: ${esc(x.awarded)}` : ''}</p>
${x.unlogged ? `<p class="po-warn"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(T('UnloggedHint', { n: x.unlogged }))}</p>` : ''}
<h3>${esc(T('XpBy'))}</h3>${bars(x.byCategory.map((r) => ({ ...r, label: ctx.category(r.key) })), x.spent) || `<p class="po-hint">${esc(T('Nothing'))}</p>`}
<h3>${esc(T('Purchases'))}</h3>${x.entries.length ? `<table class="po-table"><tbody>${x.entries.map((e) => `<tr><td>${when(ctx, e.at)}</td><td>${esc(ctx.category(e.category))}</td><td>${esc(e.label)}${e.note ? ` <small>${esc(e.note)}</small>` : ''}${e.override ? ` <small>(${esc(T('Override'))})</small>` : ''}</td><td class="num">${esc(e.cost)}</td></tr>`).join('')}</tbody></table>` : `<p class="po-hint">${esc(T('Nothing'))}</p>`}`;
}

function solarChar(c, ctx, T) {
    const s = c.solar;
    return `<p class="po-sum">${esc(T('Balance'))}: <b>${esc(s.balance)}</b> · ${esc(T('Earned'))}: ${esc(s.earned)} · ${esc(T('Spent'))}: ${esc(s.spent)}${s.received || s.sent ? ` · ${esc(T('Transfers'))}: +${esc(s.received)} / −${esc(s.sent)}` : ''}${c.startSolar ? ` · ${esc(T('Start'))}: ${esc(c.startSolar)}` : ''}</p>
${s.cut ? `<p class="po-warn"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(T('CutHint'))}</p>` : ''}
<h3>${esc(T('SolarBy'))}</h3>${bars(s.bySpend.map((r) => ({ ...r, label: T(`Spend.${r.key}`) })), s.spent) || `<p class="po-hint">${esc(T('Nothing'))}</p>`}
<h3>${esc(T('Bookings'))}</h3>${s.entries.length ? `<table class="po-table"><tbody>${s.entries.map((e) => `<tr><td>${when(ctx, e.at)}</td><td>${esc(T(`Kind.${e.kind}`))}</td><td>${esc(e.note)}${e.by ? ` <small>${esc(e.by)}</small>` : ''}</td><td class="num">${e.kind === 'earn' || e.kind === 'in' ? '+' : '−'}${esc(e.amount)}</td></tr>`).join('')}</tbody></table>` : `<p class="po-hint">${esc(T('Nothing'))}</p>`}`;
}

function gearChar(c, ctx, T) {
    return `<p class="po-sum">${esc(T('Items'))}: <b>${esc(c.itemCount)}</b> · ${esc(T('StartItems'))}: ${esc(c.startItems)}</p><p class="po-hint">${esc(T('StartHint'))}</p>
${c.gear.map((g) => `<h3>${esc(ctx.typeName(g.type))} <small>${esc(g.count)}</small></h3><ul class="po-items">${g.names.map((n) => `<li>${n.qty > 1 ? `${esc(n.qty)}× ` : ''}${esc(n.name)}${n.start ? ` <span class="po-chip">${esc(T('StartMark'))}</span>` : ''}</li>`).join('')}</ul>`).join('') || `<p class="po-hint">${esc(T('Nothing'))}</p>`}`;
}

export function bodyHtml(party, ctx, T) {
    if (!party.list.length) return `<p class="po-hint">${esc(T('NoCharacters'))}</p>`;
    const one = party.list.find((c) => c.id === ctx.char);
    if (!one) return partyTable(party, ctx, T);
    return { xp: xpChar, solar: solarChar, gear: gearChar }[ctx.tab](one, ctx, T);
}

export const regions = (party, ctx, T) => ({ nav: nav(party, ctx, T), body: bodyHtml(party, ctx, T) });
