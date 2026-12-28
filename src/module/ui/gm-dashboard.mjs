/**
 * GM dashboard: one window for the GM. "Open items" lists everything that waits for a decision (EP requests, Elite Advance petitions, market
 * orders that need attention, unclear bookings, tickets) with the decision right there; "Players" is the player overview (EP, Solar, gear).
 * The sources stay where they are; this only reads them and calls their own functions to decide (rules/inbox.mjs makes the list).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { moduleOn } from '../modules.mjs';
import { ORDER_STATUSES, buildInbox, eliteItem, opItem, orderItem, ticketItem, xpItem } from '../rules/inbox.mjs';
import { partyOverview, overviewText } from '../rules/overview.mjs';
import { regions as overviewRegions } from './player-overview-html.mjs';
import { inboxHtml, viewNav } from './gm-dashboard-html.mjs';
import { readCharacters } from './player-overview.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, p) => tr(`DH2.Dashboard.${k}`, p);
const TO = (k, p) => tr(`DH2.Overview.${k}`, p);

/** Everything that waits for the GM, as inbox items (each source is read on its own: one that fails does not hide the others) */
export async function collectInbox() {
    const items = [];
    const safe = async (name, fn) => { try { await fn(); } catch (e) { console.warn(`Dark Heresy 2e | dashboard: ${name}`, e); } };
    await safe('xp', async () => {
        const { openXpRequests } = await import('../actions/xp-request.mjs');
        for (const { message, request } of openXpRequests()) items.push(xpItem({ messageId: message.id, request, at: message.timestamp }));
    });
    await safe('elite', async () => {
        const { requestsOf } = await import('../actions/elite-manager.mjs');
        for (const actor of game.actors.filter((a) => a.type === 'acolyte')) for (const request of requestsOf(actor)) if (['pending', 'applying'].includes(request.status)) items.push(eliteItem({ actorId: actor.id, actorName: actor.name, request }));
    });
    if (moduleOn('market')) {
        await safe('orders', async () => {
            const { allOrders } = await import('../market/orders-service.mjs');
            for (const o of allOrders()) if (ORDER_STATUSES.includes(o.record.status)) items.push(orderItem({ actorId: o.actor.id, actorName: o.actor.name, request: o.request, record: o.record }));
        });
    }
    await safe('ops', async () => {
        const { unclearOperations } = await import('../actions/gm-executor.mjs');
        for (const o of unclearOperations()) items.push(opItem(o));
    });
    if (moduleOn('tickets')) {
        await safe('tickets', async () => {
            const { currentState, seenNow } = await import('../tickets/ticket-service.mjs');
            const { counts } = await import('../rules/tickets/view.mjs');
            const c = counts(currentState(), { userId: game.user.id, isGM: true }, seenNow());
            items.push(ticketItem({ open: c.open, unread: c.unread }));
        });
    }
    return buildInbox(items);
}

/** A notice at the start of a GM session */
export async function announceInbox() {
    if (!game.user.isGM) return;
    const inbox = await collectInbox();
    const real = inbox.list.filter((i) => i.kind !== 'ticket').length;
    if (real) ui.notifications.info(T('Notice', { n: real }));
}

const ago = (at) => {
    const m = Math.max(0, Math.round((Date.now() - at) / 60000));
    return m < 60 ? `${m} min` : m < 1440 ? `${Math.round(m / 60)} h` : `${Math.round(m / 1440)} d`;
};

