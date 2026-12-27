/**
 * Manufactorum: the shop window. Header (place, trade status, character) / body in three columns 19 % filters, 53 % goods, 28 % detail / footer (Solar).
 * Phase 7 shows the market and asks for the availability check; the cart and the purchase follow in phase 8.
 * A player's client has no GM modifiers: rows without a stored result show "unchecked" (see rules/market/row-view.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { heroHtml } from '../ui/imperial.mjs';
import { marketOn, currentLocation, marketState, onMarketChanged } from './location-store.mjs';
import { AVAILABILITY, requestCheck, requestPreroll, storedAvailability } from './availability-service.mjs';
import { catalog } from './catalog-service.mjs';
import { facets, searchCatalog } from '../rules/market/catalog.mjs';
import { tradeStatus, marketAreaOf } from '../rules/market/location.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { resolveModifier } from '../rules/market/modifiers.mjs';
import { itemStatus, statusText } from '../combat/heavy-state.mjs';
import { rowView } from '../rules/market/row-view.mjs';
import { addLine, cartCount, emptyCart, removeLine, setQty } from '../rules/market/cart.mjs';
import { requestOrder } from './order-service.mjs';
import { profilesOf } from '../rules/market/mrg.mjs';
import { planService, worldFits } from '../rules/market/services.mjs';
import { curioList, serviceList } from './services-service.mjs';
import { requestService } from './service-service.mjs';
import { giveCurio, rollCurio } from './curio-service.mjs';
import { canBuyStatus } from '../rules/market/availability.mjs';
import { SALES, requestSale, storedSales } from './sale-service.mjs';
import { TRADABLE_TYPES } from '../rules/market/catalog.mjs';
import { pushAllowed } from '../rules/market/sale.mjs';
import { entryKey } from '../rules/market/availability-store.mjs';
import { sellOffer } from '../rules/market/pricing.mjs';
import { describeQuality, isAllowedQuality, variantsOf, withQuality } from '../rules/market/quality-variants.mjs';
import { stockEntry } from '../rules/market/stock.mjs';
import { storedStock } from './stock-service.mjs';
import { quantityOf } from '../rules/item-transfer.mjs';
import { conditionOf, SALE_PERCENT } from '../rules/loot/condition.mjs';
import { blockItem, releaseItem, revokeRelease, unblockItem } from './location-store.mjs';
import { authorizationsOf } from './availability-service.mjs';
import { findRelease, normalizeReleases } from '../rules/market/release.mjs';
import { REQUESTS, approveAcquisition, declineAcquisition, requestAcquisition, storedRequests } from './acquisition-service.mjs';
import { acquiredFor, pendingCount, visibleRequests } from '../rules/market/acquisition.mjs';
import { HISTORY, requestUndo, storedHistory } from './history-service.mjs';
import { visibleTo } from '../rules/market/history.mjs';
import { typeLabel, profileLabel } from './location-window.mjs';
import { STAGES, STAGE_COLOURS, normalizeStage } from '../rules/market/stages.mjs';

import { modeFor } from './trade-service.mjs';
import { attentionCount } from './orders-service.mjs';
import { budgetOf, cancelOrder, confirmPrice, ordersOf, placeOrder } from './orders-service.mjs';
import { openMerchantsFor } from './merchant-window.mjs';
import { CANCELLABLE } from '../rules/market/orders.mjs';

const { ApplicationV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);

/** Condition of an item in the sale list: damaged = reduced price, destroyed = scrap (factor shown separately, never an extra malus) */
const conditionChip = (item) => {
    const st = conditionOf(item).state;
    return st === 'intact' ? '' : ` <span class="chip bad">${esc(T(st === 'destroyed' ? 'ConditionScrap' : 'ConditionDamaged'))}</span>`;
};
const conditionLine = (item) => {
    const st = conditionOf(item).state;
    return st === 'intact' ? '' : `<br>${esc(T('ConditionFactor'))}: ×${(SALE_PERCENT[st] / 100).toFixed(2)}`;
};
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const colourOf = (tier) => STAGE_COLOURS[tier] ?? '#AAA69E';
const STATUS_TEXT = (s) => T(`RowStatus.${s}`);
const num = (n) => new Intl.NumberFormat(game.i18n?.lang || 'en').format(n);

const CSS = `<style>
.dh-mf{display:grid;grid-template-rows:auto auto minmax(0,1fr) auto;align-content:stretch;height:100%;min-width:900px;min-height:550px;background:#1B1B1B;color:#E5E1D8;font-size:13px}
.dh-mf header,.dh-mf footer{align-self:start;align-content:flex-start;background:#242424;border:1px solid #625F59;padding:4px 8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.dh-mf header .nav{display:flex;gap:4px;flex-wrap:nowrap;margin-left:auto}
.dh-mf header select{width:auto;max-width:170px;height:auto}
.dh-mf header label{display:inline;margin:0}
.dh-mf header b{color:#C4A962}.dh-mf small{color:#AAA69E}
.dh-mf button.info{width:auto;height:auto;min-height:0;line-height:1;padding:0 3px;margin:0;border:0;background:none;color:#C4A962;cursor:pointer}.dh-mf button.info:hover{color:#fff}
.dh-mf .cols{display:grid;grid-template-columns:19% 53% 28%;grid-template-rows:minmax(0,1fr);min-height:0;overflow:hidden}
.dh-mf .cols>*{border:1px solid #625F59;background:#242424;margin:4px;padding:8px;overflow:auto;min-height:0}
.dh-mf label{display:block;margin:6px 0 2px;color:#AAA69E;font-size:.85em}
.dh-mf input,.dh-mf select{width:100%;background:#1B1B1B;color:#E5E1D8;border:1px solid #625F59}
.dh-mf .item{display:grid;grid-template-columns:1fr auto;gap:2px 8px;padding:5px;border:1px solid transparent;border-bottom-color:#625F59;cursor:pointer}
.dh-mf .item.is-sel{border-color:#C4A962}
.dh-mf .chip{border:1px solid #625F59;padding:0 6px;border-radius:8px;font-size:.8em;color:#AAA69E;white-space:nowrap}
.dh-mf .chip.good{border-color:#C4A962;color:#C4A962}.dh-mf .chip.bad{color:#b46a5a;border-color:#b46a5a}
.dh-mf button{background:#242424;color:#E5E1D8;border:1px solid #625F59;cursor:pointer;width:auto;flex:none;height:auto;line-height:1.3;padding:2px 9px;margin:0}
.dh-mf img.thumb{width:36px;height:36px;object-fit:cover;border:1px solid #625F59;background:#1B1B1B}
.dh-mf .desc{font-size:.9em;color:#E5E1D8;max-height:210px;overflow:auto;border-top:1px solid #625F59;margin-top:6px;padding-top:6px}
.dh-mf button.gold{border-color:#C4A962;color:#C4A962}.dh-mf button:disabled{opacity:.5;cursor:not-allowed}
.dh-mf .pager{display:flex;gap:8px;justify-content:center;margin-top:6px}
.dh-mf .rar{font-size:.85em;white-space:nowrap}
.dh-mf .calc{width:100%;border-collapse:collapse;font-size:.9em}.dh-mf .calc td{border-bottom:1px solid #625F59;padding:2px 4px}.dh-mf .calc td:last-child{text-align:right}
.dh-mf .desc{white-space:pre-line}.dh-mf h3{color:#C4A962;margin:0 0 6px;border:0;font-size:1.1em;line-height:1.2}
</style>`;

