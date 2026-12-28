/**
 * Manufactorum 2.0: the market administration of the GM (clock -> trade -> "Market administration", and from the Manufactorum).
 * Tabs: overview, orders, special requests, conflicts, transactions, settings. A GM window only; players cannot open it.
 * Opening it only reads and checks; nothing is booked until the GM presses a button (no automatic debit, no pop-ups).
 */
import { tr } from '../i18n.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { heroHtml } from '../ui/imperial.mjs';
import { marketState, onMarketChanged, revokeTradeException, setTradeMode, grantTradeException } from './location-store.mjs';
import { modeFor } from './trade-service.mjs';
import * as OS from './orders-service.mjs';
import { readJournal, pruneJournal, resolveManual } from './journal-service.mjs';
import { approveAcquisition, declineAcquisition, storedRequests } from './acquisition-service.mjs';
import { pendingCount } from '../rules/market/acquisition.mjs';
import { MODES } from '../rules/market/trade-mode.mjs';
import { FINAL, OPEN } from '../rules/market/orders.mjs';
import { unfinished } from '../rules/market/txn-journal.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const num = (n) => (Number.isFinite(n) ? new Intl.NumberFormat(game.i18n?.lang || 'en').format(n) : '–');
const TABS = ['overview', 'orders', 'requests', 'conflicts', 'merchants', 'txns', 'settings'];