export class GmDashboard extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-gm-dashboard', classes: ['dh-ui', 'dh-dialog', 'dh-imperial', 'dh-player-overview', 'dh-gm-dashboard'], position: { width: 940, height: 680 }, window: { title: 'DH2.Dashboard.Title', icon: 'fa-solid fa-gauge-high', resizable: true } };
    #view = 'inbox';
    #tab = 'xp';
    #char = '';
    #items = new Map();
    #hooks = [];
    #timer = null;
    #party = null;

    static open(view = null) {
        if (!game.user.isGM) return null;
        const w = foundry.applications.instances.get(GmDashboard.DEFAULT_OPTIONS.id) ?? new GmDashboard();
        if (view) w.#view = view;
        return w.render({ force: true });
    }

    #ctx() {
        return {
            view: this.#view, tab: this.#tab, char: this.#char, ago,
            fmt: (ts) => new Date(ts).toLocaleString(game.i18n?.lang, { dateStyle: 'short', timeStyle: 'short' }),
            category: (c) => (game.i18n.has(`DH2.Overview.Cat.${c.replace(/ /g, '')}`) ? tr(`DH2.Overview.Cat.${c.replace(/ /g, '')}`) : c),
            typeName: (t) => tr(`DH2.Overview.Type.${t}`),
        };
    }

    async _renderHTML() {
        const inbox = await collectInbox();
        this.#items = new Map(inbox.list.map((i) => [i.id, i]));
        const ctx = this.#ctx();
        let body;
        if (this.#view === 'players') {
            this.#party = partyOverview(readCharacters());
            const r = overviewRegions(this.#party, ctx, TO);
            body = `<div class="po-nav-wrap">${r.nav}</div><div class="po-body">${r.body}</div>`;
        } else body = `<div class="po-body">${inboxHtml(inbox, ctx, T)}</div>`;
        return `${viewNav(inbox, ctx, T)}${body}`;
    }

    _replaceHTML(html, content) {
        content.innerHTML = `<div class="po-main gd-main-wrap">${html}</div>`;
        content.classList.add('dh-po-content');
        const root = content.querySelector('.po-main');
        const on = (sel, ev, fn) => root.querySelectorAll(sel).forEach((el) => el.addEventListener(ev, () => fn(el)));
        on('[data-view]', 'click', (el) => { this.#view = el.dataset.view; this.render(); });
        on('[data-link]', 'click', (el) => this.#link(el.dataset.link));
        on('[data-do]', 'click', (el) => this.#decide(el.dataset.id, el.dataset.do, root));
        root.querySelector('[data-pick]')?.addEventListener('change', (e) => { this.#char = e.target.value; this.render(); });
        on('[data-tab]', 'click', (el) => { this.#tab = el.dataset.tab; this.render(); });
        on('[data-char]', 'click', (el) => { this.#char = el.dataset.char; this.render(); });
        root.querySelector('[data-copy]')?.addEventListener('click', async () => {
            await navigator.clipboard.writeText(overviewText(this.#party, (k) => TO(k)));
            ui.notifications.info(TO('Copied'));
        });
    }

    async #link(name) {
        if (name === 'party') return (await import('./party-overview.mjs')).PartyOverview.open();
        if (name === 'market') return (await import('../market/market-admin.mjs')).MarketAdmin.open();
        if (name === 'tickets') return (await import('../tickets/ticket-window.mjs')).TicketWindow.open();
        if (name === 'manufactorum') return (await import('../market/manufactorum-window.mjs')).ManufactoriumWindow.open();
    }

    async #reason() {
        const input = await DialogV2.prompt({ window: { title: T('RejectTitle') }, content: `<div class="form-group"><label>${foundry.utils.escapeHTML(T('RejectReason'))}</label><input type="text" name="reason" maxlength="200"></div>`, classes: ['dh-ui', 'dh-dialog'], ok: { label: T('Reject'), callback: (e, b) => b.form.elements.reason.value }, rejectClose: false, modal: true }).catch(() => null);
        return input === null || input === undefined ? null : String(input);
    }

    async #decide(id, action, root) {
        const item = this.#items.get(id);
        if (!item) return;
        const busy = root.querySelectorAll(`[data-id="${CSS.escape(id)}"]`);
        busy.forEach((b) => { b.disabled = true; });
        try {
            if (item.kind === 'xp') {
                const message = game.messages.get(item.ref.messageId);
                const amount = root.querySelector(`[data-amount="${CSS.escape(id)}"]`)?.value;
                if (message) await (await import('../actions/xp-request.mjs')).decideXpRequest(message, { approve: action === 'approve', amount });
            } else if (item.kind === 'elite') {
                const actor = game.actors.get(item.ref.actorId);
                const m = await import('../actions/elite-manager.mjs');
                if (action === 'open') actor?.sheet.render(true);
                else if (action === 'approve') await m.approveElite(actor, item.ref.requestId);
                else { const reason = await this.#reason(); if (reason !== null) await m.declineElite(actor, item.ref.requestId, reason); }
            } else if (item.kind === 'order') {
                const m = await import('../market/orders-service.mjs');
                if (action === 'open') (await import('../market/market-admin.mjs')).MarketAdmin.open(item.status === 'conflict' ? 'conflicts' : item.status === 'approval' ? 'requests' : 'orders');
                else if (action === 'approve') await m.approveOrder(item.ref.orderId);
                else { const reason = await this.#reason(); if (reason !== null) await m.rejectOrder(item.ref.orderId, reason); }
            } else if (item.kind === 'op') {
                await (await import('../actions/gm-executor.mjs')).resolveOperation(item.ref.id, action === 'booked' ? 'done' : 'retry');
            } else if (item.kind === 'ticket') (await import('../tickets/ticket-window.mjs')).TicketWindow.open();
        } finally {
            this.render();
        }
    }

    /** The window follows what it lists */
    _onRender() {
        if (this.#hooks.length) return;
        const again = () => { clearTimeout(this.#timer); this.#timer = setTimeout(() => this.rendered && this.render(), 250); };
        const on = (name, fn = again) => this.#hooks.push([name, Hooks.on(name, fn)]);
        // chat messages: only the EP request cards matter
        for (const h of ['createChatMessage', 'updateChatMessage', 'deleteChatMessage']) on(h, (m) => m?.getFlag?.(SYSTEM_ID, 'xpRequest') && again());
        for (const h of ['updateActor', 'createActor', 'deleteActor']) on(h);
        on('updateSetting', (s) => String(s.key).startsWith(`${SYSTEM_ID}.`) && again());
    }

    _onClose() {
        for (const [name, id] of this.#hooks) Hooks.off(name, id);
        this.#hooks = [];
        clearTimeout(this.#timer);
    }
}
