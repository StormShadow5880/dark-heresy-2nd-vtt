/** Manufactorum: the GM window for places (list on the left, form on the right). Players cannot open it. */
import { tr } from '../i18n.mjs';
import { heroHtml } from '../ui/imperial.mjs';
import { LOCATION_KINDS, WORLD_TYPES } from '../rules/market/worlds.mjs';
import { PROFILE_KEYS } from '../rules/market/profiles.mjs';
import { UNIT_STAGE, normalizeModifier } from '../rules/market/modifiers.mjs';
import { SAMPLE_TEMPLATES, adoptSpecialisations, newLocation, suggestedProfile } from '../rules/market/location-model.mjs';
import { tradeStatus } from '../rules/market/location.mjs';
import { activateLocation, clearLocation, copyLocation, deleteLocation, importSample, marketState, onMarketChanged, saveLocation, travelNow } from './location-store.mjs';

const { ApplicationV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
export const kindLabel = (k) => T(`Kind.${k}`);
export const typeLabel = (k) => (k ? T(`Type.${k}`) : '');
export const profileLabel = (k) => (k ? T(`Profile.${k}`) : '');
const options = (keys, label, selected, empty) => `${empty ? `<option value="">${esc(empty)}</option>` : ''}${keys.map((k) => `<option value="${esc(k)}" ${k === selected ? 'selected' : ''}>${esc(label(k))}</option>`).join('')}`;

const CSS = `<style>
.dh-market-loc{display:grid;grid-template-columns:30% 1fr;gap:10px;height:100%;background:#1B1B1B;color:#E5E1D8;padding:8px}
.dh-market-loc aside,.dh-market-loc form{background:#242424;border:1px solid #625F59;padding:8px;overflow:auto}
.dh-market-loc h3{color:#C4A962;margin:0 0 6px;border:0}
.dh-market-loc .row{display:flex;gap:6px;align-items:center;padding:4px;border:1px solid transparent;cursor:pointer}
.dh-market-loc .row.is-sel{border-color:#C4A962}
.dh-market-loc .row small{color:#AAA69E}
.dh-market-loc label{display:block;margin:6px 0 2px;color:#AAA69E;font-size:.85em}
.dh-market-loc input,.dh-market-loc select,.dh-market-loc textarea{width:100%;background:#1B1B1B;color:#E5E1D8;border:1px solid #625F59}
.dh-market-loc .btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.dh-market-loc button{background:#242424;color:#E5E1D8;border:1px solid #625F59;cursor:pointer}
.dh-market-loc button.gold{border-color:#C4A962;color:#C4A962}
.dh-market-loc .warn{color:#C4A962}
</style>`;

/** The modifier list of the textarea; null when it is not valid JSON (the save is then refused) */
function parseModifiers(text) {
    try {
        const list = JSON.parse(text || '[]');
        // a modifier typed here is written in single stages: it gets the marker (one that already has it keeps it; the old ones are shown converted)
        return Array.isArray(list) ? list.map((m) => ((m?.mode === 'steps' || m?.mode === 'fixedTier') && m.unit !== UNIT_STAGE ? { ...m, unit: UNIT_STAGE } : m)) : null;
    } catch {
        return null;
    }
}

export class LocationWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-market-locations', classes: ['dh-ui', 'dh-dialog', 'dh-imperial'], position: { width: 860, height: 620 }, window: { title: 'DH2.Market.LocationsTitle', icon: 'fa-solid fa-location-dot', resizable: true } };
    #sel = null;
    #unhook = null;

    static open() {
        if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
        const w = foundry.applications.instances.get(LocationWindow.DEFAULT_OPTIONS.id) ?? new LocationWindow();
        return w.render({ force: true });
    }

    async _renderHTML() {
        const state = marketState();
        const all = Object.values(state.locations);
        if (!this.#sel || (this.#sel !== 'new' && !state.locations[this.#sel])) this.#sel = state.activeId ?? all[0]?.id ?? 'new';
        const loc = this.#sel === 'new' ? newLocation('') : state.locations[this.#sel];
        const byId = (id) => state.locations[id] ?? null;
        const status = tradeStatus(loc, byId);
        const list = all.map((l) => `<div class="row ${l.id === this.#sel ? 'is-sel' : ''}" data-select="${esc(l.id)}"><i class="fa-solid ${l.id === state.activeId ? 'fa-location-dot' : 'fa-circle'}"></i><span>${esc(l.worldName || l.name)}<br><small>${esc(l.name !== l.worldName ? l.name : '')} ${esc(typeLabel(l.worldType))}</small></span></div>`).join('');
        const kinds = LOCATION_KINDS.map((k) => k.key);
        const types = WORLD_TYPES.map((t) => t.key);
        const ref = all.filter((l) => l.id !== loc.id);
        const sug = suggestedProfile(loc.worldType);
        const info = loc.id ? (status.ok ? `${T('TradeOn')}: ${esc(profileLabel(status.profile))}` : `<span class="warn">${esc(T(`Reason.${status.reason}`))}</span>`) : '';
        const html = `${CSS}<div class="imp-wrap">${heroHtml({ title: T('LocationsTitle') })}<div class="dh-market-loc">
          <aside><h3>${esc(T('Places'))}</h3>${list || `<small>${esc(T('NoLocations'))}</small>`}
            <div class="btns"><button type="button" data-act="new">${esc(T('New'))}</button>
              <select data-sample><option value="">${esc(T('ImportSample'))}</option>${Object.entries(SAMPLE_TEMPLATES).map(([k, t]) => `<option value="${k}">${esc(t.worldName)}</option>`).join('')}</select></div>
            <div class="btns"><button type="button" data-act="none">${esc(T('NoneActive'))}</button><button type="button" data-act="travel" title="${esc(T('TravelTip'))}">${esc(T('Travel'))}</button></div></aside>
          <form>
            <h3>${esc(loc.id ? T('Edit') : T('New'))}</h3>
            <label>${esc(T('Field.worldName'))}</label><input name="worldName" value="${esc(loc.worldName)}">
            <label>${esc(T('Field.name'))}</label><input name="name" value="${esc(loc.name)}">
            <label>${esc(T('Field.kind'))}</label><select name="kind">${options(kinds, kindLabel, loc.kind)}</select>
            <label>${esc(T('Field.worldType'))}</label><select name="worldType">${options(types, typeLabel, loc.worldType, T('Choose'))}</select>
            <label>${esc(T('Field.marketProfile'))}${sug ? ` <small>(${esc(T('Suggestion'))}: ${esc(profileLabel(sug.profile))})</small>` : ''}</label>
            <select name="marketProfile">${options(PROFILE_KEYS, profileLabel, loc.marketProfile, T('Automatic'))}</select>
            <label>${esc(T('Field.referenceId'))}</label><select name="referenceId">${options(ref.map((l) => l.id), (id) => byId(id).worldName || byId(id).name, loc.referenceId, T('Choose'))}</select>
            <label><input type="checkbox" name="tradeEnabled" style="width:auto" ${loc.tradeEnabled ? 'checked' : ''}> ${esc(T('Field.tradeEnabled'))}</label>
            <label><input type="checkbox" name="buyEnabled" style="width:auto" ${loc.buyEnabled ? 'checked' : ''}> ${esc(T('Field.buyEnabled'))}</label>
            <label><input type="checkbox" name="sellEnabled" style="width:auto" ${loc.sellEnabled ? 'checked' : ''}> ${esc(T('Field.sellEnabled'))}</label>
            <label><input type="checkbox" name="routesOpen" style="width:auto" ${loc.routesOpen ? 'checked' : ''}> ${esc(T('Field.routesOpen'))}</label>
            <label>${esc(T('Field.buyFactor'))} %</label><input type="number" name="buyFactor" min="1" step="1" value="${loc.buyFactor}">
            <label>${esc(T('Field.sellFactor'))} %</label><input type="number" name="sellFactor" min="1" step="1" value="${loc.sellFactor}">
            <label>${esc(T('Field.publicText'))}</label><textarea name="publicText" rows="2">${esc(loc.publicText)}</textarea>
            <label>${esc(T('Field.gmNotes'))} <small>(${esc(T('GmOnlyHint'))})</small></label><textarea name="gmNotes" rows="3">${esc(loc.gmNotes)}</textarea>
            <label>${esc(T('Field.modifiers'))} <small>(${esc(T('ModifiersHint'))})</small></label><textarea name="modifiers" rows="6" style="font-family:monospace">${esc(JSON.stringify((loc.modifiers ?? []).map(normalizeModifier), null, 1))}</textarea>
            <p>${info}</p>
            <div class="btns">
              <button type="button" class="gold" data-act="save">${esc(T('Save'))}</button>
              ${loc.id ? `<button type="button" data-act="activate">${esc(T('Activate'))}</button><button type="button" data-act="copy">${esc(T('Duplicate'))}</button><button type="button" data-act="spec" title="${esc(T('AdoptTip'))}">${esc(T('Adopt'))}</button><button type="button" data-act="delete">${esc(T('Delete'))}</button>` : ''}
            </div>
          </form></div></div>`;
        return html;
    }

    _replaceHTML(html, content) {
        content.innerHTML = html;
        content.querySelectorAll('[data-select]').forEach((el) => el.addEventListener('click', () => { this.#sel = el.dataset.select; this.render(); }));
        content.querySelector('[data-sample]')?.addEventListener('change', async (e) => { if (e.target.value) { this.#sel = (await importSample(e.target.value)) ?? this.#sel; this.render(); } });
        content.querySelectorAll('[data-act]').forEach((el) => el.addEventListener('click', () => this.#act(el.dataset.act, content)));
    }
    _onRender() { this.#unhook ??= (() => { const fn = () => this.rendered && this.render(); onMarketChanged(fn); return fn; })(); }
    _onClose() { window.removeEventListener('dh-market-changed', this.#unhook); this.#unhook = null; }

    #read(content) {
        const f = content.querySelector('form');
        const v = (n) => f.elements[n];
        const num = (n) => Number(v(n).value);
        return { id: this.#sel === 'new' ? '' : this.#sel, worldName: v('worldName').value.trim(), name: v('name').value.trim(), kind: v('kind').value, worldType: v('worldType').value || null, marketProfile: v('marketProfile').value || null, referenceId: v('referenceId').value || null, tradeEnabled: v('tradeEnabled').checked, buyEnabled: v('buyEnabled').checked, sellEnabled: v('sellEnabled').checked, routesOpen: v('routesOpen').checked, buyFactor: num('buyFactor'), sellFactor: num('sellFactor'), publicText: v('publicText').value, gmNotes: v('gmNotes').value, modifiers: parseModifiers(v('modifiers').value) };
    }

    async #act(act, content) {
        const id = this.#sel;
        if (act === 'new') { this.#sel = 'new'; return this.render(); }
        if (act === 'none') return clearLocation();
        if (act === 'travel') return travelNow();
        if (act === 'save') {
            const data = this.#read(content);
            if (data.modifiers === null) return ui.notifications.warn(T('ModifiersInvalid'));
            const r = await saveLocation(data);
            if (r.problems) return ui.notifications.warn(r.problems.map((p) => `${T(`Field.${p.field}`)}: ${T(`Problem.${p.code}`)}`).join(' · '));
            this.#sel = r.id;
            if (data.tradeEnabled && !marketState().locations[r.id]?.tradeEnabled) ui.notifications.warn(T('TradeNotEnabled'));
            return this.render();
        }
        if (act === 'activate') return activateLocation(id);
        if (act === 'copy') return copyLocation(id);
        if (act === 'spec') {
            const loc = marketState().locations[id];
            return saveLocation(adoptSpecialisations(loc));
        }
        if (act === 'delete') {
            const ok = await foundry.applications.api.DialogV2.confirm({ window: { title: T('Delete') }, content: `<p>${esc(T('DeleteConfirm'))}</p>` });
            if (ok) { this.#sel = null; await deleteLocation(id); }
        }
    }
}
