/**
 * Tickets window: list with smart filters ("mine", unread, status, type, label, search) on the left, the ticket (or the form) on the right.
 * Built once from regions (ticket-html.mjs, pure); only changed regions are replaced; drafts (typed texts), focus and scroll survive live changes.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { defaultStatus, listTickets, labelsUsed } from '../rules/tickets/view.mjs';
import * as H from './ticket-html.mjs';
import { TICKETS, currentState, markSeen, pendingWishes, seenNow, ticketContext, ticketOp, withdrawWish } from './ticket-service.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, p) => tr(`DH2.Tickets.${k}`, p);
const REGIONS = ['header', 'bar', 'list', 'detail'];

export class TicketWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-tickets', classes: ['dh-ui', 'dh-tickets-window'], position: { width: 1100, height: 740 }, window: { title: 'DH2.Tickets.Title', icon: 'fa-solid fa-ticket', resizable: true, contentClasses: ['dh-tickets-content'] } };
    #filter = { scope: game.user.isGM ? 'all' : 'mine', status: game.user.isGM ? 'active' : 'any', type: '', label: '', q: '' };
    #statusChosen = false; // once the user picks a status himself, the tabs stop changing it
    #selected = null;
    #mode = 'view';
    #editComment = null;
    #historyOpen = false;
    #drafts = new Map();
    #cache = {};
    #hooks = [];
    #timer = null;

    /** Opens the window; with an id the ticket is selected */
    static open(id = null) {
        const w = foundry.applications.instances.get(TicketWindow.DEFAULT_OPTIONS.id) ?? new TicketWindow();
        if (id) w.select(id);
        return w.render({ force: true });
    }

    select(id) { this.#selected = Number(id) || null; this.#mode = 'view'; this.#editComment = null; this.#drafts.clear(); }

    #ctx() {
        const users = game.users.map((u) => ({ id: u.id, name: u.name }));
        const name = (id) => users.find((u) => u.id === id)?.name ?? '?';
        return {
            me: { userId: game.user.id, isGM: game.user.isGM }, filter: this.#filter, seen: seenNow(), selected: this.#selected, mode: this.#mode, editComment: this.#editComment, historyOpen: this.#historyOpen,
            pending: pendingWishes(), users, userName: name, labels: labelsUsed(currentState()), fmt: (ts) => (ts ? new Date(ts).toLocaleString(game.i18n?.lang, { dateStyle: 'short', timeStyle: 'short' }) : '–'),
        };
    }

    async _renderHTML() {
        const state = currentState();
        const ctx = this.#ctx();
        const open = ctx.selected ? state.tickets.find((t) => t.id === ctx.selected) : null;
        if (open && this.#mode === 'view') await markSeen(open.id, open.updatedAt ?? 0);
        ctx.seen = seenNow();
        return { regions: H.regions(state, listTickets(state, this.#filter, ctx.me, ctx.seen), ctx, T) };
    }

    async _replaceHTML(result, content) {
        if (!content.querySelector('.tk-main')) { content.innerHTML = H.SHELL; this.#cache = {}; this.#bind(content); }
        const root = content.querySelector('.tk-main');
        const active = document.activeElement?.closest?.('.tk-main') ? document.activeElement : null;
        const focus = active ? { draft: active.dataset.draft, filter: active.dataset.filter, a: active.selectionStart, b: active.selectionEnd } : null;
        for (const name of REGIONS) {
            const el = root.querySelector(`[data-region="${name}"]`);
            const html = result.regions[name] ?? '';
            if (this.#cache[name] === html) continue;
            // a bar the user is typing in keeps its fields (the counters follow on the next change)
            if (name === 'bar' && focus?.filter && el.contains(active)) continue;
            const scroll = el.scrollTop;
            el.innerHTML = html;
            el.scrollTop = scroll;
            this.#cache[name] = html;
        }
        root.querySelectorAll('[data-draft]').forEach((el) => { const v = this.#drafts.get(el.dataset.draft); if (v !== undefined) el.value = v; });
        if (focus) {
            const el = focus.draft ? root.querySelector(`[data-draft="${CSS.escape(focus.draft)}"]`) : root.querySelector(`[data-filter="${focus.filter}"]`);
            if (el) { el.focus(); try { el.setSelectionRange(focus.a, focus.b); } catch { /* select / checkbox */ } }
        }
    }

    #bind(content) {
        // the folded history keeps its state over a redraw
        content.addEventListener('toggle', (ev) => { if (ev.target.matches?.('details.tk-history')) this.#historyOpen = ev.target.open; }, true);
        content.addEventListener('click', (ev) => { const el = ev.target.closest('[data-act]'); if (el) this.#act(el.dataset.act, el, content); });
        content.addEventListener('input', (ev) => {
            const t = ev.target;
            if (t.dataset.draft) this.#drafts.set(t.dataset.draft, t.value);
            if (t.dataset.filter === 'q') { this.#filter.q = t.value; clearTimeout(this.#timer); this.#timer = setTimeout(() => this.render(), 200); }
        });
        content.addEventListener('change', (ev) => {
            const t = ev.target;
            if (t.dataset.filter && t.dataset.filter !== 'q') { if (t.dataset.filter === 'status') this.#statusChosen = true; this.#filter[t.dataset.filter] = t.type === 'checkbox' ? t.checked : t.value; this.render(); }
            else if (t.dataset.set && this.#selected) ticketOp('update', { id: this.#selected, patch: { [t.dataset.set]: t.value } });
        });
        content.addEventListener('submit', (ev) => { ev.preventDefault(); this.#save(ev.target); });
        content.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && ev.target.matches('textarea[data-draft]')) { ev.preventDefault(); const form = ev.target.closest('form'); if (form) this.#save(form); else this.#act('comment', ev.target, content); } });
    }

    #save(form) {
        const f = new FormData(form);
        const patch = { title: f.get('title'), body: f.get('body'), type: f.get('type'), labels: f.get('labels') };
        if (f.has('priority')) patch.priority = f.get('priority');
        if (f.has('assignee')) patch.assignee = f.get('assignee') || null;
        if (!String(patch.title ?? '').trim()) return ui.notifications.warn(T('Rejected.title'));
        if (form.dataset.form === 'new') ticketOp('create', { ...patch, context: ticketContext() });
        else ticketOp('update', { id: this.#selected, patch });
        this.#drafts.clear();
        this.#mode = 'view';
        if (form.dataset.form === 'new') this.#selected = null;
        this.render();
        // a new ticket gets its number from the GM: select the newest of mine when it arrives
        if (form.dataset.form === 'new') this.#followNew = true;
    }
    #followNew = false;

    async #act(act, el, content) {
        const id = this.#selected;
        switch (act) {
            case 'scope': this.#filter.scope = el.dataset.scope; if (!this.#statusChosen) this.#filter.status = defaultStatus(el.dataset.scope); return this.render();
            case 'select': this.select(el.dataset.id); return this.render();
            case 'goto': { const n = Number(el.dataset.id); if (currentState().tickets.some((t) => t.id === n)) { this.#filter = { ...this.#filter, q: '', status: 'any', scope: 'all', archived: false }; this.select(n); this.render(); } return; }
            case 'withdraw': await withdrawWish(el.dataset.op); return this.render();
            case 'deleteTicket': if (await DialogV2.confirm({ window: { title: T('DeleteTicket') }, content: `<p>${foundry.utils.escapeHTML(T('DeleteTicketConfirm'))}</p>`, classes: ['dh-ui', 'dh-dialog'], rejectClose: false })) { ticketOp('delete', { id }); this.#selected = null; this.render(); } return;
            case 'new': this.#selected = null; this.#mode = 'new'; this.#drafts.clear(); return this.render();
            case 'edit': this.#mode = 'edit'; this.#drafts.clear(); return this.render();
            case 'cancel': this.#mode = 'view'; this.#drafts.clear(); return this.render();
            case 'status': return ticketOp('status', { id, status: el.dataset.status });
            case 'watch': case 'unwatch': case 'unarchive': return ticketOp(act, { id });
            case 'archive': if (await DialogV2.confirm({ window: { title: T('ArchiveIt') }, content: `<p>${foundry.utils.escapeHTML(T('ArchiveConfirm'))}</p>`, classes: ['dh-ui', 'dh-dialog'], rejectClose: false, modal: false }).catch(() => false)) ticketOp('archive', { id }); return;
            case 'comment': {
                const box = content.querySelector('[data-draft="comment"]');
                const text = box?.value.trim();
                if (!text) return;
                ticketOp('comment', { id, text });
                this.#drafts.delete('comment');
                if (box) box.value = '';
                return;
            }
            case 'editc': this.#editComment = el.dataset.event; this.#drafts.delete(`edit-${el.dataset.event}`); this.#cache.detail = null; return this.render();
            case 'cancelc': this.#editComment = null; this.#cache.detail = null; return this.render();
            case 'savec': {
                const text = content.querySelector(`[data-draft="edit-${CSS.escape(el.dataset.event)}"]`)?.value.trim();
                if (text) ticketOp('editComment', { id, eventId: el.dataset.event, text });
                this.#editComment = null; this.#drafts.delete(`edit-${el.dataset.event}`); this.#cache.detail = null; return this.render();
            }
            case 'delc': if (await DialogV2.confirm({ window: { title: T('Delete') }, content: `<p>${foundry.utils.escapeHTML(T('DeleteConfirm'))}</p>`, classes: ['dh-ui', 'dh-dialog'], rejectClose: false, modal: true }).catch(() => false)) ticketOp('deleteComment', { id, eventId: el.dataset.event }); return;
            default:
        }
    }

    _onRender() {
        if (this.#hooks.length) return;
        const again = () => {
            if (this.#followNew) {
                const mine = currentState().tickets.filter((t) => t.author?.id === game.user.id).sort((a, b) => b.id - a.id)[0];
                if (mine) { this.#followNew = false; this.#selected = mine.id; this.#mode = 'view'; }
            }
            clearTimeout(this.#timer);
            this.#timer = setTimeout(() => this.rendered && this.render(), 60);
        };
        for (const h of ['createSetting', 'updateSetting']) this.#hooks.push([h, Hooks.on(h, (s) => s.key === `${SYSTEM_ID}.${TICKETS}` && again())]);
        this.#hooks.push(['userConnected', Hooks.on('userConnected', again)]);
        // a waiting entry was added, taken back or answered
        this.#hooks.push(['dhTicketOutboxChanged', Hooks.on('dhTicketOutboxChanged', again)]);
        this.#hooks.push(['updateActor', Hooks.on('updateActor', (a, c) => a.isOwner && c?.flags?.[SYSTEM_ID] && again())]);
    }

    _onClose() {
        for (const [h, id] of this.#hooks) Hooks.off(h, id);
        this.#hooks = [];
        clearTimeout(this.#timer);
    }
}