export class MarketAdmin extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-market-admin', classes: ['dh-ui', 'dh-dialog', 'dh-imperial'], position: { width: 980, height: 640 }, window: { title: 'DH2.Market.Admin.Title', resizable: true } };
    #tab = 'overview';
    #open = new Set();
    #unhook = null;
    #unorders = null;
    #busy = false;

    static open(tab = null) {
        if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
        const w = foundry.applications.instances.get(MarketAdmin.DEFAULT_OPTIONS.id) ?? new MarketAdmin();
        if (tab && TABS.includes(tab)) w.#tab = tab;
        return w.render({ force: true });
    }

    async _renderHTML() {
        const nav = TABS.map((t) => `<button type="button" data-tab="${t}" class="${t === this.#tab ? 'is-on' : ''}">${esc(T(`Admin.Tab.${t}`))}${this.#badge(t)}</button>`).join('');
        const body = await ({ overview: () => this.#overview(), orders: () => this.#orders(), requests: () => this.#requests(), conflicts: () => this.#conflicts(), merchants: () => this.#merchants(), txns: () => this.#txns(), settings: () => this.#settings() })[this.#tab]();
        return `<div class="imp-wrap">${heroHtml({ title: T('Admin.Title') })}<div class="dh-adm"><nav>${nav}</nav><section>${body}</section></div></div>`;
    }

    #badge(tab) {
        const n = { orders: OS.allOrders().filter((o) => OPEN.has(o.record.status)).length, requests: pendingCount(storedRequests()), conflicts: OS.allOrders().filter((o) => o.record.status === 'conflict').length, txns: unfinished(readJournal()).length }[tab];
        return n ? ` <span class="chip ${tab === 'conflicts' || tab === 'txns' ? 'bad' : 'ok'}">${n}</span>` : '';
    }

    /* ------------------------------ tabs ------------------------------ */

    async #overview() {
        const state = marketState();
        const mode = state.activeId ? (state.trade?.mode ?? 'closed') : 'closed';
        const all = OS.allOrders();
        const count = (s) => all.filter((o) => o.record.status === s).length;
        const ex = (state.trade?.exceptions ?? []).map((x) => `<tr><td>${esc(game.actors.get(x.actorId)?.name ?? x.actorId)}</td><td>${esc(T(`TradeMode.${x.mode}`))}</td><td><button type="button" data-revoke="${esc(x.id)}">${esc(T('Admin.Revoke'))}</button></td></tr>`).join('');
        const actors = game.actors.filter((a) => a.type === 'acolyte').map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join('');
        return `<h3>${esc(T('Admin.Tab.overview'))}</h3>
          <p>${esc(T('Admin.Place'))}: <b>${esc(state.locations[state.activeId]?.name ?? T('None'))}</b> · ${esc(T('Admin.Mode'))}:
            <select data-mode>${MODES.map((m) => `<option value="${m}" ${m === mode ? 'selected' : ''}>${esc(T(`TradeMode.${m}`))}</option>`).join('')}</select>
            <small>${esc(T('Admin.Effective'))}: ${esc(T(`TradeMode.${modeFor()}`))}</small></p>
          <table><tr><th>${esc(T('Admin.Open'))}</th><th>${esc(T('Orders.Status.approval'))}</th><th>${esc(T('Orders.Status.conflict'))}</th><th>${esc(T('Orders.Status.priceChanged'))}</th><th>${esc(T('Admin.Txn'))}</th></tr>
            <tr><td>${count('open')}</td><td>${count('approval')}</td><td>${count('conflict')}</td><td>${count('priceChanged')}</td><td>${unfinished(readJournal()).length}</td></tr></table>
          <h3 style="margin-top:12px">${esc(T('Admin.Exceptions'))}</h3><small>${esc(T('Admin.ExceptionsHint'))}</small>
          <table>${ex || `<tr><td><small>${esc(T('Admin.NoExceptions'))}</small></td></tr>`}</table>
          <div class="bar"><select data-exc-actor>${actors}</select><select data-exc-mode><option value="orders">${esc(T('TradeMode.orders'))}</option><option value="open">${esc(T('TradeMode.open'))}</option></select><button type="button" data-act="grant" ${state.activeId ? '' : 'disabled'}>${esc(T('Admin.Grant'))}</button></div>`;
    }

    #orderRow(o) {
        const r = o.request;
        const rec = o.record;
        const st = rec.status;
        const open = this.#open.has(r.orderId);
        const reasons = (rec.reasons ?? []).map((x) => T(`Orders.Reason.${x}`)).join(', ');
        const acts = FINAL.has(st) ? '' : [
            `<button type="button" data-order="check" data-id="${r.orderId}">${esc(T('Admin.Check'))}</button>`,
            st === 'approval' ? `<button type="button" class="gold" data-order="approve" data-id="${r.orderId}">${esc(T('Admin.Approve'))}</button>` : '',
            st === 'requisition' ? `<button type="button" class="gold" data-order="approve" data-id="${r.orderId}" title="${esc(T('Admin.ReleaseCheckTip'))}">${esc(T('Admin.ReleaseCheck'))}</button>` : '',
            ['open', 'conflict'].includes(st) ? `<button type="button" class="gold" data-order="run" data-id="${r.orderId}">${esc(T('Admin.Run'))}</button>` : '',
            `<button type="button" data-order="price" data-id="${r.orderId}">${esc(T('Admin.AdjustPrice'))}</button>`,
            `<button type="button" data-order="reject" data-id="${r.orderId}">${esc(T('Admin.Reject'))}</button>`,
        ].join(' ');
        const detail = open ? `<tr class="detail"><td colspan="7"><table>
            <tr><td>${esc(T('Admin.Item'))}</td><td>${esc(r.name)} <small>${esc(r.itemUuid)}</small></td></tr>
            <tr><td>${esc(T('Quality.Col.Quality'))}</td><td>${esc(T(`Quality.${r.quality}`))}</td></tr>
            <tr><td>${esc(T('Admin.Quoted'))}</td><td>${num(r.quotedPrice)} × ${r.quantity}</td></tr>
            <tr><td>${esc(T('Admin.Current'))}</td><td>${num(rec.unit)} × ${r.quantity} = <b>${num(rec.total)}</b></td></tr>
            <tr><td>${esc(T('Admin.Solar'))}</td><td>${num(Number(o.actor.system?.solar) || 0)}</td></tr>
            <tr><td>${esc(T('Admin.Market'))}</td><td>${esc(r.marketId ?? '–')} / ${esc(r.marketGeneration ?? '–')}</td></tr>
            ${rec.rejectReason ? `<tr><td>${esc(T('Admin.Reason'))}</td><td>${esc(rec.rejectReason)}</td></tr>` : ''}
            ${rec.offer ? `<tr><td>${esc(T('Admin.Offer'))}</td><td>${num(rec.offer)}</td></tr>` : ''}</table></td></tr>` : '';
        return `<tr><td><button type="button" data-expand="${r.orderId}">${open ? '▾' : '▸'}</button></td><td>${esc(o.actor.name)}</td><td>${esc(r.name)} ×${r.quantity}</td><td>${esc(T(`Quality.${r.quality}`))}</td>
            <td><span class="chip ${st === 'conflict' ? 'bad' : st === 'delivered' ? 'ok' : ''}">${esc(T(`Orders.Status.${st}`))}</span>${reasons ? `<br><small>${esc(reasons)}</small>` : ''}${st === 'requisition' ? `<br><small>${esc(T('Admin.RequisitionHint'))}</small>` : ''}</td><td>${num(rec.total)}</td><td>${acts}</td></tr>${detail}`;
    }

    async #orders() {
        const list = OS.allOrders().filter((o) => OPEN.has(o.record.status) || o.record.status === 'review');
        const done = OS.allOrders().filter((o) => FINAL.has(o.record.status)).sort((a, b) => (b.record.finishedAt ?? 0) - (a.record.finishedAt ?? 0)).slice(0, 15);
        // both tables share the same columns (fixed widths in the stylesheet), so the finished ones line up with the open ones
        const head = `<tr><th></th><th>${esc(T('Admin.Character'))}</th><th>${esc(T('Admin.Item'))}</th><th>${esc(T('Quality.Col.Quality'))}</th><th>${esc(T('Admin.Status'))}</th><th>${esc(T('Admin.Total'))}</th><th></th></tr>`;
        return `<div class="bar"><button type="button" data-bulk="check">${esc(T('Admin.CheckAll'))}</button><button type="button" class="gold" data-bulk="run">${esc(T('Admin.RunAll'))}</button></div>
          <table class="adm-orders">${head}${list.map((o) => this.#orderRow(o)).join('') || `<tr><td colspan="7"><small>${esc(T('Admin.NoOrders'))}</small></td></tr>`}</table>
          <h3 style="margin-top:12px">${esc(T('Admin.Finished'))}</h3><table class="adm-orders">${head}${done.map((o) => this.#orderRow(o)).join('') || `<tr><td colspan="7"><small>${esc(T('Admin.NoOrders'))}</small></td></tr>`}</table>`;
    }

    async #requests() {
        const reqs = Object.values(storedRequests().records ?? {}).filter((r) => r.status === 'pending');
        const rows = reqs.map((r) => `<tr><td>${esc(game.actors.get(r.actorId)?.name ?? r.actorId)}</td><td>${esc(r.name ?? r.itemUuid)}</td><td><button type="button" class="gold" data-acq="approve" data-id="${r.id}">${esc(T('Admin.Approve'))}</button> <button type="button" data-acq="decline" data-id="${r.id}">${esc(T('Admin.Reject'))}</button></td></tr>`).join('');
        return `<h3>${esc(T('Admin.Tab.requests'))}</h3><small>${esc(T('Admin.RequestsHint'))}</small><table>${rows || `<tr><td><small>${esc(T('Admin.NoRequests'))}</small></td></tr>`}</table>`;
    }

    async #conflicts() {
        const all = OS.allOrders().filter((o) => o.record.status === 'conflict');
        const groups = new Map();
        for (const o of all) {
            const key = (o.record.reasons ?? []).includes('stockCompetition') ? `${o.request.itemUuid}|${o.request.quality}` : `single|${o.request.orderId}`;
            groups.set(key, [...(groups.get(key) ?? []), o]);
        }
        const rows = [...groups.values()].map((g) => `<tr><td>${g.map((o) => `${esc(o.actor.name)}: ${esc(o.request.name)} ×${o.request.quantity} <small>(${esc((o.record.reasons ?? []).map((x) => T(`Orders.Reason.${x}`)).join(', '))})</small>`).join('<br>')}</td>
            <td>${g.map((o) => `<button type="button" class="gold" data-assign="${o.request.orderId}" data-others="${g.map((x) => x.request.orderId).join(',')}">${esc(T('Admin.Assign', { name: o.actor.name }))}</button>`).join(' ')}
            <button type="button" data-reject-group="${g.map((x) => x.request.orderId).join(',')}">${esc(T('Admin.RejectAll'))}</button></td></tr>`).join('');
        return `<h3>${esc(T('Admin.Tab.conflicts'))}</h3><small>${esc(T('Admin.ConflictsHint'))}</small><table>${rows || `<tr><td><small>${esc(T('Admin.NoConflicts'))}</small></td></tr>`}</table>`;
    }

    async #merchants() {
        const m = await import('./merchant-admin.mjs');
        return m.merchantTab();
    }

    async #txns() {
        const list = Object.values(readJournal()).sort((a, b) => b.startedAt - a.startedAt).slice(0, 60);
        const rows = list.map((r) => `<tr><td>${esc(new Date(r.startedAt).toLocaleString())}</td><td>${esc(game.actors.get(r.actorId)?.name ?? r.actorId)}</td><td>${num(r.total)}</td>
            <td><span class="chip ${r.state === 'manualReview' ? 'bad' : r.state === 'committed' ? 'ok' : ''}">${esc(T(`Txn.State.${r.state}`))}</span><br><small>${esc(r.applied.join(' → '))}</small></td>
            <td>${r.state === 'manualReview' ? `<button type="button" data-txn="rolledBack" data-id="${r.id}">${esc(T('Txn.MarkRolledBack'))}</button> <button type="button" data-txn="committed" data-id="${r.id}">${esc(T('Txn.MarkCommitted'))}</button>` : ''}
            ${r.state === 'committed' && r.kind === 'purchase' ? `<button type="button" data-undo="${r.id}">${esc(T('Admin.Undo'))}</button>` : ''}
            <details><summary><small>${esc(T('Txn.Log'))}</small></summary>${r.log.map((l) => `<small>${esc(l.state)} ${esc(l.note)}</small>`).join('<br>')}</details></td></tr>`).join('');
        return `<h3>${esc(T('Admin.Tab.txns'))}</h3><table>${rows || `<tr><td><small>${esc(T('Admin.NoTxn'))}</small></td></tr>`}</table>`;
    }

    async #settings() {
        return `<h3>${esc(T('Admin.Tab.settings'))}</h3>
          <p><label>${esc(T('Settings.MaxOrders'))} <input type="number" min="1" max="100" data-max value="${OS.maxOpen()}" style="width:5rem"></label> <small>${esc(T('Settings.MaxOrdersHint'))}</small></p>
          <div class="bar"><button type="button" data-act="cleanup">${esc(T('Admin.Cleanup'))}</button></div><small>${esc(T('Admin.CleanupHint'))}</small>`;
    }

    /* ------------------------------ events ------------------------------ */

    _replaceHTML(html, content) {
        content.innerHTML = html;
        const on = (sel, fn, ev = 'click') => content.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, (e) => fn(el, e)));
        on('[data-tab]', (el) => { this.#tab = el.dataset.tab; this.render(); });
        on('[data-expand]', (el) => { const id = el.dataset.expand; this.#open.has(id) ? this.#open.delete(id) : this.#open.add(id); this.render(); });
        on('[data-mode]', (el) => setTradeMode(el.value), 'change');
        on('[data-revoke]', (el) => revokeTradeException(el.dataset.revoke));
        on('[data-act="grant"]', () => { const a = content.querySelector('[data-exc-actor]').value; if (a) grantTradeException(a, content.querySelector('[data-exc-mode]').value); });
        on('[data-order]', (el) => this.#guard(() => this.#order(el.dataset.order, el.dataset.id)));
        on('[data-bulk]', (el) => this.#guard(() => this.#bulk(el.dataset.bulk)));
        on('[data-acq]', (el) => (el.dataset.acq === 'approve' ? approveAcquisition(el.dataset.id) : declineAcquisition(el.dataset.id)));
        on('[data-assign]', (el) => this.#guard(async () => { await OS.resolveConflict(el.dataset.assign, { rejectOthers: false, others: el.dataset.others.split(',') }); }));
        on('[data-reject-group]', (el) => this.#guard(async () => { for (const id of el.dataset.rejectGroup.split(',')) await OS.rejectOrder(id, T('Orders.Conflict.Rejected')); }));
        on('[data-txn]', (el) => this.#guard(async () => { await resolveManual(el.dataset.id, el.dataset.txn); this.render(); }));
        on('[data-undo]', (el) => this.#guard(() => this.#undo(el.dataset.undo)));
        on('[data-max]', (el) => game.settings.set(SYSTEM_ID, 'marketMaxOpenOrders', Math.max(1, Math.min(100, Number(el.value) || 20))), 'change');
        on('[data-act="cleanup"]', () => this.#guard(() => this.#cleanup()));
        import('./merchant-admin.mjs').then((m) => m.bindMerchantTab?.(content, this)).catch(() => {});
    }

    _onRender() {
        this.#unhook ??= (() => { const fn = () => this.rendered && !this.#busy && this.render(); onMarketChanged(fn); return fn; })();
        this.#unorders ??= OS.onOrdersChanged(() => this.rendered && !this.#busy && this.render());
    }
    _onClose() { window.removeEventListener('dh-market-changed', this.#unhook); this.#unhook = null; this.#unorders?.(); this.#unorders = null; }

    /** One action at a time; the window renders when it is done (the buttons of a running action do nothing twice) */
    async #guard(fn) {
        if (this.#busy) return;
        this.#busy = true;
        try { await fn(); } catch (e) { console.warn('Dark Heresy 2e | market administration', e); ui.notifications.error(String(e?.message ?? e)); } finally { this.#busy = false; this.render(); }
    }

    async #order(act, id) {
        if (act === 'check') { const result = await OS.checkAll(); return this.#explain(result, id); }
        if (act === 'approve') return OS.approveOrder(id);
        if (act === 'run') return this.#notify(await OS.executeOrder(id));
        if (act === 'reject') {
            const reason = await DialogV2.prompt({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Admin.Reject') }, content: `<label>${esc(T('Admin.Reason'))}</label><input name="reason" maxlength="200" autofocus>`, ok: { label: T('Admin.Reject'), callback: (e, b) => new FormData(b.form).get('reason') }, rejectClose: false });
            return reason === undefined || reason === null ? null : OS.rejectOrder(id, String(reason));
        }
        if (act === 'price') {
            const v = await DialogV2.prompt({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Admin.AdjustPrice') }, content: `<p><small>${esc(T('Admin.PriceHint'))}</small></p><input name="p" type="number" min="1" step="1" autofocus>`, ok: { label: T('Admin.AdjustPrice'), callback: (e, b) => Number(new FormData(b.form).get('p')) }, rejectClose: false });
            return Number.isSafeInteger(v) && v > 0 ? OS.adjustPrice(id, v) : null;
        }
    }

    #notify(r) { if (!r?.ok) ui.notifications.warn(T(`Orders.Refused.${r?.reason ?? 'failed'}`, { reason: r?.reason ?? '' })); }

    /** Says what the check found for the orders that are not fine (the name and the reason), so a skipped order never stays silent */
    #explain(result, onlyId = null) {
        const lines = [];
        for (const [orderId, a] of result ?? []) {
            if (onlyId && orderId !== onlyId) continue;
            if (a.verdict === 'valid') continue;
            const o = OS.allOrders().find((x) => x.request.orderId === orderId);
            const reasons = (a.reasons ?? []).map((x) => T(`Orders.Reason.${x}`)).join(', ');
            lines.push(`${o?.actor?.name ?? '?'}: ${o?.request?.name ?? orderId} ×${o?.request?.quantity ?? 1}: ${T(`Orders.Status.${OS.statusFor(a.verdict)}`)}${reasons ? ` (${reasons})` : ''}`);
        }
        if (lines.length) ui.notifications.warn(`${T('Admin.NotRunnable')}\n${lines.join('\n')}`, { permanent: true });
        else if (onlyId) ui.notifications.info(T('Admin.CheckOk'));
        return lines;
    }

    async #bulk(what) {
        if (what === 'check') return this.#explain(await OS.checkAll());
        const plan = await OS.previewBatch();
        if (!plan.count) { this.#explain(plan.result); return ui.notifications.info(T('Admin.NothingToRun')); }
        const ok = await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Admin.RunAll') }, content: `<p>${esc(T('Admin.RunAllConfirm', { n: plan.count, sum: num(plan.total) }))}</p>`, rejectClose: false });
        if (!ok) return null;
        const r = await OS.executeAllValid();
        ui.notifications.info(T('Admin.RunAllDone', { done: r.done.length, failed: r.failed.length }));
        // the orders that were not part of the run (conflict, approval, requisition, price) are named with their reasons
        const skipped = new Map([...plan.result].filter(([, a]) => a.verdict !== 'valid'));
        if (skipped.size) this.#explain(skipped);
    }

    async #undo(id) {
        const m = await import('./reversal-service.mjs');
        return m.reverseTransaction(id);
    }

    async #cleanup() {
        const orders = await OS.pruneOrders();
        const txns = await pruneJournal();
        if (!orders.length && !txns.length) return ui.notifications.info(T('Admin.CleanupNothing'));
        const ok = await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Admin.Cleanup') }, content: `<p>${esc(T('Admin.CleanupConfirm', { orders: orders.length, txns: txns.length }))}</p><p><small>${esc(T('Admin.CleanupKeeps'))}</small></p>`, rejectClose: false });
        if (!ok) return null;
        await OS.pruneOrders({ apply: true });
        await pruneJournal({ apply: true });
        ui.notifications.info(T('Admin.CleanupDone'));
    }
}
