/** Manufactorum 2.0: the "Local merchants" tab of the market administration (GM): list, configuration, assortment with drag & drop, random assortment */
import { tr } from '../i18n.mjs';
import { QUALITIES } from '../rules/market/craftsmanship.mjs';
import * as M from '../rules/market/merchants.mjs';
import { candidatesOfType, duplicateMerchant, merchantById, merchants, newMerchant, newRowId, removeMerchant, rowFromUuid, saveMerchant, setOpen, listPriceOf } from './merchant-service.mjs';

const { DialogV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
let selected = null;
/** The edited merchant lives in the form until "Save": a re-render of the window keeps what was typed */
let draft = null;

export function merchantTab() {
    const all = Object.values(merchants().byId);
    if (selected && !merchantById(selected)) selected = null;
    selected ??= all[0]?.id ?? null;
    if (draft && draft.id !== selected) draft = null;
    const m = draft ?? (selected ? merchantById(selected) : null);
    const list = all.map((x) => `<div style="padding:3px;border:1px solid ${x.id === selected ? 'var(--ds-accent)' : 'transparent'};cursor:pointer" data-m-select="${esc(x.id)}"><i class="fa-solid ${x.open ? 'fa-store' : 'fa-store-slash'}"></i> ${esc(x.name)} <small>${x.open ? esc(T('Merchants.Open')) : esc(T('Merchants.Closed'))}</small></div>`).join('');
    return `<div style="display:grid;grid-template-columns:24% 1fr;gap:10px">
        <aside><h3>${esc(T('Merchants.Title'))}</h3>${list || `<small>${esc(T('Merchants.None'))}</small>`}
          <div class="bar"><button type="button" data-m-act="new">${esc(T('Merchants.New'))}</button></div></aside>
        <div>${m ? editor(m) : `<small>${esc(T('Merchants.Pick'))}</small>`}</div></div>`;
}

const qualitySelect = (name, value) => `<select name="${name}">${QUALITIES.map((q) => `<option value="${q}" ${q === value ? 'selected' : ''}>${esc(tr(`DH2.Market.Quality.${q}`))}</option>`).join('')}</select>`;

function editor(m) {
    const actors = game.actors.filter((a) => a.type === 'acolyte');
    const rows = m.rows.map((r) => `<tr data-row="${esc(r.id)}">
        <td><img src="${esc(r.img)}" alt="" width="28" height="28" style="object-fit:cover"></td>
        <td>${esc(r.name)}<br><small>${esc(r.uuid)}</small><input type="hidden" name="uuid" value="${esc(r.uuid)}"><input type="hidden" name="name" value="${esc(r.name)}"><input type="hidden" name="img" value="${esc(r.img)}"></td>
        <td>${qualitySelect('quality', r.quality)}</td>
        <td><input type="number" name="quantity" min="0" value="${r.quantity}" style="width:4.5rem" ${r.unlimited ? 'disabled' : ''}><br><label><input type="checkbox" name="unlimited" ${r.unlimited ? 'checked' : ''}> ${esc(T('Merchants.Unlimited'))}</label></td>
        <td><select name="priceMode">${M.PRICE_MODES.map((p) => `<option value="${p}" ${p === r.priceMode ? 'selected' : ''}>${esc(T(`Merchants.Price.${p}`))}</option>`).join('')}</select><br><input type="number" name="fixedPrice" min="0" value="${r.fixedPrice}" style="width:5.5rem" ${r.priceMode === 'fixed' ? '' : 'disabled'} title="${esc(T('Merchants.FixedHint'))}"></td>
        <td><input type="number" name="perCharLimit" min="0" value="${r.perCharLimit}" style="width:4rem" title="${esc(T('Merchants.LimitHint'))}"></td>
        <td><input name="description" value="${esc(r.description)}" maxlength="400"></td>
        <td><button type="button" data-m-row="dup">⧉</button> <button type="button" data-m-row="del">✕</button></td></tr>`).join('');
    return `<form data-m-form="${esc(m.id)}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 12px">
        <label>${esc(T('Merchants.Name'))}<input name="name" value="${esc(m.name)}"></label>
        <label>${esc(T('Merchants.Portrait'))}<input name="portrait" value="${esc(m.portrait)}" placeholder="icons/..."></label>
        <label style="grid-column:1/3">${esc(T('Merchants.Description'))}<input name="description" value="${esc(m.description)}"></label>
        <label><input type="checkbox" name="active" ${m.active ? 'checked' : ''}> ${esc(T('Merchants.Active'))}</label>
        <label>${esc(T('Merchants.AccessLabel'))} <select name="access"><option value="all" ${m.access === 'all' ? 'selected' : ''}>${esc(T('Merchants.Access.all'))}</option><option value="selected" ${m.access === 'selected' ? 'selected' : ''}>${esc(T('Merchants.Access.selected'))}</option></select></label>
        <label style="grid-column:1/3">${esc(T('Merchants.Characters'))} <select name="actors" multiple size="4" ${m.access === 'selected' ? '' : 'disabled'}>${actors.map((a) => `<option value="${a.id}" ${m.actors.includes(a.id) ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>
        <label>${esc(T('Merchants.Factor'))} (%)<input type="number" name="priceFactor" min="1" max="10000" value="${m.priceFactor}"></label>
        <label>${esc(T('Merchants.Budget'))} <small>${esc(T('Merchants.BudgetHint'))}</small><input type="number" name="budget" min="0" value="${m.budget ?? ''}"></label>
        <label><input type="checkbox" name="buyIn" ${m.buyIn ? 'checked' : ''}> ${esc(T('Merchants.BuyIn'))} <input type="number" name="buyInFactor" min="1" max="1000" value="${m.buyInFactor}" style="width:4.5rem" title="${esc(T('Merchants.BuyInFactorHint'))}"> %</label>
        <label><input type="checkbox" name="distanceCheck" ${m.distanceCheck ? 'checked' : ''}> ${esc(T('Merchants.Distance'))} <input type="number" name="maxDistance" min="0" value="${m.maxDistance}" style="width:4rem" ${m.distanceCheck ? '' : 'disabled'}></label>
        <label style="grid-column:1/3">${esc(T('Merchants.Binding'))} <small>${esc(T('Merchants.BindingHint'))}</small>
          <span><button type="button" data-m-act="bind">${esc(T('Merchants.BindToken'))}</button> ${m.tokenId ? `<small>${esc(game.scenes.get(m.sceneId)?.name ?? '?')} / ${esc(game.scenes.get(m.sceneId)?.tokens.get(m.tokenId)?.name ?? '?')}</small>` : `<small>${esc(T('Merchants.NotBound'))}</small>`}</span></label>
      </div>
      <h3 style="margin-top:10px">${esc(T('Merchants.Assortment'))}</h3>
      <div data-m-drop style="border:1px dashed var(--ds-line);padding:4px;min-height:40px"><small>${esc(T('Merchants.DropHint'))}</small>
        <table><tr><th></th><th>${esc(T('Merchants.Item'))}</th><th>${esc(tr('DH2.Market.Quality.Col.Quality'))}</th><th>${esc(T('Merchants.Quantity'))}</th><th>${esc(T('Merchants.PriceCol'))}</th><th>${esc(T('Merchants.Limit'))}</th><th>${esc(T('Merchants.Note'))}</th><th></th></tr>${rows}</table></div>
      <div class="bar"><button type="button" data-m-act="add">+ ${esc(T('Merchants.AddItem'))}</button><button type="button" data-m-act="random">${esc(T('Merchants.Random'))}</button><button type="button" data-m-act="preview">${esc(T('Merchants.Preview'))}</button>
        <button type="button" class="gold" data-m-act="save">${esc(T('Merchants.Save'))}</button>
        <button type="button" class="gold" data-m-act="${m.open ? 'close' : 'open'}">${esc(m.open ? T('Merchants.CloseTrade') : T('Merchants.OpenForPlayers'))}</button>
        <button type="button" data-m-act="dup">${esc(T('Merchants.Duplicate'))}</button><button type="button" data-m-act="del">${esc(T('Merchants.Remove'))}</button></div></form>`;
}

/** The merchant as the form says (numbers and unknown values are cleaned by cleanMerchant) */
function readForm(form, base) {
    const f = new FormData(form);
    const rows = [...form.querySelectorAll('tr[data-row]')].map((tr_) => {
        const old = base.rows.find((r) => r.id === tr_.dataset.row) ?? {};
        const get = (n) => tr_.querySelector(`[name="${n}"]`);
        return { ...old, id: tr_.dataset.row, uuid: get('uuid').value, name: get('name').value, img: get('img').value, quality: get('quality').value, quantity: get('quantity').value, unlimited: get('unlimited').checked, priceMode: get('priceMode').value, fixedPrice: get('fixedPrice').value, perCharLimit: get('perCharLimit').value, description: get('description').value };
    });
    return M.cleanMerchant({ ...base, name: f.get('name'), portrait: f.get('portrait'), description: f.get('description'), active: f.has('active'), access: f.get('access'), actors: form.access.value === 'selected' ? [...form.actors.selectedOptions].map((o) => o.value) : base.actors, priceFactor: f.get('priceFactor'), budget: f.get('budget'), buyIn: f.has('buyIn'), buyInFactor: f.get('buyInFactor'), distanceCheck: f.has('distanceCheck'), maxDistance: f.get('maxDistance'), rows });
}

export function bindMerchantTab(content, app) {
    const root = content.querySelector('[data-m-form]')?.closest('div[style]')?.parentElement ?? content;
    const form = content.querySelector('[data-m-form]');
    const current = () => (form ? readForm(form, draft ?? merchantById(selected)) : null);
    const redraw = (d) => { draft = d; app.render(); };
    content.querySelectorAll('[data-m-select]').forEach((el) => el.addEventListener('click', () => { selected = el.dataset.mSelect; draft = null; app.render(); }));
    // the form toggles
    form?.addEventListener('change', (e) => {
        if (['access', 'distanceCheck', 'unlimited', 'priceMode'].includes(e.target.name)) redraw(current());
    });
    content.querySelectorAll('[data-m-act]').forEach((el) => el.addEventListener('click', async () => {
        const act = el.dataset.mAct;
        if (act === 'new') { const m = await saveMerchant(newMerchant()); selected = m?.id ?? selected; draft = null; return app.render(); }
        const m = current();
        if (!m) return;
        if (act === 'save') { await saveMerchant(m); draft = null; return ui.notifications.info(T('Merchants.Saved')); }
        if (act === 'open') { await saveMerchant({ ...m, open: true }); draft = null; return ui.notifications.info(T('Merchants.Opened', { name: m.name })); }
        if (act === 'close') { await saveMerchant({ ...m, open: false }); draft = null; return; }
        if (act === 'dup') { const c = await duplicateMerchant(m.id); selected = c?.id ?? selected; draft = null; return app.render(); }
        if (act === 'del') { if (await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Merchants.Remove') }, content: `<p>${esc(T('Merchants.RemoveConfirm', { name: m.name }))}</p>`, rejectClose: false })) { await removeMerchant(m.id); selected = null; draft = null; app.render(); } return; }
        if (act === 'add') return redraw(M.cleanMerchant({ ...m, rows: [...m.rows, M.newRow(newRowId())] }));
        if (act === 'bind') return bindToken(m, redraw);
        if (act === 'preview') { const { MerchantWindow } = await import('./merchant-window.mjs'); await saveMerchant(m); draft = null; return MerchantWindow.open(m.id, { preview: true }); }
        if (act === 'random') return randomDialog(m, redraw);
    }));
    content.querySelectorAll('[data-m-row]').forEach((el) => el.addEventListener('click', () => {
        const m = current();
        const id = el.closest('tr').dataset.row;
        const rows = el.dataset.mRow === 'del' ? m.rows.filter((r) => r.id !== id) : m.rows.flatMap((r) => (r.id === id ? [r, { ...r, id: newRowId(), sold: 0, soldBy: {} }] : [r]));
        redraw(M.cleanMerchant({ ...m, rows }));
    }));
    // drag & drop of items (compendium, item browser, Manufactorum, sheets)
    const drop = content.querySelector('[data-m-drop]');
    drop?.addEventListener('dragover', (e) => e.preventDefault());
    drop?.addEventListener('drop', async (e) => {
        e.preventDefault();
        const data = foundry.applications.ux.TextEditor.implementation.getDragEventData(e);
        const uuid = data?.type === 'Item' ? data.uuid : data?.type === 'dh-market-item' ? data.uuid : null;
        if (!uuid) return ui.notifications.warn(T('Merchants.DropRefused'));
        const row = await rowFromUuid(uuid);
        if (!row) return ui.notifications.warn(T('Merchants.DropRefused'));
        if (!(await listPriceOf(uuid))) ui.notifications.warn(T('Merchants.NoPrice', { name: row.name }));
        const m = current();
        redraw(M.cleanMerchant({ ...m, rows: [...m.rows, row] }));
    });
    void root;
}

async function bindToken(m, redraw) {
    const token = canvas?.tokens?.controlled?.[0];
    if (!token) return ui.notifications.warn(T('Merchants.SelectToken'));
    redraw(M.cleanMerchant({ ...m, sceneId: token.scene.id, tokenId: token.document.id, name: m.name === T('Merchants.NewName') ? token.name : m.name, portrait: m.portrait || token.document.texture.src }));
}

/** Random assortment: type and count, a preview, then it replaces / extends the rows (GM only) */
async function randomDialog(m, redraw) {
    const types = ['weapon', 'armour', 'gear', 'tool', 'consumable', 'ammunition', 'cybernetic'];
    const html = `<label>${esc(T('Merchants.RandomType'))}<select name="type"><option value="">${esc(T('Merchants.RandomAny'))}</option>${types.map((t) => `<option value="${t}">${esc(t)}</option>`).join('')}</select></label>
      <label>${esc(T('Merchants.RandomCount'))}<input type="number" name="count" value="6" min="1" max="30"></label><label>${esc(T('Merchants.RandomMax'))}<input type="number" name="max" value="3" min="1" max="20"></label>`;
    const params = await DialogV2.prompt({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Merchants.Random') }, content: html, ok: { label: T('Merchants.RandomRoll'), callback: (e, b) => Object.fromEntries(new FormData(b.form)) }, rejectClose: false });
    if (!params) return;
    const cand = await candidatesOfType(params.type);
    const rows = M.randomAssortment(cand, { count: Number(params.count) || 6, maxQty: Number(params.max) || 3, newRowId });
    const ok = await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: T('Merchants.RandomPreview') }, content: `<p>${esc(T('Merchants.RandomPreviewHint'))}</p><ul>${rows.map((r) => `<li>${esc(r.name)} × ${r.quantity}</li>`).join('')}</ul>`, yes: { label: T('Merchants.RandomApply') }, no: { label: T('Merchants.Cancel') }, rejectClose: false });
    if (ok) redraw(M.cleanMerchant({ ...m, rows: [...m.rows, ...rows] }));
}

export { setOpen };
