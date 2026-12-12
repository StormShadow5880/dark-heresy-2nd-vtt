/**
 * Manufactorum: the shop window. Header (place, trade status, character) / body in three columns 19 % filters, 53 % goods, 28 % detail / footer (Solar).
 * Phase 7 shows the market and asks for the availability check; the cart and the purchase follow in phase 8.
 * A player's client has no GM modifiers: rows without a stored result show "unchecked" (see rules/market/row-view.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { marketOn, currentLocation, marketState, onMarketChanged } from './location-store.mjs';
import { AVAILABILITY, requestCheck, storedAvailability } from './availability-service.mjs';
import { catalog } from './catalog-service.mjs';
import { facets, searchCatalog } from '../rules/market/catalog.mjs';
import { tradeStatus, marketAreaOf } from '../rules/market/location.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { resolveModifier } from '../rules/market/modifiers.mjs';
import { rowView } from '../rules/market/row-view.mjs';
import { addLine, cartCount, emptyCart, removeLine, setQty } from '../rules/market/cart.mjs';
import { requestOrder } from './order-service.mjs';
import { canBuyStatus } from '../rules/market/availability.mjs';
import { SALES, requestSale, storedSales } from './sale-service.mjs';
import { TRADABLE_TYPES } from '../rules/market/catalog.mjs';
import { pushAllowed } from '../rules/market/sale.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { blockItem, releaseItem, revokeRelease, unblockItem } from './location-store.mjs';
import { authorizationsOf } from './availability-service.mjs';
import { normalizeReleases } from '../rules/market/release.mjs';
import { HISTORY, requestUndo, storedHistory } from './history-service.mjs';
import { visibleTo } from '../rules/market/history.mjs';
import { typeLabel, profileLabel } from './location-window.mjs';

const { ApplicationV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const TIERS = ['widespread', 'scarce', 'rare', 'exotic'];
const STATUS_TEXT = (s) => T(`RowStatus.${s}`);
const num = (n) => new Intl.NumberFormat(game.i18n?.lang || 'en').format(n);

const CSS = `<style>
.dh-mf{display:grid;grid-template-rows:auto 1fr auto;height:100%;min-width:900px;min-height:550px;background:#1B1B1B;color:#E5E1D8;font-size:13px}
.dh-mf header,.dh-mf footer{background:#242424;border:1px solid #625F59;padding:6px 10px;display:flex;gap:12px;align-items:center;justify-content:space-between}
.dh-mf header b{color:#C4A962}.dh-mf small{color:#AAA69E}
.dh-mf .cols{display:grid;grid-template-columns:19% 53% 28%;min-height:0}
.dh-mf .cols>*{border:1px solid #625F59;background:#242424;margin:4px;padding:8px;overflow:auto;min-height:0}
.dh-mf label{display:block;margin:6px 0 2px;color:#AAA69E;font-size:.85em}
.dh-mf input,.dh-mf select{width:100%;background:#1B1B1B;color:#E5E1D8;border:1px solid #625F59}
.dh-mf .item{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:5px;border:1px solid transparent;border-bottom-color:#625F59;cursor:pointer}
.dh-mf .item.is-sel{border-color:#C4A962}
.dh-mf .chip{border:1px solid #625F59;padding:0 6px;border-radius:8px;font-size:.8em;color:#AAA69E;white-space:nowrap}
.dh-mf .chip.good{border-color:#C4A962;color:#C4A962}.dh-mf .chip.bad{color:#b46a5a;border-color:#b46a5a}
.dh-mf button{background:#242424;color:#E5E1D8;border:1px solid #625F59;cursor:pointer}
.dh-mf button.gold{border-color:#C4A962;color:#C4A962}.dh-mf button:disabled{opacity:.5;cursor:not-allowed}
.dh-mf .pager{display:flex;gap:8px;justify-content:center;margin-top:6px}
.dh-mf h3{color:#C4A962;margin:0 0 6px;border:0}
</style>`;

export class ManufactoriumWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-manufactorum', classes: ['dh-ui', 'dh-dialog'], position: { width: 1100, height: 680 }, window: { title: 'DH2.Market.Title', icon: 'fa-solid fa-store', resizable: true } };
    #filter = { text: '', category: '', tag: '', tier: '', maxPrice: null, buyableOnly: true };
    #sort = 'name';
    #page = 1;
    #sel = null;
    #actorId = null;
    #hooked = false;
    #cart = emptyCart();
    #all = null;
    #mode = 'buy';
    #sellSel = null;
    #orderId = null;

    static open() {
        if (!marketOn()) return ui.notifications.warn(T('ModuleOff'));
        const w = foundry.applications.instances.get(ManufactoriumWindow.DEFAULT_OPTIONS.id) ?? new ManufactoriumWindow();
        return w.render({ force: true });
    }

    /** The characters this user may shop with */
    #actors() {
        return game.actors.filter((a) => a.type === 'acolyte' && (game.user.isGM || a.testUserPermission(game.user, 'OWNER')));
    }
    #actor() {
        const list = this.#actors();
        return list.find((a) => a.id === this.#actorId) ?? game.user.character ?? list[0] ?? null;
    }

    async _renderHTML() {
        const gm = game.user.isGM;
        const state = marketState();
        const loc = currentLocation();
        const byId = byIdOf(state);
        const trade = tradeStatus(loc, byId);
        const actor = this.#actor();
        this.#actorId = actor?.id ?? null;
        const all = await catalog();
        this.#all = all;
        const found = searchCatalog(all, this.#filter, { sort: this.#sort, page: this.#page });
        this.#page = found.page;
        const fac = facets(all);
        const stored = storedAvailability();
        const ctx = (e) => ({
            trade, stored, areaId: marketAreaOf(loc), visitId: state.visit.visitId, now: game.time.worldTime, routesOpen: loc?.routesOpen !== false, buyFactor: loc?.buyFactor ?? 100, hidden: !gm,
            modifier: gm && loc ? resolveModifier(loc.modifiers, { uuid: e.key, category: e.category, subcategory: e.subcategory, tags: e.tags }, { id: actor?.id, authorizations: loc.authorizations ?? [] }).modifier : null,
        });
        const rows = found.rows.map((e) => ({ e, v: rowView(e, ctx(e)) }));
        const selEntry = all.find((e) => e.key === this.#sel) ?? null;
        const sel = selEntry ? { e: selEntry, v: rowView(selEntry, ctx(selEntry)) } : null;
        const chipClass = (s) => (['found', 'always'].includes(s) ? 'good' : ['unavailable', 'outOfStock', 'missingData'].includes(s) ? 'bad' : '');

        const header = `<header><div><b>${esc(loc ? [loc.worldName, loc.name !== loc.worldName ? loc.name : ''].filter(Boolean).join(', ') : T('None'))}</b> <small>${esc(loc ? typeLabel(loc.worldType) : '')}</small></div>
            <div>${trade.ok ? `<span class="chip good">${esc(T('TradeOn'))}${gm ? ` · ${esc(profileLabel(trade.profile))}` : ''}</span>` : `<span class="chip bad">${esc(T(`Reason.${trade.reason}`))}</span>`}</div>
            <div><label style="display:inline">${esc(T('Character'))}</label> <select data-actor style="width:auto">${this.#actors().map((a) => `<option value="${a.id}" ${a.id === actor?.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
            <div><button data-mode="buy" class="${this.#mode === 'buy' ? 'gold' : ''}">${esc(T('ModeBuy'))}</button> <button data-mode="sell" class="${this.#mode === 'sell' ? 'gold' : ''}">${esc(T('ModeSell'))}</button> <button data-mode="history" class="${this.#mode === 'history' ? 'gold' : ''}">${esc(T('ModeHistory'))}</button>${gm ? ` <button data-auth title="${esc(T('AuthorizationsTip'))}">${esc(T('Authorizations'))}</button>` : ''}</div></header>`;

        const filters = `<aside>
            <h3>${esc(T('Filter'))}</h3>
            <label>${esc(T('Search'))}</label><input data-f="text" value="${esc(this.#filter.text)}">
            <label>${esc(T('CategoryLabel'))}</label><select data-f="category"><option value="">${esc(T('All'))}</option>${fac.categories.map((c) => `<option value="${c}" ${c === this.#filter.category ? 'selected' : ''}>${esc(T(`Category.${c}`))}</option>`).join('')}</select>
            <label>${esc(T('TagLabel'))}</label><select data-f="tag"><option value="">${esc(T('All'))}</option>${fac.tags.map((c) => `<option value="${c}" ${c === this.#filter.tag ? 'selected' : ''}>${esc(T(`Tag.${c}`))}</option>`).join('')}</select>
            ${gm ? `<label>${esc(T('TierLabel'))}</label><select data-f="tier"><option value="">${esc(T('All'))}</option>${TIERS.map((c) => `<option value="${c}" ${c === this.#filter.tier ? 'selected' : ''}>${esc(T(`Tier.${c}`))}</option>`).join('')}</select>` : ''}
            <label>${esc(T('MaxPrice'))}</label><input type="number" min="0" data-f="maxPrice" value="${this.#filter.maxPrice ?? ''}">
            <label>${esc(T('SortLabel'))}</label><select data-sort>${['name', 'price', 'priceDesc'].map((s) => `<option value="${s}" ${s === this.#sort ? 'selected' : ''}>${esc(T(`Sort.${s}`))}</option>`).join('')}</select>
            <label><input type="checkbox" data-f="buyableOnly" style="width:auto" ${this.#filter.buyableOnly ? 'checked' : ''}> ${esc(T('BuyableOnly'))}</label></aside>`;

        const list = `<main>${rows.length ? rows.map(({ e, v }) => `<div class="item ${e.key === this.#sel ? 'is-sel' : ''}" data-item="${esc(e.key)}">
              <span>${esc(e.name)} <small>${esc(e.craftsmanship !== 'Common' ? e.craftsmanship : '')}</small><br><small>${esc(e.tags.slice(0, 3).map((t) => T(`Tag.${t}`)).join(' · '))}</small></span>
              <span style="text-align:right">${v.price != null ? `${num(v.price)} ${esc(T('Solar'))}` : '–'}<br><span class="chip ${chipClass(v.status)}">${esc(STATUS_TEXT(v.status))}</span></span></div>`).join('') : `<small>${esc(T('NoResults'))}</small>`}
            <div class="pager"><button data-page="-1" ${found.page <= 1 ? 'disabled' : ''}>‹</button><span>${found.page} / ${found.pages} <small>(${found.total})</small></span><button data-page="1" ${found.page >= found.pages ? 'disabled' : ''}>›</button></div></main>`;

        let detail = `<section><small>${esc(T('ChooseItem'))}</small></section>`;
        if (sel) {
            const { e, v } = sel;
            const canCheck = trade.ok && ['unchecked', 'retryPossible'].includes(v.status);
            detail = `<section><h3>${esc(e.name)}</h3>
              <p>${esc(T(`Category.${e.category}`))}${e.subcategory ? ` · ${esc(e.subcategory)}` : ''}</p>
              <p>${esc(T('ListPrice'))}: ${num(e.price)} ${esc(T('Solar'))}<br>${esc(T('PriceHere'))}: <b>${v.price != null ? num(v.price) : '–'}</b> ${esc(T('Solar'))}</p>
              <p>${esc(T('Craftsmanship'))}: ${esc(e.craftsmanship)}<br>${esc(T('Availability'))}: ${esc(e.availability || '–')}${gm && v.chance != null ? `<br>${esc(T('Chance'))}: ${v.chance}% (${esc(T(`Tier.${v.tier}`))})` : ''}</p>
              <p><span class="chip ${chipClass(v.status)}">${esc(STATUS_TEXT(v.status))}</span>${v.retry && !v.retry.allowed && v.retry.remaining ? ` <small>${esc(T('RetryIn', remaining(v.retry.remaining)))}</small>` : ''}</p>
              ${e.tags.length ? `<p><small>${esc(e.tags.map((t) => T(`Tag.${t}`)).join(' · '))}</small></p>` : ''}
              <div><button class="gold" data-check ${canCheck ? '' : 'disabled'}>${esc(T('CheckAvailability'))}</button></div>
              <div style="display:flex;gap:6px;margin-top:6px"><input type="number" min="1" value="1" data-qty style="width:60px" aria-label="${esc(T('Quantity'))}"><button data-add ${trade.ok && loc?.buyEnabled !== false && (canBuyStatus(v.status) || (!gm && v.status === 'unchecked')) ? '' : 'disabled'}>${esc(T('AddToCart'))}</button></div>${gm && loc ? gmTools(e, loc, actor) : ''}</section>`;
        }
        const cartRows = this.#cart.lines.map((l) => {
            const e = all.find((x) => x.key === l.key);
            const v = e ? rowView(e, ctx(e)) : null;
            return { l, e, v, sum: v?.price != null ? v.price * l.qty : null, ok: !!v && (canBuyStatus(v.status) || (!gm && v.status === 'unchecked')) && v.price != null };
        });
        const cartTotal = cartRows.reduce((n, r) => n + (r.sum ?? 0), 0);
        const buyable = cartRows.length > 0 && cartRows.every((r) => r.ok) && trade.ok && loc?.buyEnabled !== false && cartTotal <= (actor?.system?.solar ?? 0);
        const cartHtml = `<section style="border-top:1px solid #625F59;margin-top:8px;padding-top:6px"><h3>${esc(T('Cart'))} <small>(${cartCount(this.#cart)})</small></h3>
            ${cartRows.length ? cartRows.map((r) => `<div style="display:flex;gap:4px;align-items:center;margin-bottom:3px"><span style="flex:1">${esc(r.l.name)}${r.ok ? '' : ` <span class="chip bad">${esc(T('RowStatus.unavailable'))}</span>`}</span><input type="number" min="1" value="${r.l.qty}" data-cartqty="${esc(r.l.key)}|${esc(r.l.variant)}" style="width:52px"><span>${r.sum != null ? num(r.sum) : '–'}</span><button data-remove="${esc(r.l.key)}|${esc(r.l.variant)}" title="${esc(T('Remove'))}">×</button></div>`).join('') : `<small>${esc(T('CartEmpty'))}</small>`}
            <p>${esc(T('Total'))}: <b>${num(cartTotal)}</b> ${esc(T('Solar'))}</p>
            <button class="gold" data-buy ${buyable ? '' : 'disabled'}>${esc(T('Buy'))}</button></section>`;
        const footer = `<footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span><small>${esc(T('Phase8Hint'))}</small></footer>`;
        if (this.#mode === 'history') {
            const mine = this.#actors().map((a) => a.id);
            const rows = visibleTo(storedHistory(), { isGM: gm, actorIds: mine });
            const body = rows.length ? rows.map((e) => `<div class="item" style="grid-template-columns:1fr auto"><span><b>${esc(T(`Kind${e.kind}`))}</b> · ${esc(e.actorName)} <small>${esc(e.locationName)}</small><br><small>${esc(e.lines.map((l) => `${l.qty}× ${l.name}`).join(', '))}</small></span><span style="text-align:right">${e.kind === 'buy' ? '−' : '+'}${num(e.total)} ${esc(T('Solar'))}<br>${e.undoneAt != null ? `<span class="chip">${esc(T('Undone'))}</span>` : gm ? `<button data-undo="${esc(e.id)}">${esc(T('Undo'))}</button>` : ''}</span></div>`).join('') : `<small>${esc(T('NoHistory'))}</small>`;
            return `${CSS}<div class="dh-mf">${header}<div class="cols" style="grid-template-columns:19% 81%"><aside><h3>${esc(T('ModeHistory'))}</h3><small>${esc(T('HistoryHint'))}</small></aside><main>${body}</main></div><footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        }
        if (this.#mode === 'sell') {
            const sales = storedSales();
            const text = String(this.#filter.text ?? '').toLowerCase();
            const owned = (actor?.items ?? []).filter((i) => TRADABLE_TYPES.includes(i.type) && Number(i.system?.price) > 0 && (!text || i.name.toLowerCase().includes(text)));
            const recordOf = (i) => Object.values(sales.records).find((r) => r.actorId === actor?.id && r.itemId === i.id) ?? null;
            const sellList = `<main>${owned.length ? owned.map((i) => { const r = recordOf(i); return `<div class="item ${i.id === this.#sellSel ? 'is-sel' : ''}" data-sellitem="${i.id}"><span>${esc(i.name)} <small>×${quantityOf(i)}${i.system?.equipped ? ` · ${esc(T('Equipped'))}` : ''}</small></span><span>${r?.status === 'found' ? `<span class="chip good">${num(r.unit)} ${esc(T('Solar'))}</span>` : r ? `<span class="chip bad">${esc(T('NoBuyer'))}</span>` : ''}</span></div>`; }).join('') : `<small>${esc(T('NothingToSell'))}</small>`}</main>`;
            const si = owned.find((i) => i.id === this.#sellSel);
            let sellDetail = `<section><small>${esc(T('ChooseItem'))}</small></section>`;
            if (si) {
                const r = recordOf(si);
                const canSearch = trade.ok && loc?.sellEnabled !== false && !si.system?.equipped;
                sellDetail = `<section><h3>${esc(si.name)}</h3><p>${esc(T('ListPrice'))}: ${num(si.system.price)} ${esc(T('Solar'))}<br>${esc(T('Owned'))}: ${quantityOf(si)}</p>
                  ${r ? `<p>${esc(T('Offer'))}: <b>${r.status === 'found' ? num(r.unit * r.qty) : '–'}</b> ${esc(T('Solar'))} <small>(×${r.qty}${gm && r.chance != null ? ` · ${r.chance}%` : ''}${r.pushes ? ` · push ${r.pushes}` : ''})</small><br><span class="chip ${r.status === 'found' ? 'good' : 'bad'}">${esc(r.status === 'found' ? T('BuyerFound', { unit: r.unit, qty: r.qty }) : T('NoBuyer'))}</span></p>` : ''}
                  <div style="display:flex;gap:6px;flex-wrap:wrap"><input type="number" min="1" max="${quantityOf(si)}" value="${r?.qty ?? 1}" data-sellqty style="width:60px" aria-label="${esc(T('Quantity'))}">
                  <button class="gold" data-sale="search" ${canSearch ? '' : 'disabled'}>${esc(T('SearchBuyer'))}</button>
                  ${r && pushAllowed(r) ? `<button data-sale="push" data-pushes="${r.pushes}">${esc(T('Push'))}</button>` : ''}
                  ${r?.status === 'found' ? `<button class="gold" data-sale="accept">${esc(T('Accept'))}</button>` : ''}
                  ${r ? `<button data-sale="cancel">${esc(T('Decline'))}</button>` : ''}</div></section>`;
            }
            const sellFilters = `<aside><h3>${esc(T('Filter'))}</h3><label>${esc(T('Search'))}</label><input data-f="text" value="${esc(this.#filter.text)}"></aside>`;
            return `${CSS}<div class="dh-mf">${header}<div class="cols">${sellFilters}${sellList}<div style="padding:0;border:0;margin:0;overflow:auto">${sellDetail}</div></div><footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        }
        return `${CSS}<div class="dh-mf">${header}<div class="cols">${filters}${list}<div style="padding:0;border:0;margin:0;overflow:auto">${detail}${cartHtml}</div></div>${footer}</div>`;
    }

    _replaceHTML(html, content) {
        content.innerHTML = html;
        const q = (s) => content.querySelectorAll(s);
        q('[data-f]').forEach((el) => el.addEventListener('change', () => {
            const k = el.dataset.f;
            this.#filter[k] = el.type === 'checkbox' ? el.checked : k === 'maxPrice' ? (el.value === '' ? null : Number(el.value)) : el.value;
            this.#page = 1;
            this.render();
        }));
        q('[data-sort]').forEach((el) => el.addEventListener('change', () => { this.#sort = el.value; this.render(); }));
        q('[data-actor]').forEach((el) => el.addEventListener('change', () => { this.#actorId = el.value; this.render(); }));
        q('[data-item]').forEach((el) => el.addEventListener('click', () => { this.#sel = el.dataset.item; this.render(); }));
        q('[data-page]').forEach((el) => el.addEventListener('click', () => { this.#page += Number(el.dataset.page); this.render(); }));
        q('[data-add]').forEach((el) => el.addEventListener('click', () => {
            const e = this.#all?.find((x) => x.key === this.#sel);
            const qty = Math.trunc(Number(content.querySelector('[data-qty]')?.value));
            if (e) this.#cart = addLine(this.#cart, { key: e.key, variant: e.variant, name: e.name, qty });
            this.render();
        }));
        q('[data-cartqty]').forEach((el) => el.addEventListener('change', () => { const [k, v] = el.dataset.cartqty.split('|'); this.#cart = setQty(this.#cart, k, v, Math.trunc(Number(el.value))); this.render(); }));
        q('[data-remove]').forEach((el) => el.addEventListener('click', () => { const [k, v] = el.dataset.remove.split('|'); this.#cart = removeLine(this.#cart, k, v); this.render(); }));
        q('[data-buy]').forEach((el) => el.addEventListener('click', () => {
            const actor = this.#actor();
            if (!actor || !this.#cart.lines.length) return;
            el.disabled = true;
            this.#orderId ??= foundry.utils.randomID(16);
            const id = this.#orderId;
            this.#orderId = null;
            const lines = this.#cart.lines.map((l) => ({ key: l.key, name: l.name, qty: l.qty }));
            this.#cart = emptyCart();
            requestOrder({ actor, lines, orderId: id });
        }));
        q('[data-mode]').forEach((el) => el.addEventListener('click', () => { this.#mode = el.dataset.mode; this.render(); }));
        q('[data-sellitem]').forEach((el) => el.addEventListener('click', () => { this.#sellSel = el.dataset.sellitem; this.render(); }));
        q('[data-sale]').forEach((el) => el.addEventListener('click', () => {
            const actor = this.#actor();
            const itemId = this.#sellSel;
            if (!actor || !itemId) return;
            el.disabled = true;
            const rec = Object.values(storedSales().records).find((r) => r.actorId === actor.id && r.itemId === itemId);
            const what = el.dataset.sale;
            if (what === 'search') return requestSale('sale-search', actor, { itemId, qty: Math.trunc(Number(content.querySelector('[data-sellqty]')?.value)) });
            if (!rec) return;
            requestSale(`sale-${what}`, actor, { saleId: rec.id, expectPushes: Number(el.dataset.pushes) });
        }));
        q('[data-release]').forEach((el) => el.addEventListener('click', () => {
            const actor = this.#actor();
            const how = el.dataset.release;
            releaseItem(this.#sel, { actorId: how === 'all' ? null : actor?.id, once: how === 'once' });
        }));
        q('[data-revoke]').forEach((el) => el.addEventListener('click', () => revokeRelease(el.dataset.revoke)));
        q('[data-block]').forEach((el) => el.addEventListener('click', () => (el.dataset.block === 'on' ? blockItem(this.#sel) : unblockItem(this.#sel))));
        q('[data-auth]').forEach((el) => el.addEventListener('click', () => this.#editAuthorizations()));
        q('[data-undo]').forEach((el) => el.addEventListener('click', async () => {
            const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Undo') }, content: `<p>${esc(T('UndoConfirm'))}</p>` });
            if (ok) requestUndo(el.dataset.undo);
        }));
        q('[data-check]').forEach((el) => el.addEventListener('click', () => { el.disabled = true; requestCheck({ item: { uuid: this.#sel }, actor: this.#actor() }); }));
    }

    async #editAuthorizations() {
        const actor = this.#actor();
        if (!actor) return;
        const now = authorizationsOf(actor).join(', ');
        const value = await foundry.applications.api.DialogV2.prompt({ window: { title: `${T('Authorizations')}: ${actor.name}` }, content: `<p><small>${esc(T('AuthorizationsHint'))}</small></p><input name="keys" value="${esc(now)}" style="width:100%">`, ok: { label: T('Save'), callback: (e, button) => button.form.elements.keys.value } }).catch(() => null);
        if (value === null || value === undefined) return;
        const keys = [...new Set(String(value).split(',').map((k) => k.trim()).filter(Boolean))];
        await actor.setFlag(SYSTEM_ID, 'market', { ...(actor.getFlag(SYSTEM_ID, 'market') ?? {}), authorizations: keys });
        this.render();
    }

    _onRender() {
        if (this.#hooked) return;
        this.#hooked = true;
        // many events arrive together (a purchase changes the setting, the actor and the items): one repaint
        let timer = null;
        const again = () => {
            clearTimeout(timer);
            timer = setTimeout(() => this.rendered && this.render(), 120);
        };
        onMarketChanged(again);
        Hooks.on('updateActor', (a) => a.id === this.#actorId && again());
        Hooks.on('updateSetting', (s) => [`${SYSTEM_ID}.${AVAILABILITY}`, `${SYSTEM_ID}.${SALES}`, `${SYSTEM_ID}.${HISTORY}`].includes(s.key) && again());
        for (const h of ['updateItem', 'createItem', 'deleteItem']) Hooks.on(h, (i) => i.parent?.id === this.#actorId && again());
    }
}

/** GM only: block / release the selected item at the active location */
function gmTools(e, loc, actor) {
    const blocked = (loc.blockedItems ?? []).includes(e.key) || (loc.blockedCategories ?? []).includes(e.category);
    const rels = normalizeReleases(loc.releasedItems).filter((r) => r.key === e.key);
    const name = (r) => (r.actorId ? game.actors.get(r.actorId)?.name ?? '?' : T('Everybody'));
    return `<div style="border-top:1px solid #625F59;margin-top:8px;padding-top:6px"><small>${esc(T('GmTools'))}</small>
      ${blocked ? `<p><span class="chip bad">${esc(T('BlockedHere'))}</span></p>` : ''}
      ${rels.map((r) => `<p><span class="chip good">${esc(T('ReleasedFor'))}: ${esc(name(r))}${r.once ? ` · ${esc(T('Once'))}` : ''}</span> <button data-revoke="${esc(r.id)}">×</button></p>`).join('')}
      <div style="display:flex;gap:4px;flex-wrap:wrap">
        <button data-release="all">${esc(T('ReleaseAll'))}</button>
        <button data-release="actor" ${actor ? '' : 'disabled'}>${esc(T('ReleaseActor'))}</button>
        <button data-release="once" ${actor ? '' : 'disabled'}>${esc(T('ReleaseOnce'))}</button>
        <button data-block="${(loc.blockedItems ?? []).includes(e.key) ? 'off' : 'on'}">${esc((loc.blockedItems ?? []).includes(e.key) ? T('Unblock') : T('Block'))}</button></div></div>`;
}

const remaining = (s) => {
    const total = Math.max(0, Math.ceil(s / 60));
    return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
};
