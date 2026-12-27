/** Manufactorum 2.0: the window of a local merchant for the players (compact, dark / gold). No quality choice, no rolls, no global orders. */
import { tr } from '../i18n.mjs';
import { heroHtml } from '../ui/imperial.mjs';
import { accountOf } from '../actions/transfers-view.mjs';
import { available, mayUse, unitPrice } from '../rules/market/merchants.mjs';
import { hasGM } from '../actions/gm-executor.mjs';
import { merchantById, offerFor, onMerchantsChanged, requestMerchantPurchase, requestMerchantSale, sellableItems, visibleMerchants } from './merchant-service.mjs';

const { ApplicationV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const num = (n) => new Intl.NumberFormat(game.i18n?.lang || 'en').format(n);

const CSS = `<style>
.dh-mw{background:#1B1B1B;color:#E5E1D8;font-size:13px;padding:8px;display:grid;gap:6px}
.dh-mw .head{display:flex;gap:10px;align-items:center;background:#242424;border:1px solid #625F59;padding:6px}
.dh-mw .head img{width:48px;height:48px;object-fit:cover;border:1px solid #C4A962}.dh-mw b{color:#C4A962}.dh-mw small{color:#AAA69E}
.dh-mw table{width:100%;border-collapse:collapse}.dh-mw td{border-bottom:1px solid #625F59;padding:4px;vertical-align:middle}
.dh-mw button{background:#242424;color:#E5E1D8;border:1px solid #C4A962;cursor:pointer;width:auto;height:auto;padding:2px 9px;margin:0}.dh-mw button:disabled{opacity:.45;cursor:not-allowed;border-color:#625F59}
.dh-mw input[type=number]{width:3.6rem;background:#1B1B1B;color:#E5E1D8;border:1px solid #625F59}
.dh-mw .warn{color:#C4A962}
</style>`;

export class MerchantWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { classes: ['dh-ui', 'dh-dialog', 'dh-imperial'], position: { width: 600, height: 'auto' }, window: { title: 'DH2.Market.Merchants.Window', resizable: true } };
    #id = null;
    #preview = false;
    #actorId = null;
    #unhook = null;

    static open(id, { preview = false } = {}) {
        const key = `dh-merchant-${id}`;
        const w = foundry.applications.instances.get(key) ?? new MerchantWindow({ id: key });
        w.#id = id;
        w.#preview = preview && game.user.isGM;
        return w.render({ force: true });
    }

    /** The characters this user can buy with */
    #actors() {
        return game.actors.filter((a) => a.type === 'acolyte' && (game.user.isGM || a.testUserPermission(game.user, 'OWNER')));
    }

    async _renderHTML() {
        const m = merchantById(this.#id);
        const actors = this.#actors();
        this.#actorId = actors.some((a) => a.id === this.#actorId) ? this.#actorId : (game.user.character?.id ?? actors[0]?.id ?? null);
        const actor = game.actors.get(this.#actorId);
        if (!m) return `${CSS}<div class="dh-mw"><p>${esc(T('Merchants.Gone'))}</p></div>`;
        const use = this.#preview ? { ok: true } : mayUse(m, actor?.id);
        const balance = Number(accountOf(actor)?.balance) || 0;
        const readOnly = !hasGM() || this.#preview;
        const body = await Promise.all(m.rows.map(async (r) => {
            const source = await fromUuid(r.uuid).catch(() => null);
            const list = Number(source?.system?.price) || 0;
            const unit = unitPrice(m, r, list);
            const left = actor ? available(r, actor.id) : 0;
            const gone = left !== null && left < 1;
            const off = readOnly || !use.ok || unit === null || gone || !source || (unit > 0 && unit > balance);
            const stock = r.unlimited ? '∞' : String(r.quantity);
            return `<tr><td><img src="${esc(r.img || source?.img || '')}" alt="" width="30" height="30" style="object-fit:cover"></td>
              <td>${esc(r.name || source?.name)} <small>${esc(tr(`DH2.Market.Quality.${r.quality}`))}</small>${r.description ? `<br><small>${esc(r.description)}</small>` : ''}</td>
              <td>${unit === null ? '–' : unit === 0 ? esc(T('Merchants.Price.free')) : `${num(unit)} ☉`}</td><td>${esc(stock)}${r.perCharLimit ? ` <small>(≤${r.perCharLimit})</small>` : ''}</td>
              <td><input type="number" min="1" value="1" data-qty="${esc(r.id)}" ${off ? 'disabled' : ''}> <button type="button" data-buy="${esc(r.id)}" ${off ? 'disabled' : ''}>${esc(T('Merchants.Buy'))}</button></td></tr>`;
        }));
        const picker = actors.length > 1 ? `<select data-actor>${actors.map((a) => `<option value="${a.id}" ${a.id === this.#actorId ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select>` : esc(actor?.name ?? '');
        const note = this.#preview ? T('Merchants.PreviewNote') : !use.ok ? T(`Merchants.Refused.${use.reason}`) : !hasGM() ? T('Merchants.NoGm') : '';
        return `${CSS}<div class="imp-wrap">${heroHtml({ title: m.name })}<div class="dh-mw">
          <div class="head">${m.portrait ? `<img src="${esc(m.portrait)}" alt="">` : ''}<div style="flex:1"><b>${esc(m.name)}</b><br><small>${esc(m.description)}</small></div>
            <div style="text-align:right">${picker}<br><b>${num(balance)} ☉</b></div></div>
          ${note ? `<p class="warn">${esc(note)}</p>` : ''}
          ${sellHtml(m, actor, use, readOnly)}
          <table>${body.join('') || `<tr><td><small>${esc(T('Merchants.Empty'))}</small></td></tr>`}</table></div></div>`;
    }

    _replaceHTML(html, content) {
        content.innerHTML = html;
        content.querySelector('[data-actor]')?.addEventListener('change', (e) => { this.#actorId = e.target.value; this.render(); });
        content.querySelectorAll('[data-sell]').forEach((el) => el.addEventListener('click', () => {
            const qty = Number(content.querySelector(`[data-sellqty="${el.dataset.sell}"]`)?.value);
            const actor = game.actors.get(this.#actorId);
            if (!actor || !Number.isSafeInteger(qty) || qty < 1) return;
            el.disabled = true;
            requestMerchantSale({ actor, merchantId: this.#id, itemId: el.dataset.sell, qty });
        }));
        content.querySelectorAll('[data-buy]').forEach((el) => el.addEventListener('click', () => {
            const qty = Number(content.querySelector(`[data-qty="${el.dataset.buy}"]`)?.value);
            const actor = game.actors.get(this.#actorId);
            if (!actor || !Number.isSafeInteger(qty) || qty < 1) return;
            el.disabled = true; // one click, one request (the executor also runs an operation id once)
            requestMerchantPurchase({ actor, merchantId: this.#id, rowId: el.dataset.buy, qty });
        }));
    }
    _onRender() { this.#unhook ??= onMerchantsChanged(() => this.rendered && this.render()); }
    _onClose() { this.#unhook?.(); this.#unhook = null; }
}

/** The "sell to the merchant" part: only when the merchant buys, with its purse; the offer shown is the one the executor decides again */
function sellHtml(m, actor, use, readOnly) {
    if (!m.buyIn || !actor || !use.ok) return '';
    const rows = sellableItems(actor).map((i) => {
        const o = offerFor(m, actor, i, 1);
        return `<tr><td>${esc(i.name)} <small>${esc(i.system?.craftsmanship ?? '')}</small></td><td>${o.ok ? `${num(o.unit)} ☉` : `<small>${esc(T(`Refused.${o.reason}`))}</small>`}</td>
          <td><input type="number" min="1" max="${Math.max(1, Number(i.system?.quantity) || 1)}" value="1" data-sellqty="${esc(i.id)}" ${o.ok && !readOnly ? '' : 'disabled'}> <button type="button" data-sell="${esc(i.id)}" ${o.ok && !readOnly ? '' : 'disabled'}>${esc(T('Merchants.Sell'))}</button></td></tr>`;
    }).join('');
    return `<details><summary><b>${esc(T('Merchants.SellTitle'))}</b> <small>${m.budget === null ? '' : esc(T('Merchants.Purse', { n: num(m.budget) }))}</small></summary><table>${rows || `<tr><td><small>${esc(T('Merchants.NothingToSell'))}</small></td></tr>`}</table></details>`;
}

/** Player: which merchants can I visit now */
export const openMerchantsFor = (actorId) => visibleMerchants(actorId).filter((m) => m.open && m.active);