/** Heavy (X) of a catalogue entry (stored data only): "Heavy (4)" short, and the line for the detail (with the buyer: Strength Bonus and penalty) */
const heavyItemOf = (e) => ({ type: e.type, system: { heavy: e.heavy, heavyUnpowered: e.heavyUnpowered } });
const heavyShort = (e) => (e.heavy > 0 || e.heavyUnpowered > 0 ? tr('DH2.Heavy.Name', { x: e.heavy || e.heavyUnpowered }) : '');
const heavyLine = (e, actor) => (e.heavy > 0 || e.heavyUnpowered > 0 ? (e.heavy > 0 ? statusText(itemStatus(actor, heavyItemOf(e))) : `${heavyShort(e)}: ${tr('DH2.Heavy.Requirement', { x: e.heavyUnpowered })}`) : '');

/** The quality of a cart line: its variant key before an optional "#profile" (`standard` = Common) */
const qualityOfVariant = (variant) => {
    const v = String(variant ?? '').split('#')[0];
    return v === 'standard' || !v ? 'common' : v;
};

/**
 * The quality table of the detail view: price, rarity and stock per quality; the active one is highlighted, a change against Common is marked
 * softly, the tooltip names the mechanical effects. Only reads: choosing a row changes the view, never the market.
 */
function qualityTable(base, active, ctx, stock, state) {
    const variants = variantsOf(base);
    if (variants.length < 2) return '';
    const common = rowView(withQuality(base, 'common') ?? variants[0], ctx(variants[0]));
    const fx = (d) => [
        `${T('Quality.Price')}: ${d.price}`,
        `${T('Quality.Rarity')}: ${d.shift > 0 ? '+' : ''}${d.shift}`,
        ...d.effects.map(([k, n]) => T(`Quality.Effect.${k}`, { n: n > 0 ? `+${n}` : n })),
    ].join(' · ');
    const rows = variants.map((x) => {
        const v = rowView(x, ctx(x));
        const left = stockEntry(stock, marketAreaOf(currentLocation()), entryKey(x.key, x.variant), state.visit.visitId);
        const stockText = !left ? '–' : left.remaining === null ? '∞' : left.remaining;
        const changed = x.quality !== 'common';
        return `<tr class="${x.quality === active ? 'is-sel' : ''}" data-quality="${x.quality}" data-tooltip="${esc(fx(describeQuality(x, x.quality)))}" style="cursor:pointer"><td>${esc(T(`Quality.${x.quality}`))}</td><td style="text-align:right;${changed && v.price !== common.price ? 'color:#d8b25a' : ''}">${v.price != null ? num(v.price) : '–'}</td><td style="${changed && v.tier !== common.tier ? 'color:#d8b25a' : ''}">${esc(rarityLabel(v.tier))}</td><td style="text-align:right">${esc(stockText)}</td></tr>`;
    }).join('');
    return `<table class="dh-quality" style="width:100%;border-collapse:collapse"><thead><tr><th style="text-align:left">${esc(T('Quality.Col.Quality'))}</th><th style="text-align:right">${esc(T('Solar'))}</th><th style="text-align:left">${esc(T('Quality.Col.Rarity'))}</th><th style="text-align:right">${esc(T('Quality.Col.Stock'))}</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export class ManufactoriumWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-manufactorum', classes: ['dh-ui', 'dh-dialog', 'dh-imperial'], position: { width: 1100, height: 680 }, window: { title: 'DH2.Market.Title', icon: 'fa-solid fa-store', resizable: true } };
    #filter = { text: '', category: '', availableOnly: false, quality: '', payable: false };
    #qual = {}; // the quality shown per item (a view only: it rolls nothing and stores nothing)

    /** The quality shown for an item: the choice if it is still allowed, else the stored one */
    #qualityOf(e) {
        const q = this.#qual[e.key];
        return q && isAllowedQuality(e, q) ? q : e.quality;
    }
    #model = null;
    #refocus = null;
    #desc = new Map();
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
        const fac = facets(all);
        const stored = storedAvailability();
        const requests = storedRequests();
        const ctx = (e) => ({
            accessGranted: gm && loc && e.access === 'gm' && !!findRelease(loc, { uuid: e.key, quality: e.quality, visitId: state.visit?.visitId }, actor?.id), rollRequired: gm && loc && e.access === 'gm' && !!findRelease(loc, { uuid: e.key, quality: e.quality, visitId: state.visit?.visitId }, actor?.id),
            trade, stored, released: acquiredFor(requests, actor?.id, e.key, state.visit.visitId), areaId: marketAreaOf(loc), visitId: state.visit.visitId, now: game.time.worldTime, routesOpen: loc?.routesOpen !== false, buyFactor: loc?.buyFactor ?? 100, hidden: !gm,
            modifier: gm && loc ? resolveModifier(loc.modifiers, { uuid: e.key, category: e.category, subcategory: e.subcategory, tags: e.tags, access: e.access }, { id: actor?.id, authorizations: loc.authorizations ?? [] }).modifier : null,
        });
        // goods with price and data; "only available" asks the market status (found / always), not the data
        const { availableOnly, ...dataFilter } = this.#filter;
        const matching = searchCatalog(all, { ...dataFilter, buyableOnly: true }, { sort: this.#sort, perPage: 100000 }).rows.map((e) => ({ e, v: rowView(e, ctx(e)) }));
        // quality filters look at the variants of an item (an item is listed once): "available" = at least one variant can be bought, "payable" = one is affordable
        const solarNow = Number(actor?.system?.solar ?? 0);
        const variantViews = (e) => variantsOf(e).map((x) => rowView(x, ctx(x)));
        const shown = matching.filter(({ e, v }) => {
            if (this.#filter.quality && !e.qualities.includes(this.#filter.quality)) return false;
            const views = this.#filter.quality ? [rowView(withQuality(e, this.#filter.quality), ctx(withQuality(e, this.#filter.quality)))] : e.qualities.length > 1 ? variantViews(e) : [v];
            if (availableOnly && !views.some((x) => canBuyStatus(x.status))) return false;
            if (this.#filter.payable && !views.some((x) => x.price != null && x.price <= solarNow)) return false;
            return true;
        });
        const PER = 50;
        const pages = Math.max(1, Math.ceil(shown.length / PER));
        this.#page = Math.min(Math.max(1, this.#page), pages);
        const found = { page: this.#page, pages, total: shown.length };
        const rows = shown.slice((this.#page - 1) * PER, this.#page * PER);
        this.#model = { all, ctx, trade, loc, actor, gm };
        const selEntry = all.find((e) => e.key === this.#sel) ?? null;
        // the chosen quality variant of the selected item: same entry, other quality (no copy, no roll)
        const selVariant = selEntry ? withQuality(selEntry, this.#qualityOf(selEntry)) ?? selEntry : null;
        const sel = selVariant ? { e: selVariant, v: rowView(selVariant, ctx(selVariant)), base: selEntry } : null;
        const chipClass = (s) => (['found', 'always'].includes(s) ? 'good' : ['unavailable', 'outOfStock', 'missingData'].includes(s) ? 'bad' : '');

        const nCart = cartCount(this.#cart);
        const tradeMode = modeFor(actor?.id ?? null);
        const adminCount = gm ? attentionCount() : 0;
        const header = `${heroHtml({ title: T('Title'), subtitle: loc ? [loc.worldName, loc.name !== loc.worldName ? loc.name : ''].filter(Boolean).join(', ') : T('None') })}<header><div><b>${esc(loc ? [loc.worldName, loc.name !== loc.worldName ? loc.name : ''].filter(Boolean).join(', ') : T('None'))}</b> <small>${esc(loc ? typeLabel(loc.worldType) : '')}</small></div>
            <div>${trade.ok ? `<span class="chip good">${esc(T('TradeOn'))}${gm ? ` · ${esc(profileLabel(trade.profile))}` : ''}</span>` : `<span class="chip bad">${esc(T(`Reason.${trade.reason}`))}</span>`}</div>
            <div><span class="chip ${tradeMode === 'open' ? 'good' : tradeMode === 'closed' ? 'bad' : ''}" title="${esc(T(`TradeMode.Tip.${tradeMode}`))}">${esc(T(`TradeMode.${tradeMode}`))}</span>${actor ? ` <span class="chip" title="${esc(T('Orders.BudgetTip'))}">${esc(T('Orders.Budget'))}: ${num(budgetOf(actor).free)}</span>${budgetOf(actor).count ? ` <span class="chip">${esc(T('Orders.OpenCount', { n: budgetOf(actor).count }))}</span>` : ''}` : ''}</div>
            <div><label>${esc(T('Character'))}</label> <select data-actor>${this.#actors().map((a) => `<option value="${a.id}" ${a.id === actor?.id ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
            <div class="nav"><button data-mode="buy" class="${this.#mode === 'buy' ? 'gold' : ''}">${esc(T('ModeBuy'))}</button><button data-mode="sell" class="${this.#mode === 'sell' ? 'gold' : ''}">${esc(T('ModeSell'))}</button><button data-mode="history" class="${this.#mode === 'history' ? 'gold' : ''}">${esc(T('ModeHistory'))}</button><button data-mode="services" class="${this.#mode === 'services' ? 'gold' : ''}">${esc(T('ModeServices'))}</button>${gm ? `<button data-mode="curios" class="${this.#mode === 'curios' ? 'gold' : ''}">${esc(T('ModeCurios'))}</button>` : ''}<button data-mode="requests" class="${this.#mode === 'requests' ? 'gold' : ''}">${esc(T('ModeRequests'))}${gm && pendingCount(storedRequests()) ? ` (${pendingCount(storedRequests())})` : ''}</button><button data-mode="orders" class="${this.#mode === 'orders' ? 'gold' : ''}">${esc(T('Orders.Mine'))}</button><button data-merchants title="${esc(T('Merchants.OpenTip'))}"><i class="fa-solid fa-store"></i></button><button data-refresh title="${esc(T('Refresh'))}"><i class="fa-solid fa-rotate"></i></button>${gm ? `<button data-admin>${esc(T('Admin.Title'))}${adminCount ? ` (${adminCount})` : ''}</button>` : ''}<button data-cart class="${nCart ? 'gold' : ''}" title="${esc(T('Cart'))}"><i class="fa-solid fa-cart-shopping"></i> ${nCart}</button>${gm ? `<button data-roll title="${esc(T('RollMarketTip'))}">${esc(T('RollMarket'))}</button><button data-auth title="${esc(T('AuthorizationsTip'))}">${esc(T('Authorizations'))}</button>` : ''}</div></header>`;

        const filters = `<aside>
            <h3>${esc(T('Filter'))}</h3>
            <label>${esc(T('Search'))}</label><input data-f="text" value="${esc(this.#filter.text)}">
            <label>${esc(T('CategoryLabel'))}</label><select data-f="category"><option value="">${esc(T('All'))}</option>${fac.categories.map((c) => `<option value="${c}" ${c === this.#filter.category ? 'selected' : ''}>${esc(T(`Category.${c}`))}</option>`).join('')}</select>
            <label>${esc(T('SortLabel'))}</label><select data-sort>${['name', 'price', 'priceDesc', 'tier'].map((s) => `<option value="${s}" ${s === this.#sort ? 'selected' : ''}>${esc(T(`Sort.${s}`))}</option>`).join('')}</select>
            <label>${esc(T('QualityLabel'))}</label><select data-f="quality"><option value="">${esc(T('All'))}</option>${['poor', 'common', 'good', 'best'].map((q) => `<option value="${q}" ${q === this.#filter.quality ? 'selected' : ''}>${esc(T(`Quality.${q}`))}</option>`).join('')}</select>
            <label><input type="checkbox" data-f="payable" style="width:auto" ${this.#filter.payable ? 'checked' : ''}> ${esc(T('PayableOnly'))}</label>
            <label><input type="checkbox" data-f="availableOnly" style="width:auto" ${this.#filter.availableOnly ? 'checked' : ''}> ${esc(T('BuyableOnly'))}</label></aside>`;

        const list = `<main>${rows.length ? rows.map(({ e, v }) => `<div class="item ${e.key === this.#sel ? 'is-sel' : ''}" data-item="${esc(e.key)}" style="grid-template-columns:40px 1fr auto;align-items:center">
              ${thumb(e.img)}<span>${esc(e.name)} <small>${esc(e.craftsmanship !== 'Common' ? e.craftsmanship : '')}</small><br><small>${esc([e.subcategory, e.weight ? `${e.weight} kg` : '', heavyShort(e)].filter(Boolean).join(' · '))}</small><br><span class="rar" style="color:${colourOf(v.tier)}" title="${esc(calcTip(v, gm))}">${esc(rarityLabel(v.tier))}</span>${e.access === 'gm' ? ` <span class="chip" title="${esc(T('AccessGmTip'))}">${esc(T('AccessGm'))}</span>` : ''}${gm && v.chance != null ? ` <small>${v.chance}%</small>` : ''}</span>
              <span style="text-align:right">${v.price != null ? `${num(v.price)} ${esc(T('Solar'))}` : '–'}<br><span class="chip ${chipClass(v.status)}">${esc(STATUS_TEXT(v.status))}</span></span></div>`).join('') : `<small>${esc(T('NoResults'))}</small>`}
            <div class="pager"><button data-page="-1" ${found.page <= 1 ? 'disabled' : ''}>‹</button><span>${found.page} / ${found.pages} <small>(${found.total})</small></span><button data-page="1" ${found.page >= found.pages ? 'disabled' : ''}>›</button></div></main>`;

        let detail = `<section><small>${esc(T('ChooseItem'))}</small></section>`;
        if (sel) {
            const { e, v } = sel;
            const canCheck = trade.ok && ['unchecked', 'retryPossible'].includes(v.status);
            const description = await this.#describe(e.uuid);
            const pf = await this.#profiles(e.uuid);
            detail = `<section><div style="display:flex;gap:8px;align-items:center">${e.img ? `<img class="thumb" style="width:56px;height:56px" src="${esc(e.img)}" alt="">` : ''}<h3 style="margin:0">${esc(e.name)}</h3> <button type="button" class="info" data-info="${esc(e.uuid)}" title="${esc(T('ItemCard'))}" aria-label="${esc(T('ItemCard'))}"><i class="fa-solid fa-circle-info"></i></button></div>
              <p>${esc(T(`Category.${e.category}`))}${e.subcategory ? ` · ${esc(e.subcategory)}` : ''}</p>
              ${heavyLine(e, actor) ? `<p class="heavy"><small>${esc(heavyLine(e, actor))}</small></p>` : ''}
              ${qualityTable(sel.base, this.#qualityOf(sel.base), ctx, storedStock(), state)}
              <p>${esc(T('ListPrice'))}: ${num(e.price)} ${esc(T('Solar'))}<br>${esc(T('PriceHere'))}: <b>${v.price != null ? num(v.price) : '–'}</b> ${esc(T('Solar'))}</p>
              ${calcTable(e, v, gm, trade)}
              <p><span class="chip ${chipClass(v.status)}">${esc(STATUS_TEXT(v.status))}</span>${v.retry && !v.retry.allowed && v.retry.remaining ? ` <small>${esc(T('RetryIn', remaining(v.retry.remaining)))}</small>` : ''}</p>
              ${e.tags.length ? `<p><small>${esc(e.tags.map((t) => T(`Tag.${t}`)).join(' · '))}</small></p>` : ''}
              <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="gold" data-check ${canCheck ? '' : 'disabled'}>${esc(T('CheckAvailability'))}</button>${trade.ok && ['outOfStock', 'retryPossible'].includes(v.status) ? `<button data-acq title="${esc(T('RequestAcquisitionTip'))}">${esc(T('RequestAcquisition'))}</button>` : ''}</div>
              ${pf.choice ? `<p><label>${esc(T('ProfileChoice'))}</label> <select data-profile>${pf.profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === pf.primary ? 'selected' : ''}>${esc(p.label)} · ${esc(p.damage)}${p.range != null ? ` · ${p.range} m` : ''} · DS ${p.penetration}</option>`).join('')}</select></p>` : ''}<div style="display:flex;gap:6px;margin-top:6px"><input type="number" min="1" value="1" data-qty style="width:60px" aria-label="${esc(T('Quantity'))}"><button data-add ${trade.ok && loc?.buyEnabled !== false && (canBuyStatus(v.status) || (!gm && v.status === 'unchecked')) ? '' : 'disabled'}>${esc(T('AddToCart'))}</button></div>${description ? `<div class="desc">${description}</div>` : ''}${gm && loc ? gmTools(e, loc, actor) : ''}</section>`;
        }
        const footer = `<footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer>`;
        if (this.#mode === 'orders') {
            const list = actor ? ordersOf(actor).sort((a, b) => b.request.createdAt - a.request.createdAt) : [];
            const b = actor ? budgetOf(actor) : { free: 0, reserved: 0, count: 0 };
            const body = list.length ? `<table class="calc" style="font-size:1em"><tr><td>${esc(T('Orders.Item'))}</td><td>${esc(T('Quality.Col.Quality'))}</td><td>${esc(T('Orders.Qty'))}</td><td>${esc(T('Orders.Quoted'))}</td><td>${esc(T('Orders.StatusCol'))}</td><td></td></tr>${list.map(({ request: r, state }) => {
                const st = r.withdrawn && !['delivered', 'rejected'].includes(state.status) ? 'cancelled' : state.status;
                const why = (state.reasons ?? []).map((x) => T(`Orders.Reason.${x}`)).join(', ') || state.rejected || '';
                return `<tr><td>${esc(r.name)}</td><td>${esc(T(`Quality.${r.quality}`))}</td><td>${r.quantity}</td><td>${r.quotedPrice != null ? num(r.quotedPrice) : '–'}</td><td><span class="chip ${st === 'conflict' || st === 'rejected' ? 'bad' : st === 'delivered' ? 'good' : ''}">${esc(T(`Orders.Status.${st}`))}</span>${why ? `<br><small>${esc(why)}</small>` : ''}</td><td>${CANCELLABLE.has(st) && !r.withdrawn ? `<button data-ordcancel="${esc(r.orderId)}">${esc(T('Orders.Cancel'))}</button>` : ''}${st === 'priceChanged' && state.offer ? `<button class="gold" data-ordprice="${esc(r.orderId)}">${esc(T('Orders.ConfirmPrice', { price: num(state.offer) }))}</button>` : ''}</td></tr>`;
            }).join('')}</table>` : `<small>${esc(T('Orders.None'))}</small>`;
            return `${CSS}<div class="dh-mf">${header}<div class="cols" style="grid-template-columns:19% 81%"><aside><h3>${esc(T('Orders.Mine'))}</h3><small>${esc(T('Orders.Hint'))}</small><p>${esc(T('Orders.Budget'))}: <b>${num(b.free)}</b><br><small>${esc(T('Orders.Reserved', { sum: num(b.reserved) }))}</small></p></aside><main>${body}</main></div><footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        }
        if (this.#mode === 'requests') {
            const mine = this.#actors().map((a) => a.id);
            const rows = visibleRequests(storedRequests(), { isGM: gm, actorIds: mine });
            const body = rows.length ? rows.map((r) => `<div class="item" style="grid-template-columns:1fr auto;align-items:center"><span><b>${esc(r.name)}</b> · ${esc(r.actorName)}<br><small>${esc(T(`AcqStatus.${r.status}`))}${r.roll != null ? ` · ${esc(T('AcqRoll', { roll: r.roll, target: r.target, degrees: r.status === 'success' ? r.dos : r.dof }))}` : ''}</small></span><span style="display:flex;gap:4px;align-items:center">${gm && r.status === 'pending' ? `<input type="number" step="10" min="-100" max="100" value="0" data-acqmod="${esc(r.id)}" style="width:62px" title="${esc(T('Modifier'))}"><button class="gold" data-approve="${esc(r.id)}">${esc(T('Approve'))}</button><button data-declinereq="${esc(r.id)}">${esc(T('Decline'))}</button>` : `<span class="chip ${r.status === 'success' ? 'good' : r.status === 'pending' ? '' : 'bad'}">${esc(T(`AcqStatus.${r.status}`))}</span>`}</span></div>`).join('') : `<small>${esc(T('NoRequests'))}</small>`;
            return `${CSS}<div class="dh-mf">${header}<div class="cols" style="grid-template-columns:19% 81%"><aside><h3>${esc(T('ModeRequests'))}</h3><small>${esc(T('RequestsHint'))}</small></aside><main>${body}</main></div><footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        }
        if (this.#mode === 'history') {
            const mine = this.#actors().map((a) => a.id);
            const rows = visibleTo(storedHistory(), { isGM: gm, actorIds: mine });
            const body = rows.length ? rows.map((e) => `<div class="item" style="grid-template-columns:1fr auto"><span><b>${esc(T(`Kind${e.kind}`))}</b> · ${esc(e.actorName)} <small>${esc(e.locationName)}</small><br><small>${esc(e.lines.map((l) => `${l.qty}× ${l.name}`).join(', '))}</small></span><span style="text-align:right">${e.kind === 'sell' ? '+' : '−'}${num(e.total)} ${esc(T('Solar'))}<br>${e.undoneAt != null ? `<span class="chip">${esc(T('Undone'))}</span>` : gm && e.kind !== 'service' ? `<button data-undo="${esc(e.id)}">${esc(T('Undo'))}</button>` : ''}</span></div>`).join('') : `<small>${esc(T('NoHistory'))}</small>`;
            return `${CSS}<div class="dh-mf">${header}<div class="cols" style="grid-template-columns:19% 81%"><aside><h3>${esc(T('ModeHistory'))}</h3><small>${esc(T('HistoryHint'))}</small></aside><main>${body}</main></div><footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        }
        if (this.#mode === 'services') return `${CSS}<div class="dh-mf">${header}${await this.#servicesView({ gm, loc, trade, actor })}<footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        if (this.#mode === 'curios' && gm) return `${CSS}<div class="dh-mf">${header}${await this.#curiosView()}<footer><span>${esc(T('Solar'))}: <b>${actor ? num(actor.system?.solar ?? 0) : '–'}</b></span></footer></div>`;
        if (this.#mode === 'sell') {
            const sales = storedSales();
            const text = String(this.#filter.text ?? '').toLowerCase();
            const owned = (actor?.items ?? []).filter((i) => TRADABLE_TYPES.includes(i.type) && Number(i.system?.price) > 0 && (!text || i.name.toLowerCase().includes(text)));
            const recordOf = (i) => Object.values(sales.records).find((r) => r.actorId === actor?.id && r.itemId === i.id) ?? null;
            const sellList = `<main>${owned.length ? owned.map((i) => { const r = recordOf(i); return `<div class="item ${i.id === this.#sellSel ? 'is-sel' : ''}" data-sellitem="${i.id}"><span>${esc(i.name)} <small>×${quantityOf(i)}${i.system?.equipped ? ` · ${esc(T('Equipped'))}` : ''}</small>${conditionChip(i)}</span><span>${r?.status === 'found' ? `<span class="chip good">${num(r.unit)} ${esc(T('Solar'))}</span>` : r ? `<span class="chip bad">${esc(T('NoBuyer'))}</span>` : ''}</span></div>`; }).join('') : `<small>${esc(T('NothingToSell'))}</small>`}</main>`;
            const si = owned.find((i) => i.id === this.#sellSel);
            let sellDetail = `<section><small>${esc(T('ChooseItem'))}</small></section>`;
            if (si) {
                const r = recordOf(si);
                const canSearch = trade.ok && loc?.sellEnabled !== false && !si.system?.equipped;
                sellDetail = `<section><h3>${esc(si.name)}</h3><p>${esc(T('ListPrice'))}: ${num(si.system.price)} ${esc(T('Solar'))}<br>${esc(T('Owned'))}: ${quantityOf(si)}${conditionLine(si)}</p>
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
        return `${CSS}<div class="dh-mf">${header}<div class="cols">${filters}${list}<div style="padding:0;border:0;margin:0;overflow:auto">${detail}</div></div>${footer}</div>`;
    }

    _replaceHTML(html, content) {
        content.innerHTML = html;
        const q = (s) => content.querySelectorAll(s);
        // filters react at once: selects and the checkbox on change, text and number while typing (the focus and caret are kept)
        let timer = null;
        q('[data-f]').forEach((el) => {
            const apply = () => {
                const k = el.dataset.f;
                this.#filter[k] = el.type === 'checkbox' ? el.checked : el.value;
                this.#page = 1;
                this.#refocus = el.matches('input:not([type=checkbox])') ? { f: el.dataset.f, pos: el.selectionStart } : null;
                this.render();
            };
            if (el.matches('input:not([type=checkbox])')) el.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(apply, 180); });
            else el.addEventListener('change', apply);
        });
        if (this.#refocus) {
            const el = content.querySelector(this.#refocus.sel ?? `[data-f="${this.#refocus.f}"]`);
            if (el) {
                el.focus();
                try { el.setSelectionRange(this.#refocus.pos, this.#refocus.pos); } catch { /* number inputs have no caret */ }
            }
            this.#refocus = null;
        }
        q('[data-sort]').forEach((el) => el.addEventListener('change', () => { this.#sort = el.value; this.render(); }));
        q('[data-actor]').forEach((el) => el.addEventListener('change', () => { this.#actorId = el.value; this.render(); }));
        // the info icon opens the item card (sheet of the compendium item) without selecting the row
        q('[data-info]').forEach((el) => el.addEventListener('click', async (ev) => {
            ev.stopPropagation();
            try {
                const doc = await fromUuid(el.dataset.info);
                if (!doc?.sheet) throw new Error('no sheet');
                doc.sheet.render(true);
            } catch {
                ui.notifications?.warn(T('ItemCardFailed'));
            }
        }));
        q('[data-item]').forEach((el) => el.addEventListener('click', () => { this.#sel = el.dataset.item; this.render(); }));
        q('[data-page]').forEach((el) => el.addEventListener('click', () => { this.#page += Number(el.dataset.page); this.render(); }));
        q('[data-add]').forEach((el) => el.addEventListener('click', () => {
            const e = this.#all?.find((x) => x.key === this.#sel);
            const qty = Math.trunc(Number(content.querySelector('[data-qty]')?.value));
            // a weapon with two profiles: ONE purchase, the chosen profile is part of the cart line (variant "standard#two-handed")
            const profile = content.querySelector('[data-profile]')?.value || null;
            const label = profile ? content.querySelector(`[data-profile] option[value="${profile}"]`)?.textContent : '';
            const ev = e ? withQuality(e, this.#qualityOf(e)) ?? e : null;
            const qName = ev && ev.qualities.length > 1 ? `${ev.name} · ${T(`Quality.${ev.quality}`)}` : ev?.name;
            if (ev) this.#cart = addLine(this.#cart, { key: ev.key, variant: profile ? `${ev.variant}#${profile}` : ev.variant, name: profile ? `${qName} (${label})` : qName, qty });
            this.render();
        }));
        q('[data-cart]').forEach((el) => el.addEventListener('click', () => this.#openCart()));
        q('[data-roll]').forEach((el) => el.addEventListener('click', () => requestPreroll()));
        q('[data-svc]').forEach((el) => el.addEventListener(el.matches('input') ? 'input' : 'change', () => { this.#svc[el.dataset.svc] = el.value; this.#refocus = el.matches('input') ? { sel: `[data-svc="${el.dataset.svc}"]`, pos: el.selectionStart } : null; this.render(); }));
        q('[data-service]').forEach((el) => el.addEventListener('click', () => this.#bookService(el.dataset.service, el)));
        q('[data-curio-roll]').forEach((el) => el.addEventListener('click', async () => { const r = await rollCurio(); if (r) { this.#curio = { n: r.n, key: r.curio.key }; this.render(); } }));
        q('[data-curio-pick]').forEach((el) => el.addEventListener('change', async () => { const list = await curioList(); const n = Number(el.value) || null; this.#curio = { n, key: n ? list?.get(n)?.key ?? null : null }; this.render(); }));
        q('[data-curio-give]').forEach((el) => el.addEventListener('click', async () => { el.disabled = true; const a = this.#actor(); if (a && this.#curio.key) await giveCurio({ actor: a, key: this.#curio.key }); this.render(); }));
        q('[data-refresh]').forEach((el) => el.addEventListener('click', () => { this.#model = null; this.render(); }));
        q('[data-admin]').forEach((el) => el.addEventListener('click', async () => (await import('./market-admin.mjs')).MarketAdmin.open()));
        q('[data-merchants]').forEach((el) => el.addEventListener('click', () => this.#openMerchants()));
        q('[data-ordcancel]').forEach((el) => el.addEventListener('click', async () => { el.disabled = true; await cancelOrder(this.#actor(), el.dataset.ordcancel); this.render(); }));
        q('[data-ordprice]').forEach((el) => el.addEventListener('click', async () => { el.disabled = true; await confirmPrice(this.#actor(), el.dataset.ordprice); this.render(); }));
        q('[data-mode]').forEach((el) => el.addEventListener('click', () => { this.#mode = el.dataset.mode; this.render(); }));
        q('[data-sellitem]').forEach((el) => el.addEventListener('click', () => { this.#sellSel = el.dataset.sellitem; this.render(); }));
        q('[data-sale]').forEach((el) => el.addEventListener('click', async () => {
            const actor = this.#actor();
            const itemId = this.#sellSel;
            if (!actor || !itemId) return;
            el.disabled = true;
            const rec = Object.values(storedSales().records).find((r) => r.actorId === actor.id && r.itemId === itemId);
            const what = el.dataset.sale;
            if (what === 'push' && rec) {
                // every further halving needs an explicit confirmation: it costs half the price again
                const next = sellOffer({ listPrice: rec.listPrice, craftsmanship: rec.craftsmanship, condition: rec.condition, factorPercent: this.#model?.loc?.sellFactor ?? 100, pushes: rec.pushes + 1, itemTier: rec.tier });
                const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Push') }, content: `<p>${esc(T('PushConfirm', { price: num(next.unit * rec.qty), stage: rarityLabel(next.buyerTier) }))}</p>`, rejectClose: false });
                if (!ok) return (el.disabled = false);
                return requestSale('sale-push', actor, { saleId: rec.id, expectPushes: Number(el.dataset.pushes) });
            }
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
        q('[data-acq]').forEach((el) => el.addEventListener('click', () => { el.disabled = true; requestAcquisition({ actor: this.#actor(), uuid: this.#sel, quality: (() => { const b = this.#model?.all.find((x) => x.key === this.#sel); return b ? this.#qualityOf(b) : 'common'; })() }); }));
        q('[data-approve]').forEach((el) => el.addEventListener('click', () => {
            const mod = Math.trunc(Number(content.querySelector(`[data-acqmod="${el.dataset.approve}"]`)?.value)) || 0;
            el.disabled = true;
            approveAcquisition(el.dataset.approve, mod);
        }));
        q('[data-declinereq]').forEach((el) => el.addEventListener('click', () => { el.disabled = true; declineAcquisition(el.dataset.declinereq); }));
        q('[data-check]').forEach((el) => el.addEventListener('click', () => { el.disabled = true; const e = this.#all?.find((x) => x.key === this.#sel); requestCheck({ item: { uuid: this.#sel }, actor: this.#actor(), quality: e ? this.#qualityOf(e) : null }); }));
        q('[data-quality]').forEach((el) => el.addEventListener('click', () => { this.#qual[this.#sel] = el.dataset.quality; this.render(); }));
    }

    #svc = { text: '', category: '', quality: '' };
    #curio = { n: null, key: null };

    /** The services: a transaction, no inventory, no stock, no resale. Fixed prices are charged, quotes are named by the GM, blocked ones never */
    async #servicesView({ gm, loc, trade, actor }) {
        const all = await serviceList();
        const f = this.#svc;
        const text = f.text.trim().toLowerCase();
        const rows = all.filter((s) => (!f.category || s.category === f.category) && (!f.quality || s.quality === f.quality) && (!text || `${s.name} ${s.world}`.toLowerCase().includes(text)));
        const balance = Number(actor?.system?.solar) || 0;
        const body = rows.map((s) => {
            const plan = planService(s, { tradeOk: trade.ok, buyEnabled: loc?.buyEnabled, worldType: loc?.worldType ?? null, isGM: gm, quote: s.mode === 'quote' ? 1 : null, balance: Number.MAX_SAFE_INTEGER });
            const reason = plan.ok ? '' : plan.reason;
            const price = s.mode === 'fixed' ? `${num(s.price)} ${esc(T('Solar'))}` : s.mode === 'quote' ? `<span class="chip">${esc(T('Service.Quote'))}</span> <small>${esc(s.priceText)}</small>` : `<span class="chip bad">${esc(T('Service.Blocked'))}</span>`;
            const can = !!actor && plan.ok && (s.mode === 'quote' || s.price <= balance);
            const why = reason ? T(`Service.Refused.${reason}`, { service: s.name, price: '' }) : s.mode === 'fixed' && s.price > balance ? T('Service.Refused.funds', { service: s.name, price: s.price }) : '';
            return `<div class="item" style="grid-template-columns:1fr auto;align-items:center"><span><b>${esc(s.service || s.name)}</b> <small>${esc(s.category)}${s.quality ? ` · ${esc(s.quality)}` : ''}${s.world ? ` · ${esc(s.world)}` : ''}</small>${why ? `<br><small>${esc(why)}</small>` : ''}</span><span style="display:flex;gap:6px;align-items:center;text-align:right">${price}<button class="gold" data-service="${esc(s.key)}" ${can ? '' : 'disabled'}>${esc(T('Service.Book'))}</button></span></div>`;
        }).join('') || `<small>${esc(T('Service.None'))}</small>`;
        const cats = [...new Set(all.map((s) => s.category))];
        const quals = [...new Set(all.map((s) => s.quality).filter(Boolean))];
        const aside = `<aside><h3>${esc(T('ModeServices'))}</h3><small>${esc(T('Service.Hint'))}</small><label>${esc(T('Search'))}</label><input data-svc="text" value="${esc(f.text)}"><label>${esc(T('CategoryLabel'))}</label><select data-svc="category"><option value="">${esc(T('All'))}</option>${cats.map((c) => `<option ${c === f.category ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><label>${esc(T('Service.Quality'))}</label><select data-svc="quality"><option value="">${esc(T('All'))}</option>${quals.map((c) => `<option ${c === f.quality ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></aside>`;
        return `<div class="cols" style="grid-template-columns:22% 78%">${aside}<main>${body}</main></div>`;
    }

    /** Curios (GM only): roll the D100 table or pick an entry, hand it to the selected character. No trade. */
    async #curiosView() {
        const list = await curioList();
        if (!list) return `<div class="cols"><main><small>${esc(T('Curio.Incomplete'))}</small></main></div>`;
        const cur = this.#curio.n ? list.get(this.#curio.n) : null;
        const options = [...list.values()].map((c) => `<option value="${c.d100}" ${c.d100 === this.#curio.n ? 'selected' : ''}>${String(c.d100).padStart(2, '0')} · ${esc(c.name)}</option>`).join('');
        return `<div class="cols" style="grid-template-columns:100%"><main><h3>${esc(T('ModeCurios'))}</h3><p><small>${esc(T('Curio.Hint'))}</small></p>
            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center"><button class="gold" data-curio-roll>${esc(T('Curio.Roll'))}</button><select data-curio-pick><option value="">${esc(T('Curio.Pick'))}</option>${options}</select>
            ${cur ? `<b>${String(cur.d100).padStart(2, '0')} · ${esc(cur.name)}</b> <button class="gold" data-curio-give ${this.#actorId ? '' : 'disabled'}>${esc(T('Curio.Give'))}</button>` : ''}</div></main></div>`;
    }

    /** The profiles of a weapon (see rules/market/mrg.mjs), kept per item */
    #pf = new Map();
    async #profiles(uuid) {
        if (!this.#pf.has(uuid)) {
            const doc = await fromUuid(uuid).catch(() => null);
            this.#pf.set(uuid, doc ? profilesOf(doc) : { choice: false, profiles: [], primary: null });
        }
        return this.#pf.get(uuid);
    }

    /** The description of an item, enriched (links, formatting), kept per item */
    async #describe(uuid) {
        if (this.#desc.has(uuid)) return this.#desc.get(uuid);
        let html = '';
        try {
            const doc = await fromUuid(uuid);
            const raw = doc?.system?.description?.value ?? doc?.system?.description ?? '';
            if (typeof raw === 'string' && raw.trim()) {
                const editor = foundry.applications?.ux?.TextEditor?.implementation ?? globalThis.TextEditor;
                html = editor?.enrichHTML ? await editor.enrichHTML(raw, { async: true }) : esc(raw);
            }
        } catch {
            html = '';
        }
        this.#desc.set(uuid, html);
        return html;
    }

    /** The lines of the cart with price and status now */
    #cartModel() {
        const m = this.#model;
        const rows = this.#cart.lines.map((l) => {
            const base = m?.all.find((x) => x.key === l.key);
            const e = base ? withQuality(base, qualityOfVariant(l.variant)) ?? base : null;
            const v = e ? rowView(e, m.ctx(e)) : null;
            return { l, e, v, sum: v?.price != null ? v.price * l.qty : null, ok: !!v && (canBuyStatus(v.status) || (!m.gm && v.status === 'unchecked')) && v.price != null };
        });
        const total = rows.reduce((n, r) => n + (r.sum ?? 0), 0);
        const buyable = !!m && rows.length > 0 && rows.every((r) => r.ok) && m.trade.ok && m.loc?.buyEnabled !== false && total <= (m.actor?.system?.solar ?? 0);
        const orderable = !!m && rows.length > 0 && rows.every((r) => r.ok) && m.trade.ok;
        return { rows, total, buyable, orderable };
    }

    #cartHtml() {
        const { rows, total } = this.#cartModel();
        const actor = this.#model?.actor;
        return `${CSS}<div class="dh-mf" style="display:block;min-width:0;min-height:0">${rows.length ? rows.map((r) => `<div style="display:flex;gap:6px;align-items:center;margin-bottom:4px">${thumb(r.e?.img)}<span style="flex:1">${esc(r.l.name)}${r.ok ? '' : ` <span class="chip bad">${esc(T('RowStatus.unavailable'))}</span>`}</span><input type="number" min="1" value="${r.l.qty}" data-cartqty="${esc(r.l.key)}|${esc(r.l.variant)}" style="width:60px"><span style="min-width:60px;text-align:right">${r.sum != null ? num(r.sum) : '–'}</span><button data-remove="${esc(r.l.key)}|${esc(r.l.variant)}" title="${esc(T('Remove'))}">×</button></div>`).join('') : `<small>${esc(T('CartEmpty'))}</small>`}
          <p style="text-align:right">${esc(T('Total'))}: <b>${num(total)}</b> ${esc(T('Solar'))} <small>(${esc(T('Solar'))}: ${actor ? num(actor.system?.solar ?? 0) : '–'})</small></p></div>`;
    }

    /** The cart as a modal dialog: change quantities, remove, buy */
    async #openCart() {
        const { DialogV2 } = foundry.applications.api;
        const self = this;
        await DialogV2.wait({
            window: { title: T('Cart'), icon: 'fa-solid fa-cart-shopping' },
            position: { width: 560 },
            modal: true,
            rejectClose: false,
            content: `<div class="dh-cart">${this.#cartHtml()}</div>`,
            buttons: [
                ...(modeFor(this.#actor()?.id) === 'open' ? [{ action: 'buy', label: T('Buy'), icon: 'fa-solid fa-coins', default: true, callback: () => self.#buy() }] : []),
                ...(modeFor(this.#actor()?.id) !== 'closed' ? [{ action: 'order', label: T('Orders.Place'), icon: 'fa-solid fa-file-signature', callback: () => self.#placeOrders() }] : []),
                { action: 'close', label: T('Close') },
            ],
            render: (event, dialog) => {
                const root = dialog.element;
                const paint = () => {
                    root.querySelector('.dh-cart').innerHTML = this.#cartHtml();
                    const buyBtn = root.querySelector('[data-action=buy]');
                    if (buyBtn) buyBtn.disabled = !this.#cartModel().buyable;
                    const ordBtn = root.querySelector('[data-action=order]');
                    if (ordBtn) ordBtn.disabled = !this.#cartModel().orderable;
                    root.querySelectorAll('[data-cartqty]').forEach((el) => el.addEventListener('change', () => { const [k, v] = el.dataset.cartqty.split('|'); this.#cart = setQty(this.#cart, k, v, Math.trunc(Number(el.value))); paint(); this.render(); }));
                    root.querySelectorAll('[data-remove]').forEach((el) => el.addEventListener('click', () => { const [k, v] = el.dataset.remove.split('|'); this.#cart = removeLine(this.#cart, k, v); paint(); this.render(); }));
                };
                paint();
            },
        });
    }

    /** One service: asks for confirmation (and, for a quote service, for the price the GM names), then requests the booking once */
    async #bookService(key, button) {
        const actor = this.#actor();
        const service = (await serviceList()).find((s) => s.key === key);
        if (!actor || !service) return;
        const { DialogV2 } = foundry.applications.api;
        let quote = null;
        if (service.mode === 'quote') {
            const v = await DialogV2.prompt({ window: { title: service.name }, content: `<p>${esc(T('Service.QuoteAsk', { service: service.name, text: service.priceText }))}</p><input type="number" name="quote" min="1" step="1" style="width:100%">`, ok: { label: T('Service.Book'), callback: (e, b) => Number(b.form.elements.quote.value) }, rejectClose: false }).catch(() => null);
            if (!Number.isSafeInteger(v) || v < 1) return;
            quote = v;
        } else if (!(await DialogV2.confirm({ window: { title: service.name }, content: `<p>${esc(T('Service.Confirm', { service: service.name, price: num(service.price), who: actor.name }))}</p>`, rejectClose: false }))) return;
        if (button) button.disabled = true;
        requestService({ actor, serviceKey: key, quote });
        setTimeout(() => this.render(), 600);
    }

    /** An unbinding order for every line (nothing is booked; the GM processes it) */
    async #placeOrders() {
        const actor = this.#actor();
        const model = this.#cartModel();
        if (!actor || !model.orderable) return;
        let failed = null;
        for (const r of model.rows) {
            const res = await placeOrder({ actor, entry: { uuid: r.l.key, name: r.l.name }, quality: qualityOfVariant(r.l.variant), quantity: r.l.qty, quotedPrice: r.v.price });
            if (!res.ok) { failed = res.reason; break; }
            this.#cart = removeLine(this.#cart, r.l.key, r.l.variant);
        }
        if (failed) ui.notifications.warn(T(`Orders.PlaceRefused.${failed}`));
        else ui.notifications.info(T('Orders.Placed'));
        this.#mode = failed ? this.#mode : 'orders';
        this.render();
    }

    async #openMerchants() {
        const actor = this.#actor();
        const list = openMerchantsFor(actor?.id);
        if (!list.length) return ui.notifications.info(T('Merchants.NoneOpen'));
        const { MerchantWindow } = await import('./merchant-window.mjs');
        if (list.length === 1) return MerchantWindow.open(list[0].id);
        const id = await foundry.applications.api.DialogV2.wait({ window: { title: T('Merchants.Title') }, rejectClose: false, content: `<p>${esc(T('Merchants.Pick'))}</p>`, buttons: list.map((m) => ({ action: m.id, label: m.name, callback: () => m.id })) });
        if (id) MerchantWindow.open(id);
    }

    #buy() {
        const actor = this.#actor();
        if (!actor || !this.#cart.lines.length || !this.#cartModel().buyable) return;
        this.#orderId ??= foundry.utils.randomID(16);
        const id = this.#orderId;
        this.#orderId = null;
        const lines = this.#cart.lines.map((l) => ({ key: l.key, name: l.name, qty: l.qty, quality: qualityOfVariant(l.variant), profile: l.variant.includes('#') ? l.variant.split('#')[1] : null }));
        this.#cart = emptyCart();
        requestOrder({ actor, lines, orderId: id });
        this.render();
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
        Hooks.on('updateSetting', (s) => [`${SYSTEM_ID}.${AVAILABILITY}`, `${SYSTEM_ID}.${SALES}`, `${SYSTEM_ID}.${HISTORY}`, `${SYSTEM_ID}.${REQUESTS}`].includes(s.key) && again());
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

const rarityLabel = (tier) => (tier ? T(`Tier.${tier}`) : '–');
const signed = (n) => (n > 0 ? `+${n}` : String(n));

/** The steps of the calculation as lines [label, value] (the GM sees the local modifier and the chance, a player only the public part) */
function calcLines(e, v, gm, trade) {
    const c = v.calc;
    const lines = [[T('Calc.base'), rarityLabel(e.baseTier)]];
    if (!c) return lines;
    if (gm && c.fixedIndex !== null) lines.push([T('Calc.fixed'), rarityLabel(STAGES[c.fixedIndex])]);
    lines.push([T('Calc.craft'), `${e.craftsmanship} (${signed(c.craftShift)})`]);
    if (gm && c.steps) lines.push([T('Calc.local'), signed(c.steps)]);
    if (c.clamped) lines.push([T('Calc.limit'), `${c.raw} → ${v.index}`]);
    lines.push([T('Calc.effective'), rarityLabel(v.tier)]);
    if (gm && trade?.ok) {
        lines.push([T('Calc.profile'), profileLabel(trade.profile)]);
        if (v.chance != null) lines.push([T('Calc.chance'), `${v.chance} %`]);
    }
    return lines;
}
const calcTip = (v, gm) => (v.calc ? `${T('Calc.title')}: ${rarityLabel(v.tier)}${gm && v.chance != null ? ` · ${v.chance} %` : ''}` : '');
const calcTable = (e, v, gm, trade) => `<p style="margin:4px 0"><small>${esc(T('Calc.title'))}</small></p><table class="calc">${calcLines(e, v, gm, trade).map(([k, val]) => `<tr><td>${esc(k)}</td><td${k === T('Calc.effective') ? ` style="color:${colourOf(v.tier)}"` : ''}>${esc(val)}</td></tr>`).join('')}</table>${e.access === 'gm' ? `<p><span class="chip" title="${esc(T('AccessGmTip'))}">${esc(T('AccessGm'))}</span></p>` : ''}<p><small>${esc(T('Availability'))} (DH2): ${esc(e.availability ? rarityLabel(normalizeStage(e.availability)) : '–')}</small></p>`;

const thumb = (img) => (img ? `<img class="thumb" src="${esc(img)}" alt="" loading="lazy">` : '<span class="thumb"></span>');

const remaining = (s) => {
    const total = Math.max(0, Math.ceil(s / 60));
    return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
};
