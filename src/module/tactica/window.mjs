/**
 * Tactica Imperialis: the GM window (encounter planner, enemy database, threat analysis). Only for the GM; nothing here needs a running combat.
 * Rules and numbers come from the pure modules (tt.mjs, encounter.mjs, threat.mjs); this file only shows them and asks the GM.
 */
import { tr } from '../i18n.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { CIRCUMSTANCES, DM_TARGETS, DM_TARGET_KEYS, budgetOf, dh2StepsAvailable, summarizeGroup } from './tt.mjs';
import { ROLES, addEntry, addWave, changesSince, describeTotal, exportPlan, importPlan, positiveInt, refreshEntries, removeEntry, removeWave, setCount, totalsOf, waveTotals, warningsOf, DEFAULT_WAVE } from './encounter.mjs';
import { estimate, importTemplate, parseReferenceImport, validate, FEATURES, MIN_COVERAGE, MIN_PROFILES } from './threat.mjs';
import { blankPlan, clearOverride, copyPlan, deleteGroup, deletePlan, getPlan, isGM, lastGroup, lastPlanId, listGroups, listPlans, overrideOf, rememberGroup, saveGroup, savePlan, saveReference, setOverride } from './store.mjs';
import { connectedCharacters, enemyIndex, featuresOfActor, groupRow, playerCharacters, referenceList, resetEnemyIndex, spentXp, tvOfUuid, uuidExists } from './world.mjs';
import { VALIDATION_FLAG, VALIDATION_OPTION, originOfValidation, validThreatValue } from './threat-validation.mjs';
import { prepareScenePreview, addWaveToCombat } from './scene.mjs';

const { ApplicationV2, DialogV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Tactica.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const nf = (n, d = 0) => (n === null || n === undefined || !Number.isFinite(Number(n)) ? '–' : new Intl.NumberFormat(game.i18n?.lang || 'en', { maximumFractionDigits: d }).format(n));
const ROLE_LABEL = (r) => (r ? T(`Role.${r}`) : '–');
const ORIGIN_LABEL = (o) => (o ? T(`Origin.${o}`) : T('Origin.none'));
const COLOUR = { trivial: '#8fa7a0', light: '#9bb08a', moderate: '#c9b56a', balanced: '#C4A962', hard: '#d08a4a', veryHard: '#c4624a', extreme: '#b03a3a' };

const CSS = `<style>
.dh-tx{display:flex;flex-direction:column;height:100%;min-width:760px;min-height:480px;background:#1B1B1B;color:#E5E1D8;font-size:13px}
.dh-tx *{box-sizing:border-box}
.dh-tx .top{display:flex;align-items:center;gap:12px;padding:6px 12px;border-bottom:1px solid #625F59}
.dh-tx .top .brand{letter-spacing:.35em;color:#C4A962;font-size:1.1em;flex:1}
.dh-tx .tabs{display:flex;gap:18px;padding:0 12px;border-bottom:1px solid #625F59}
.dh-tx .tabs button{background:none;border:0;border-bottom:3px solid transparent;color:#E5E1D8;padding:8px 4px;font-size:1.05em;cursor:pointer;width:auto;height:auto}
.dh-tx .tabs button.on{color:#C4A962;border-bottom-color:#C4A962}
.dh-tx .bar{display:flex;gap:8px;align-items:center;padding:6px 12px;border-bottom:1px solid #625F59}
.dh-tx .bar input.name{font-size:1.3em;font-weight:600;background:transparent;border:0;border-bottom:1px solid transparent;color:#E5E1D8;flex:1;min-width:120px}
.dh-tx .bar input.name:hover,.dh-tx .bar input.name:focus{border-bottom-color:#C4A962}
.dh-tx button,.dh-tx select,.dh-tx input[type=text],.dh-tx input[type=number],.dh-tx input[type=search],.dh-tx textarea{background:#242424;color:#E5E1D8;border:1px solid #625F59;height:auto;line-height:1.3;padding:3px 8px;width:auto;margin:0}
.dh-tx button{cursor:pointer;flex:none}
.dh-tx button:focus-visible,.dh-tx select:focus-visible,.dh-tx input:focus-visible,.dh-tx textarea:focus-visible,.dh-tx [tabindex]:focus-visible{outline:2px solid #C4A962;outline-offset:1px}
.dh-tx button.gold{border-color:#C4A962;color:#C4A962}.dh-tx button.fill{background:#C4A962;color:#1B1B1B;font-weight:700}
.dh-tx button:disabled{opacity:.45;cursor:not-allowed}
.dh-tx .cols{flex:1;display:grid;grid-template-columns:28% 43% 29%;min-height:0}
.dh-tx .col{display:flex;flex-direction:column;min-height:0;border-right:1px solid #625F59;background:#1B1B1B}
.dh-tx .col:last-child{border-right:0}
.dh-tx .col>h3{margin:0;padding:8px 12px;color:#E5E1D8;font-size:1.5em;border:0;display:flex;justify-content:space-between;align-items:center}
.dh-tx .col>h3 .n{color:#C4A962;font-size:.8em}
.dh-tx .scroll{flex:1;overflow:auto;padding:0 12px;min-height:0}
.dh-tx .foot{padding:8px 12px;border-top:1px solid #625F59;background:#242424}
.dh-tx table{width:100%;border-collapse:collapse}
.dh-tx th{text-align:left;color:#AAA69E;font-weight:600;padding:4px;border-bottom:1px solid #625F59}
.dh-tx td{padding:4px;border-bottom:1px solid #3a3a3a;vertical-align:middle}
.dh-tx td.num,.dh-tx th.num{text-align:right}
.dh-tx .stat{display:flex;justify-content:space-between;color:#C4A962;font-weight:700;padding:2px 0}
.dh-tx .stat span:last-child{color:#E5E1D8}
.dh-tx small,.dh-tx .dim{color:#AAA69E}
.dh-tx .chip{border:1px solid #625F59;padding:0 6px;border-radius:8px;font-size:.8em;color:#AAA69E;white-space:nowrap}
.dh-tx .chip.gold{border-color:#C4A962;color:#C4A962}.dh-tx .chip.bad{border-color:#b46a5a;color:#d08a7a}
.dh-tx .warn{color:#d9b25a;margin:4px 0}.dh-tx .err{color:#d08a7a;margin:4px 0}
.dh-tx .meter{height:10px;background:#3a3a3a;border-radius:5px;overflow:hidden;position:relative}
.dh-tx .meter i{display:block;height:100%;background:#C4A962}
.dh-tx .meter.over i{background:#c4624a}
.dh-tx .btm{display:flex;align-items:center;gap:16px;flex-wrap:wrap}
.dh-tx .btm .big{font-size:1.8em;font-weight:600}
.dh-tx .btm .grow{flex:1;min-width:160px}
.dh-tx .step{display:inline-flex;border:1px solid #625F59}.dh-tx .step button{border:0}.dh-tx .step input{width:3.2em;text-align:center;border:0;border-left:1px solid #625F59;border-right:1px solid #625F59}
.dh-tx .row-link{cursor:pointer;color:#E5E1D8;background:none;border:0;padding:0;text-align:left}
.dh-tx .row-link:hover{color:#C4A962}
.dh-tx .filters{display:grid;grid-template-columns:1fr 1fr;gap:6px;padding:6px 12px;border-bottom:1px solid #3a3a3a}
.dh-tx .filters label{display:flex;flex-direction:column;font-size:.8em;color:#AAA69E}
.dh-tx .filters select,.dh-tx .filters input{width:100%}
.dh-tx .page{padding:12px;overflow:auto;flex:1}
.dh-tx h4{color:#C4A962;margin:10px 0 4px;border:0}
.dh-tx .grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.dh-tx .waves{display:flex;gap:4px;flex-wrap:wrap;padding:4px 12px}
.dh-tx .waves button.on{border-color:#C4A962;color:#C4A962}
.dh-tx.compact .cols{grid-template-columns:1fr 1fr}
.dh-tx.compact .col.pcs{grid-column:1 / span 2;border-right:0;border-bottom:1px solid #625F59;max-height:240px}
.dh-tx.compact .col.pcs.folded .scroll,.dh-tx.compact .col.pcs.folded .foot{display:none}
.dh-tx.compact .col.pcs .foot{display:grid;grid-template-columns:repeat(4,1fr);gap:16px}.dh-tx .fold{display:none}.dh-tx.compact .fold{display:inline-block}
.dh-tx .ico{width:1.6em;text-align:center}
.dh-tx .menu{position:relative}
.dh-tx .menu .pop{position:absolute;right:0;top:100%;background:#242424;border:1px solid #625F59;z-index:5;min-width:160px;display:none;flex-direction:column}
.dh-tx .menu.open .pop{display:flex}
.dh-tx .menu .pop button{border:0;text-align:left;border-bottom:1px solid #3a3a3a}
</style>`;

export class TacticaWindow extends ApplicationV2 {
    static DEFAULT_OPTIONS = { id: 'dh-tactica', classes: ['dh-ui', 'dh-dialog'], position: { width: 1200, height: 760 }, window: { title: 'DH2.Tactica.Title', icon: 'fa-solid fa-compass', resizable: true } };

    #tab = 'planner';
    #plan = null;
    #dirty = false;
    #wave = DEFAULT_WAVE;
    #enemies = null;
    #filter = { text: '', faction: '', type: '', role: '', min: '', max: '', source: '', favorites: false, own: false, fits: false, open: false };
    #showStatus = false;
    #folded = false;
    #sel = new Set();
    #analysis = null;
    #busy = false;
    #resize = null;

    static open(tab) {
        if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
        const w = foundry.applications.instances.get(TacticaWindow.DEFAULT_OPTIONS.id) ?? new TacticaWindow();
        if (tab) w.#tab = tab;
        return w.render({ force: true });
    }

    /** Opens the analysis tab for an actor (the NPC sheet button) */
    static analyse(uuid) {
        const w = foundry.applications.instances.get(TacticaWindow.DEFAULT_OPTIONS.id) ?? new TacticaWindow();
        w.#tab = 'threat';
        w.#analysis = { uuid };
        return w.render({ force: true });
    }

    /* ------------------------------ data ---------------------------------- */

    #ensurePlan() {
        if (this.#plan) return this.#plan;
        const last = lastPlanId();
        const plan = (last && getPlan(last)) || blankPlan(T('NewName'));
        if (!plan.groupUuids.length && !last) plan.groupUuids = connectedCharacters().map((id) => game.actors.get(id)?.uuid).filter(Boolean);
        this.#plan = plan;
        this.#wave = plan.waves[0]?.id ?? DEFAULT_WAVE;
        return plan;
    }

    #favorites() {
        return new Set(game.user.getFlag(SYSTEM_ID, 'tactica-favorites') ?? []);
    }

    #members() {
        const plan = this.#plan;
        return (plan.groupUuids ?? []).map((u) => fromUuidSync(u)).filter(Boolean).map((a) => groupRow(a, plan.manualXp?.[a.uuid]));
    }

    #model() {
        const plan = this.#ensurePlan();
        const rows = this.#members();
        const group = summarizeGroup(rows.map((r) => ({ id: r.id, name: r.name, xp: r.xp, manualXp: r.manualXp })));
        const wave = plan.waves.find((w) => w.id === this.#wave) ?? plan.waves[0];
        const waveTotals1 = totalsOf(plan.entries, [wave.id]);
        const allTotals = totalsOf(plan.entries);
        const budget = budgetOf(group, plan.goal, plan.circumstances, waveTotals1);
        return { plan, rows, group, wave, totals: waveTotals1, all: allTotals, budget, waves: waveTotals(plan), warnings: warningsOf(plan, { pcs: group.count, target: budget.target.valid ? budget.target.target : null }) };
    }

    async #loadEnemies(force = false) {
        if (!this.#enemies || force) this.#enemies = await enemyIndex({ refresh: force });
        return this.#enemies;
    }

    #touch() {
        this.#dirty = true;
    }

    /* ------------------------------ render -------------------------------- */

    async _renderHTML() {
        if (!isGM()) return `<p>${esc(T('GmOnly'))}</p>`;
        this.#ensurePlan();
        const enemies = await this.#loadEnemies();
        const m = this.#model();
        const body = this.#tab === 'planner' ? this.#planner(m, enemies) : this.#tab === 'database' ? this.#database(m, enemies) : this.#threat(m, enemies);
        const tabs = ['planner', 'database', 'threat'].map((t) => `<button data-tab="${t}" class="${this.#tab === t ? 'on' : ''}" role="tab" aria-selected="${this.#tab === t}">${esc(T(`Tab.${t}`))}</button>`).join('');
        const scenes = game.scenes.map((s) => `<option value="${s.uuid}" ${s.uuid === m.plan.sceneUuid ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
        const bar = `<div class="bar">
            <input class="name" data-name value="${esc(m.plan.name)}" aria-label="${esc(T('PlanName'))}" maxlength="120"><i class="fa-solid fa-pen dim" aria-hidden="true"></i>
            <select data-scene aria-label="${esc(T('Scene'))}"><option value="">${esc(T('NoScene'))}</option>${scenes}</select>
            <div class="menu"><button data-menu aria-haspopup="true" aria-label="${esc(T('MenuLabel'))}"><i class="fa-solid fa-ellipsis-vertical"></i></button><div class="pop">${['new', 'open', 'duplicate', 'import', 'export', 'delete'].map((k) => `<button data-do="${k}">${esc(T(`Menu.${k}`))}</button>`).join('')}</div></div>
            <button class="gold" data-do="save">${esc(T('Save'))}${this.#dirty ? ' •' : ''}</button></div>`;
        return `${CSS}<div class="dh-tx">
            <div class="top"><i class="fa-solid fa-compass" style="color:#C4A962;font-size:1.6em" aria-hidden="true"></i><span class="brand">TACTICA IMPERIALIS</span><span class="chip gold">${esc(T('GmOnlyBadge'))}</span></div>
            <div class="tabs" role="tablist">${tabs}</div>${bar}${body}</div>`;
    }

    /* --------------------------- planner tab ------------------------------ */

    #planner(m, enemies) {
        const { plan, rows, group, budget } = m;
        const showStatus = this.#showStatus;
        const pcRows = playerCharacters().filter((a) => !plan.groupUuids.includes(a.uuid)).length;
        const rowsHtml = rows.map((r) => `<tr><td><input type="checkbox" checked data-pc="${r.uuid}" aria-label="${esc(r.name)}"></td><td>${esc(r.name)}${showStatus ? `<br><small>${esc(T('Wounds'))} ${nf(r.wounds?.value)}/${nf(r.wounds?.max)} · ${esc(T('Fatigue'))} ${nf(r.fatigue?.value)}</small>` : ''}</td>
            <td class="num">${r.xp === null && r.manualXp === null ? `<span class="chip bad">${esc(T('XpMissing'))}</span>` : nf(r.manualXp ?? r.xp)}${r.manualXp !== null ? ` <span class="chip gold" data-tooltip="${esc(T('ManualXpTip', { value: nf(r.xp) }))}">${esc(T('Manual'))}</span>` : ''}
            <input type="number" min="0" step="1" data-manualxp="${r.uuid}" value="${r.manualXp ?? ''}" placeholder="…" title="${esc(T('ManualXp'))}" style="width:4.5em" aria-label="${esc(T('ManualXp'))}">${r.manualXp !== null ? `<button data-resetxp="${r.uuid}" aria-label="${esc(T('ResetXp'))}"><i class="fa-solid fa-rotate-left"></i></button>` : ''}</td></tr>`).join('');
        const addList = playerCharacters().filter((a) => !plan.groupUuids.includes(a.uuid));
        const groups = listGroups();
        const pcCol = `<section class="col pcs ${this.#folded ? 'folded' : ''}"><h3>${esc(T('Party'))} <span class="n">${group.count}</span><button class="fold" data-fold aria-label="${esc(T('Fold'))}"><i class="fa-solid fa-chevron-${this.#folded ? 'down' : 'up'}"></i></button></h3>
            <div class="scroll"><div class="btns" style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:6px">
                <button data-grp="all">${esc(T('All'))}</button><button data-grp="none">${esc(T('None'))}</button><button data-grp="connected">${esc(T('Connected'))}</button><button data-grp="last">${esc(T('LastGroup'))}</button>
                <select data-grp-template aria-label="${esc(T('Templates'))}"><option value="">${esc(T('Templates'))}</option>${groups.map((g) => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select><button data-grp="saveTemplate" aria-label="${esc(T('SaveTemplate'))}" data-tooltip="${esc(T('SaveTemplate'))}"><i class="fa-solid fa-floppy-disk"></i></button>${groups.length ? `<button data-grp="deleteTemplate" aria-label="${esc(T('DeleteTemplate'))}"><i class="fa-solid fa-trash"></i></button>` : ''}
                <label style="margin-left:auto"><input type="checkbox" data-status ${showStatus ? 'checked' : ''}> ${esc(T('ShowStatus'))}</label></div>
                <table><thead><tr><th class="ico"></th><th>${esc(T('Name'))}</th><th class="num">${esc(T('SpentXp'))}</th></tr></thead><tbody>${rowsHtml}${addList.map((a) => `<tr class="dim"><td><input type="checkbox" data-pc="${a.uuid}" aria-label="${esc(a.name)}"></td><td>${esc(a.name)}</td><td class="num">${nf(spentXp(a))}</td></tr>`).join('')}</tbody></table>
                ${pcRows === 0 && !rows.length ? `<p class="dim">${esc(T('NoPcs'))}</p>` : ''}</div>
            <div class="foot">${this.#groupStats(group)}</div></section>`;

        const enemyCol = this.#enemyColumn(m, enemies);
        const encCol = this.#encounterColumn(m);
        const bottom = this.#bottom(m);
        return `<div class="cols">${pcCol}${enemyCol}${encCol}</div>${bottom}`;
    }

    #groupStats(g) {
        if (!g.complete) return `<p class="err" role="alert">${esc(g.status === 'empty' ? T('EmptyGroup') : T('MissingXp', { names: g.missing.join(', ') }))}</p><p class="dim">${esc(T('NoBudget'))}</p>`;
        const rowOf = (k, v) => `<div class="stat"><span>${esc(k)}</span><span>${v}</span></div>`;
        return rowOf(T('Total'), nf(g.totalXp)) + rowOf(T('AvgXp'), nf(g.average, 1)) + rowOf(T('Factor'), `× ${g.factor}`) + rowOf(T('GroupTT'), g.tt);
    }

    #enemyColumn(m, enemies) {
        const f = this.#filter;
        const fav = this.#favorites();
        const rest = m.budget.rest;
        const list = this.#filtered(enemies, fav, rest);
        const facets = (key) => [...new Set(enemies.map((e) => e[key]).filter(Boolean))].sort();
        const opt = (arr, sel) => arr.map((v) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
        const filters = f.open ? `<div class="filters">
            <label>${esc(T('Faction'))}<select data-f="faction"><option value="">–</option>${opt(facets('faction'), f.faction)}</select></label>
            <label>${esc(T('Type'))}<select data-f="type"><option value="">–</option>${opt(facets('systemType'), f.type)}</select></label>
            <label>${esc(T('RoleLabel'))}<select data-f="role"><option value="">–</option>${ROLES.map((r) => `<option value="${r}" ${r === f.role ? 'selected' : ''}>${esc(ROLE_LABEL(r))}</option>`).join('')}</select></label>
            <label>${esc(T('Source'))}<select data-f="source"><option value="">–</option>${opt(facets('source'), f.source)}</select></label>
            <label>${esc(T('TvFrom'))}<input type="number" min="0" data-f="min" value="${esc(f.min)}"></label><label>${esc(T('TvTo'))}<input type="number" min="0" data-f="max" value="${esc(f.max)}"></label>
            <label><span><input type="checkbox" data-f="favorites" ${f.favorites ? 'checked' : ''}> ${esc(T('Favorites'))}</span></label><label><span><input type="checkbox" data-f="own" ${f.own ? 'checked' : ''}> ${esc(T('Own'))}</span></label>
            <label><span><input type="checkbox" data-f="fits" ${f.fits ? 'checked' : ''}> ${esc(T('FitsRest'))}</span></label></div>` : '';
        const body = list.slice(0, 200).map((e) => this.#enemyRow(e, fav, rest)).join('');
        return `<section class="col"><h3>${esc(T('Enemies'))}</h3>
            <div style="display:flex;gap:6px;padding:0 12px 8px"><input type="search" data-f="text" value="${esc(f.text)}" placeholder="${esc(T('Search'))}" style="flex:1" aria-label="${esc(T('Search'))}"><button data-filtertoggle class="${f.open ? 'gold' : ''}" aria-label="${esc(T('Filter'))}" aria-expanded="${f.open}"><i class="fa-solid fa-filter"></i></button></div>${filters}
            <div class="scroll"><table><thead><tr><th>${esc(T('Name'))}</th><th>${esc(T('RoleLabel'))}</th><th class="num">TV</th><th class="num"></th></tr></thead><tbody>${body || `<tr><td colspan="4" class="dim">${esc(T('NoEnemies'))}</td></tr>`}</tbody></table>${list.length > 200 ? `<p class="dim">${esc(T('MoreHidden', { n: list.length - 200 }))}</p>` : ''}</div></section>`;
    }

    #filtered(enemies, fav, rest) {
        const f = this.#filter;
        const q = f.text.trim().toLowerCase();
        return enemies.filter((e) => (!q || `${e.name} ${e.faction} ${e.subfaction}`.toLowerCase().includes(q))
            && (!f.faction || e.faction === f.faction) && (!f.type || e.systemType === f.type) && (!f.role || e.role === f.role) && (!f.source || e.source === f.source)
            && (f.min === '' || (e.tv !== null && e.tv >= Number(f.min))) && (f.max === '' || (e.tv !== null && e.tv <= Number(f.max)))
            && (!f.favorites || fav.has(e.uuid)) && (!f.own || e.source === 'world') && (!f.fits || (e.tv !== null && rest !== null && e.tv <= rest))).sort((a, b) => a.name.localeCompare(b.name));
    }

    #enemyRow(e, fav, rest) {
        const star = fav.has(e.uuid);
        const origin = e.origin ? `<span class="chip ${e.origin === 'estimate' ? 'bad' : ''}" title="${esc(ORIGIN_LABEL(e.origin))}">${esc(ORIGIN_LABEL(e.origin))}</span>` : `<span class="chip bad">${esc(T('Unrated'))}</span>`;
        return `<tr><td><button class="row-link" data-preview="${esc(e.uuid)}">${esc(e.name)}</button> <button class="row-link" data-fav="${esc(e.uuid)}" aria-pressed="${star}" aria-label="${esc(T('Favorite'))}"><i class="fa-${star ? 'solid' : 'regular'} fa-star" style="color:${star ? '#C4A962' : '#625F59'}"></i></button><br><small>${esc([e.faction, e.packLabel].filter(Boolean).join(' · '))}</small></td>
            <td>${esc(ROLE_LABEL(e.role))}</td><td class="num">${e.tv === null ? '–' : nf(e.tv)}<br>${origin}</td>
            <td class="num"><button data-add="${esc(e.uuid)}" aria-label="${esc(T('AddOne', { name: e.name }))}"><i class="fa-solid fa-circle-plus"></i></button></td></tr>`;
    }

    #encounterColumn(m) {
        const { plan, wave, totals } = m;
        const goal = plan.goal;
        const steps = dh2StepsAvailable(m.group);
        const dm = goal.mode === 'dm';
        const modeSel = `<select data-mode aria-label="${esc(T('Mode'))}"><option value="dm" ${dm ? 'selected' : ''}>${esc(T('ModeDm'))}</option><option value="dh2" ${!dm ? 'selected' : ''}>${esc(T('ModeDh2'))}</option></select>`;
        const goalSel = dm
            ? `<select data-goal aria-label="${esc(T('GoalLabel'))}">${DM_TARGET_KEYS.map((k) => `<option value="${k}" ${goal.key === k ? 'selected' : ''}>${esc(T(`Goal.${k}`))} ${DM_TARGETS[k]} %</option>`).join('')}<option value="custom" ${goal.key === 'custom' ? 'selected' : ''}>${esc(T('Goal.custom'))}</option></select>${goal.key === 'custom' ? `<input type="number" min="1" step="1" data-percent value="${goal.percent}" style="width:5em" aria-label="${esc(T('Percent'))}"> %` : ''}`
            : `<select data-step aria-label="${esc(T('Level'))}">${steps.map((s) => `<option value="${s.step}" ${goal.step === s.step ? 'selected' : ''} ${s.allowed ? '' : 'disabled'}>${esc(T(`Step.${s.step}`))}${s.factor ? ` (× ${s.factor})` : ''}</option>`).join('')}</select>`;
        const circ = `<select data-circ aria-label="${esc(T('Circumstances'))}" data-tooltip="${esc(T('CircumstancesTip'))}">${CIRCUMSTANCES.map((c) => `<option value="${c}" ${plan.circumstances === c ? 'selected' : ''}>${esc(T('Circumstances'))} ${c > 0 ? '+' : c < 0 ? '−' : '±'}${nf(Math.abs(c), 1)}</option>`).join('')}</select>`;
        const waves = `<div class="waves" role="tablist">${plan.waves.map((w, i) => `<button data-wave="${w.id}" class="${w.id === wave.id ? 'on' : ''}" role="tab" aria-selected="${w.id === wave.id}">${esc(w.name || (plan.waves.length > 1 ? T('WaveN', { n: i + 1 }) : T('Wave1')))}${w.activated ? '' : ` <small>${esc(T('Reserve'))}</small>`}${w.prepared ? ' <i class="fa-solid fa-check" aria-hidden="true"></i>' : ''}</button>`).join('')}<button data-addwave aria-label="${esc(T('AddWave'))}"><i class="fa-solid fa-plus"></i> ${esc(T('Wave'))}</button></div>`;
        const lines = plan.entries.filter((e) => e.wave === wave.id).map((e) => `<div style="padding:6px 0;border-bottom:1px solid #3a3a3a"><div style="display:flex;justify-content:space-between;gap:6px"><b>${esc(e.name)}${plan.unresolved?.includes(e.uuid) ? ` <span class="chip bad">${esc(T('Unresolved'))}</span>` : ''}</b><button data-remove="${esc(e.uuid)}" aria-label="${esc(T('Remove', { name: e.name }))}"><i class="fa-solid fa-xmark"></i></button></div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><span class="chip">${esc(ROLE_LABEL(e.role))}</span><span class="dim">${e.tv === null ? esc(T('Unrated')) : `TV ${nf(e.tv)}`}</span>${e.origin ? `<span class="chip ${e.origin === 'estimate' ? 'bad' : ''}">${esc(ORIGIN_LABEL(e.origin))}</span>` : ''}
            <span class="step"><button data-dec="${esc(e.uuid)}" aria-label="−">−</button><input type="number" min="1" step="1" data-count="${esc(e.uuid)}" value="${e.count}" aria-label="${esc(T('Quantity'))}"><button data-inc="${esc(e.uuid)}" aria-label="+">+</button></span>
            <b style="margin-left:auto">${e.tv === null ? '–' : nf(e.tv * e.count)}</b></div></div>`).join('');
        const roles = ROLES.map((r) => `${esc(ROLE_LABEL(r))}: ${totals.byRole[r].count} / ${nf(totals.byRole[r].sum)}`).join(' · ');
        const warns = m.warnings.map((w) => `<p class="warn" role="note"><i class="fa-solid fa-triangle-exclamation"></i> ${esc(T(`Warn.${w.code}`, w.data))}</p>`).join('');
        return `<section class="col"><h3>${esc(T('Encounter'))}</h3>
            <div style="display:flex;gap:6px;padding:0 12px 6px;flex-wrap:wrap">${modeSel}${goalSel}${circ}</div>${waves}
            <div class="scroll">${lines || `<p class="dim">${esc(T('NoEntries'))}</p>`}${warns}</div>
            <div class="foot"><small>${roles}</small>${this.#waveNote(m)}</div></section>`;
    }

    #waveNote(m) {
        const { plan, waves } = m;
        const w = plan.waves.find((x) => x.id === this.#wave) ?? plan.waves[0];
        const trig = `${T(`Trigger.${w.trigger.type}`)}${w.trigger.type === 'round' ? ` ${w.trigger.round}` : ''}`;
        const ctl = `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:6px;align-items:center"><input type="text" data-wavename value="${esc(w.name)}" placeholder="${esc(T('WaveName'))}" style="flex:1;min-width:6em" aria-label="${esc(T('WaveName'))}"><select data-trigger aria-label="${esc(T('TriggerLabel'))}">${['start', 'round', 'manual'].map((t) => `<option value="${t}" ${w.trigger.type === t ? 'selected' : ''}>${esc(T(`Trigger.${t}`))}</option>`).join('')}</select>${w.trigger.type === 'round' ? `<input type="number" min="1" data-triggerround value="${w.trigger.round}" style="width:4em" aria-label="${esc(T('Round'))}">` : ''}<button data-activate ${w.activated ? 'disabled' : ''}>${esc(T('Activate'))}</button><button data-tocombat ${w.prepared?.status === 'done' ? '' : 'disabled'} data-tooltip="${esc(T('ToCombatTip'))}">${esc(T('ToCombat'))}</button>${plan.waves.length > 1 ? `<button data-delwave aria-label="${esc(T('DeleteWave'))}"><i class="fa-solid fa-trash"></i></button>` : ''}</div>`;
        if (plan.waves.length < 2) return ctl;
        return `<div class="dim" style="margin-top:4px">${esc(T('WaveSummary', { planned: waves.planned, active: waves.active, reserve: waves.reserve }))} · ${esc(trig)}</div>${ctl}`;
    }

    #bottom(m) {
        const { budget: b, totals, plan, group } = m;
        const t = b.target;
        if (!t.valid) {
            const reason = t.reason === 'table-end' ? T('InvalidStep') : t.reason === 'non-positive' ? T('InvalidGoal') : t.reason === 'percent' ? T('InvalidPercent') : T('NoBudget');
            return `<div class="foot"><div class="btm"><span class="err" role="alert">${esc(reason)}</span><span class="dim">${esc(describeTotal(totals, { known: T('KnownPoints'), unrated: T('UnratedEnemies') }))}</span><span>${totals.enemies} ${esc(T('EnemyCount'))}</span><button class="fill" disabled>${esc(T('PrepareScene'))}</button></div></div>`;
        }
        const util = b.utilisation;
        const over = b.over > 0;
        const colour = b.difficulty ? COLOUR[b.difficulty] : '#AAA69E';
        const diff = b.reliable && b.difficulty ? `<span style="color:${colour}"><b>${esc(T(`Diff.${b.difficulty}`))}</b> · ${nf(b.ttPercent, 0)} % ${esc(T('OfGroupTT', { tt: b.groupTT }))}</span>` : `<span class="warn">${esc(totals.unrated > 0 ? T('IncompleteTotal') : '')}</span>`;
        const totalText = describeTotal(totals, { known: T('KnownPoints'), unrated: T('UnratedEnemies') });
        return `<div class="foot"><div class="btm"><span class="big">${nf(totals.known)} / ${nf(t.target)}</span>
            <div class="grow"><div class="meter ${over ? 'over' : ''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.min(100, Math.round(util))}" aria-label="${esc(T('Utilisation'))}"><i style="width:${Math.min(100, util)}%"></i></div>
            <small>${esc(T('UtilisationOfGoal'))} ${nf(util, 0)} %${over ? ` · ${esc(T('OverBudget', { n: nf(b.over) }))}` : ` · ${esc(T('RestBudget', { n: nf(b.rest) }))}`}</small></div>
            <span>${nf(util, 0)} %</span><span>${totals.enemies} ${esc(T('EnemyCount'))}</span>
            <button class="fill" data-do="prepare" ${plan.entries.length ? '' : 'disabled'}>${esc(T('PrepareScene'))}</button></div>
            <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:4px">${totals.unrated > 0 ? `<small>${esc(totalText)}</small>` : ''}${diff}<small>${esc(T('GoalLine', { mode: plan.goal.mode === 'dh2' ? T('ModeDh2') : T('ModeDm'), factor: t.factor, target: t.target }))}</small>${plan.waves.length > 1 ? `<small>${esc(T('PotentialAll', { n: nf(m.all.known) }))}</small>` : ''}</div></div>`;
    }

    /* --------------------------- database tab ----------------------------- */

    #database(m, enemies) {
        const fav = this.#favorites();
        const list = this.#filtered(enemies, fav, null);
        const f = this.#filter;
        const rows = list.slice(0, 400).map((e) => `<tr><td><input type="checkbox" data-cmp="${esc(e.uuid)}" ${this.#sel.has(e.uuid) ? 'checked' : ''} aria-label="${esc(T('Compare'))}"></td>
            <td><button class="row-link" data-preview="${esc(e.uuid)}">${esc(e.name)}</button><br><small>${esc([e.faction, e.subfaction, e.packLabel].filter(Boolean).join(' · '))}</small></td><td>${esc(ROLE_LABEL(e.role))}</td>
            <td class="num">${e.tv === null ? '–' : nf(e.tv)}</td><td>${esc(e.origin ? ORIGIN_LABEL(e.origin) : T('Unrated'))}${e.overridden ? ` <small>(${esc(T('Original'))}: ${e.original === null ? '–' : e.original})</small>` : ''}</td>
            <td class="num"><button data-edit="${esc(e.uuid)}" aria-label="${esc(T('EditTv'))}"><i class="fa-solid fa-pen"></i></button> <button data-add="${esc(e.uuid)}" aria-label="${esc(T('AddOne', { name: e.name }))}"><i class="fa-solid fa-circle-plus"></i></button></td></tr>`).join('');
        return `<div class="page"><div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px"><input type="search" data-f="text" value="${esc(f.text)}" placeholder="${esc(T('Search'))}" style="min-width:16em"><label><input type="checkbox" data-f="own" ${f.own ? 'checked' : ''}> ${esc(T('Own'))}</label><label><input type="checkbox" data-f="favorites" ${f.favorites ? 'checked' : ''}> ${esc(T('Favorites'))}</label>
            <button data-compare ${this.#sel.size >= 2 ? '' : 'disabled'}>${esc(T('Compare'))} (${this.#sel.size})</button><button data-reindex>${esc(T('Reindex'))}</button><span class="dim">${list.length} / ${enemies.length}</span></div>
            <table><thead><tr><th></th><th>${esc(T('Name'))}</th><th>${esc(T('RoleLabel'))}</th><th class="num">TV</th><th>${esc(T('OriginLabel'))}</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="dim">${esc(T('NoEnemies'))}</td></tr>`}</tbody></table>
            <p class="dim">${esc(T('OriginNote'))}</p></div>`;
    }

    /* --------------------------- threat tab ------------------------------- */

    #threat(m, enemies) {
        const a = this.#analysis;
        const options = enemies.map((e) => `<option value="${esc(e.uuid)}" ${a?.uuid === e.uuid ? 'selected' : ''}>${esc(e.name)}${e.packLabel ? ` (${esc(e.packLabel)})` : ''}</option>`).join('');
        const refs = referenceList();
        const v = validate(refs);
        const pick = `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select data-analyse-pick style="max-width:28em"><option value="">${esc(T('PickActor'))}</option>${options}</select><button data-analyse-run class="gold" ${a?.uuid ? '' : 'disabled'}>${esc(T('Calculate'))}</button></div>`;
        const result = a?.result ? this.#analysisResult(a) : `<p class="dim">${esc(T('AnalysisHint'))}</p>`;
        const calib = `<h4>${esc(T('Calibration'))}</h4><p>${esc(T('CalibStock', { n: v.officialProfiles, f: v.families, min: MIN_PROFILES }))}</p>
            ${v.samples ? `<table><thead><tr><th>${esc(T('RoleLabel'))}</th><th class="num">n</th><th class="num">${esc(T('Mae'))}</th><th class="num">${esc(T('HitShare'))}</th></tr></thead><tbody>${['troop', 'elite', 'master'].map((r) => `<tr><td>${esc(ROLE_LABEL(r))}</td><td class="num">${v.perRole[r].n}</td><td class="num">${nf(v.perRole[r].mae, 2)}</td><td class="num">${v.perRole[r].hitShare === null ? '–' : `${nf(v.perRole[r].hitShare * 100)} %`}</td></tr>`).join('')}</tbody></table>` : `<p class="warn">${esc(T('NoCalibration'))}</p>`}
            <div style="display:flex;gap:6px;margin-top:6px"><button data-ref-template>${esc(T('RefTemplate'))}</button><button data-ref-import>${esc(T('RefImport'))}</button></div>`;
        return `<div class="page">${pick}${result}${calib}<p class="dim">${esc(T('HouseRule'))}</p></div>`;
    }

    #analysisResult(a) {
        const r = a.result;
        const e = r.est;
        const stale = r.stale ? `<p class="warn">${esc(T('Stale'))}</p>` : '';
        const refsHtml = e.ok ? `<table><thead><tr><th>${esc(T('Reference'))}</th><th>${esc(T('RoleLabel'))}</th><th class="num">TV</th><th class="num">${esc(T('Similarity'))}</th><th>${esc(T('Deviations'))}</th></tr></thead><tbody>${e.references.map((x) => `<tr><td>${esc(x.name)}<br><small>${esc(x.source)}</small></td><td>${esc(ROLE_LABEL(x.role))}</td><td class="num">${x.tv}</td><td class="num">${nf(x.similarity * 100)} %</td><td><small>${esc(x.deviations.map((d) => `${T(`Area.${d.area}`)}/${d.feature}: ${nf(d.candidate, 1)} ↔ ${nf(d.reference, 1)}`).join('; '))}</small></td></tr>`).join('')}</tbody></table>` : `<p class="warn">${esc(T(`NoEstimate.${e.reason}`, { min: MIN_PROFILES, cov: Math.round(MIN_COVERAGE * 100) }))}</p>`;
        const missing = r.missing.length ? `<p class="dim">${esc(T('MissingFeatures'))}: ${esc(r.missing.join(', '))}</p>` : '';
        const uneval = r.unevaluated.length ? `<p class="dim">${esc(T('Unevaluated'))}: ${esc(r.unevaluated.join(', '))}</p>` : '';
        const finalTv = a.final ?? (e.ok ? e.tv : r.current.tv);
        return `<h4>${esc(r.name)}</h4>${stale}
            <div class="grid2"><div><div class="stat"><span>${esc(T('CurrentTv'))}</span><span>${r.current.tv === null ? T('Unrated') : r.current.tv}</span></div><div class="stat"><span>${esc(T('OriginLabel'))}</span><span>${esc(r.current.origin ? ORIGIN_LABEL(r.current.origin) : '–')}</span></div>${r.current.overridden ? `<div class="stat"><span>${esc(T('Original'))}</span><span>${r.current.original ?? '–'}</span></div>` : ''}</div>
            <div><div class="stat"><span>${esc(T('Proposal'))}</span><span>${e.ok ? e.tv : '–'}</span></div>${e.ok ? `<div class="stat"><span>${esc(T('Range'))}</span><span>${e.low} – ${e.high}</span></div><div class="stat"><span>${esc(T('Coverage'))}</span><span>${nf(e.coverage * 100)} %</span></div>` : ''}</div></div>
            ${refsHtml}${missing}${uneval}
            <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px"><label>${esc(T('ManualCorrection'))} <input type="number" min="0" step="1" data-final value="${finalTv ?? ''}" style="width:5em"></label>
            <label>${esc(T('RoleLabel'))} <select data-final-role><option value="">–</option>${ROLES.map((x) => `<option value="${x}" ${(a.role ?? r.current.role) === x ? 'selected' : ''}>${esc(ROLE_LABEL(x))}</option>`).join('')}</select></label>
            <button data-apply class="gold">${esc(T('ApplyToPlan'))}</button><button data-save-sl>${esc(T('SaveSl'))}</button><button data-validate class="gold" title="${esc(T('ValidateTip'))}">${esc(T('Validate'))}</button><button data-reset-sl ${r.current.overridden ? '' : 'disabled'}>${esc(T('ResetOriginal'))}</button><button data-open-sheet>${esc(T('OpenSheet'))}</button></div>`;
    }

    /* ------------------------------ events -------------------------------- */

    _replaceHTML(html, content) {
        content.innerHTML = html;
        const root = content.querySelector('.dh-tx');
        if (!root) return;
        const q = (s) => root.querySelectorAll(s);
        const one = (s) => root.querySelector(s);
        const redraw = () => this.render();
        const mutate = (fn) => { fn(); this.#touch(); redraw(); };
        this.#resize?.disconnect();
        this.#resize = new ResizeObserver(() => root.classList.toggle('compact', root.clientWidth < 960));
        this.#resize.observe(root);
        root.classList.toggle('compact', root.clientWidth < 960);

        q('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.#tab = b.dataset.tab; redraw(); }));
        one('[data-menu]')?.addEventListener('click', (e) => { e.currentTarget.closest('.menu').classList.toggle('open'); });
        one('[data-name]')?.addEventListener('change', (e) => mutate(() => { this.#plan.name = e.currentTarget.value.trim().slice(0, 120); }));
        one('[data-scene]')?.addEventListener('change', (e) => mutate(() => { this.#plan.sceneUuid = e.currentTarget.value; }));
        q('[data-do]').forEach((b) => b.addEventListener('click', () => this.#menuAction(b.dataset.do)));

        // party
        q('[data-pc]').forEach((el) => el.addEventListener('change', () => mutate(() => {
            const set = new Set(this.#plan.groupUuids);
            if (el.checked) set.add(el.dataset.pc); else set.delete(el.dataset.pc);
            this.#plan.groupUuids = [...set];
        })));
        q('[data-manualxp]').forEach((el) => el.addEventListener('change', () => mutate(() => {
            const v = el.value === '' ? null : Number(el.value);
            if (v === null || !(v >= 0)) delete this.#plan.manualXp[el.dataset.manualxp]; else this.#plan.manualXp[el.dataset.manualxp] = v;
        })));
        q('[data-resetxp]').forEach((el) => el.addEventListener('click', () => mutate(() => { delete this.#plan.manualXp[el.dataset.resetxp]; })));
        one('[data-status]')?.addEventListener('change', (e) => { this.#showStatus = e.currentTarget.checked; redraw(); });
        one('[data-fold]')?.addEventListener('click', () => { this.#folded = !this.#folded; redraw(); });
        q('[data-grp]').forEach((b) => b.addEventListener('click', () => this.#groupAction(b.dataset.grp, one('[data-grp-template]')?.value)));
        one('[data-grp-template]')?.addEventListener('change', (e) => { if (e.currentTarget.value) this.#groupAction('template', e.currentTarget.value); });

        // enemies
        let timer = null;
        q('[data-f]').forEach((el) => {
            const apply = () => {
                const k = el.dataset.f;
                this.#filter[k] = el.type === 'checkbox' ? el.checked : el.value;
                const pos = el.selectionStart;
                this.render().then(() => { const n = this.element?.querySelector(`[data-f="${k}"]`); if (n && el.type !== 'checkbox' && el.tagName === 'INPUT') { n.focus(); try { n.setSelectionRange(pos, pos); } catch { /* number input */ } } });
            };
            el.addEventListener(el.matches('input:not([type=checkbox]):not([type=number])') ? 'input' : 'change', () => { clearTimeout(timer); timer = setTimeout(apply, el.type === 'search' ? 200 : 0); });
        });
        one('[data-filtertoggle]')?.addEventListener('click', () => { this.#filter.open = !this.#filter.open; redraw(); });
        q('[data-add]').forEach((b) => b.addEventListener('click', () => this.#addEnemy(b.dataset.add)));
        q('[data-fav]').forEach((b) => b.addEventListener('click', async () => {
            const set = this.#favorites();
            if (set.has(b.dataset.fav)) set.delete(b.dataset.fav); else set.add(b.dataset.fav);
            await game.user.setFlag(SYSTEM_ID, 'tactica-favorites', [...set]);
            redraw();
        }));
        q('[data-preview]').forEach((b) => b.addEventListener('click', () => this.#preview(b.dataset.preview)));

        // encounter
        const entry = (uuid) => this.#plan.entries.find((x) => x.uuid === uuid && x.wave === this.#wave);
        q('[data-inc]').forEach((b) => b.addEventListener('click', () => mutate(() => { const e = entry(b.dataset.inc); if (e) e.count += 1; })));
        q('[data-dec]').forEach((b) => b.addEventListener('click', () => mutate(() => { const e = entry(b.dataset.dec); if (e && e.count > 1) e.count -= 1; })));
        q('[data-count]').forEach((el) => el.addEventListener('change', () => {
            if (positiveInt(el.value) === null) { ui.notifications.warn(T('PositiveOnly')); return redraw(); }
            mutate(() => setCount(this.#plan, el.dataset.count, this.#wave, el.value));
        }));
        q('[data-remove]').forEach((b) => b.addEventListener('click', () => mutate(() => removeEntry(this.#plan, b.dataset.remove, this.#wave))));
        one('[data-mode]')?.addEventListener('change', (e) => mutate(() => { this.#plan.goal.mode = e.currentTarget.value; }));
        one('[data-goal]')?.addEventListener('change', (e) => mutate(() => { const k = e.currentTarget.value; this.#plan.goal.key = k; if (k !== 'custom') this.#plan.goal.percent = DM_TARGETS[k]; }));
        one('[data-percent]')?.addEventListener('change', (e) => mutate(() => { const n = Number(e.currentTarget.value); this.#plan.goal.percent = n > 0 ? n : 100; }));
        one('[data-step]')?.addEventListener('change', (e) => mutate(() => { this.#plan.goal.step = Number(e.currentTarget.value); }));
        one('[data-circ]')?.addEventListener('change', (e) => mutate(() => { this.#plan.circumstances = Number(e.currentTarget.value); }));
        q('[data-wave]').forEach((b) => b.addEventListener('click', () => { this.#wave = b.dataset.wave; redraw(); }));
        one('[data-addwave]')?.addEventListener('click', () => mutate(() => { this.#wave = addWave(this.#plan).id; }));
        one('[data-delwave]')?.addEventListener('click', async () => { if (await DialogV2.confirm({ window: { title: T('DeleteWave') }, content: `<p>${esc(T('DeleteWaveConfirm'))}</p>`, rejectClose: false, modal: false })) mutate(() => { removeWave(this.#plan, this.#wave); this.#wave = this.#plan.waves[0].id; }); });
        one('[data-wavename]')?.addEventListener('change', (e) => mutate(() => { this.#plan.waves.find((w) => w.id === this.#wave).name = e.currentTarget.value.trim().slice(0, 60); }));
        one('[data-trigger]')?.addEventListener('change', (e) => mutate(() => { const w = this.#plan.waves.find((x) => x.id === this.#wave); w.trigger = { type: e.currentTarget.value, ...(e.currentTarget.value === 'round' ? { round: 2 } : {}) }; }));
        one('[data-triggerround]')?.addEventListener('change', (e) => mutate(() => { const w = this.#plan.waves.find((x) => x.id === this.#wave); w.trigger.round = positiveInt(e.currentTarget.value) ?? 2; }));
        one('[data-tocombat]')?.addEventListener('click', async () => { await addWaveToCombat(this.#plan.id, this.#wave); this.render(); });
        one('[data-activate]')?.addEventListener('click', () => mutate(() => { this.#plan.waves.find((w) => w.id === this.#wave).activated = true; }));

        // database
        q('[data-cmp]').forEach((el) => el.addEventListener('change', () => { if (el.checked) this.#sel.add(el.dataset.cmp); else this.#sel.delete(el.dataset.cmp); redraw(); }));
        one('[data-compare]')?.addEventListener('click', () => this.#compare());
        one('[data-reindex]')?.addEventListener('click', async () => { resetEnemyIndex(); await this.#loadEnemies(true); redraw(); });
        q('[data-edit]').forEach((b) => b.addEventListener('click', () => this.#editTv(b.dataset.edit)));

        // threat
        one('[data-analyse-pick]')?.addEventListener('change', (e) => { this.#analysis = { uuid: e.currentTarget.value || null }; redraw(); });
        one('[data-analyse-run]')?.addEventListener('click', () => this.#runAnalysis());
        one('[data-final]')?.addEventListener('change', (e) => { this.#analysis.final = e.currentTarget.value === '' ? null : Number(e.currentTarget.value); });
        one('[data-final-role]')?.addEventListener('change', (e) => { this.#analysis.role = e.currentTarget.value || null; });
        one('[data-apply]')?.addEventListener('click', () => this.#applyAnalysis());
        one('[data-save-sl]')?.addEventListener('click', () => this.#saveSl());
        one('[data-validate]')?.addEventListener('click', () => this.#validate());
        one('[data-reset-sl]')?.addEventListener('click', async () => { await clearOverride(this.#analysis.uuid); resetEnemyIndex(); this.#enemies = null; await this.#runAnalysis(); });
        one('[data-open-sheet]')?.addEventListener('click', async () => (await fromUuid(this.#analysis.uuid))?.sheet.render(true));
        one('[data-ref-template]')?.addEventListener('click', () => foundry.utils.saveDataToFile(JSON.stringify(importTemplate(), null, 2), 'application/json', 'tactica-reference-template.json'));
        one('[data-ref-import]')?.addEventListener('click', () => this.#importReference());
        if (this.#tab === 'threat' && this.#analysis?.uuid && !this.#analysis.result && !this.#analysis.running) this.#runAnalysis();
    }

    /* ------------------------------ actions ------------------------------- */

    async #groupAction(kind, templateId) {
        const plan = this.#plan;
        const uuids = (ids) => ids.map((id) => game.actors.get(id)?.uuid).filter(Boolean);
        const apply = (list) => { plan.groupUuids = list; this.#touch(); rememberGroup(plan.groupUuids); this.render(); };
        if (kind === 'all') return apply(playerCharacters().map((a) => a.uuid));
        if (kind === 'none') return apply([]);
        if (kind === 'connected') return apply(uuids(connectedCharacters()));
        if (kind === 'last') return apply(uuids(lastGroup()));
        if (kind === 'template') return apply(uuids(listGroups().find((g) => g.id === templateId)?.actorIds ?? []));
        if (kind === 'saveTemplate') {
            const name = await DialogV2.prompt({ window: { title: T('SaveTemplate') }, content: `<label>${esc(T('Name'))} <input type="text" name="name" autofocus></label>`, ok: { label: T('Save'), callback: (e, b) => b.form.elements.name.value.trim() }, rejectClose: false, modal: false });
            if (name) { await saveGroup(name, plan.groupUuids.map((u) => fromUuidSync(u)?.id).filter(Boolean)); this.render(); }
        }
        if (kind === 'deleteTemplate' && templateId) { await deleteGroup(templateId); this.render(); }
    }

    async #addEnemy(uuid) {
        const enemies = await this.#loadEnemies();
        const e = enemies.find((x) => x.uuid === uuid) ?? (await tvOfUuid(uuid));
        if (!e) return ui.notifications.warn(T('Missing'));
        addEntry(this.#plan, { uuid: e.uuid, name: e.name, role: e.role, tv: e.tv, origin: e.origin }, this.#wave);
        this.#touch();
        this.render();
    }

    async #preview(uuid) {
        const doc = await fromUuid(uuid);
        if (!doc) return ui.notifications.warn(T('Missing'));
        const e = (await this.#loadEnemies()).find((x) => x.uuid === uuid);
        const sys = doc.system;
        const content = `<div style="display:flex;gap:10px"><img src="${esc(doc.img)}" style="width:96px;height:96px;object-fit:cover;border:1px solid #625F59"><div><b>${esc(doc.name)}</b><br>${esc(T('RoleLabel'))}: ${esc(ROLE_LABEL(e?.role))} · TV ${e?.tv ?? '–'} (${esc(ORIGIN_LABEL(e?.origin))})<br>${esc(T('Faction'))}: ${esc(sys.faction || '–')}<br>${esc(T('Wounds'))}: ${nf(sys.wounds?.max)}</div></div>`;
        const r = await DialogV2.wait({ window: { title: doc.name }, content, buttons: [{ action: 'sheet', label: T('OpenSheet') }, { action: 'analyse', label: T('Analysis') }, { action: 'close', label: T('Close'), default: true }], rejectClose: false, modal: false });
        if (r === 'sheet') doc.sheet.render(true);
        if (r === 'analyse') { this.#tab = 'threat'; this.#analysis = { uuid }; this.render(); }
    }

    async #compare() {
        const docs = (await Promise.all([...this.#sel].map((u) => fromUuid(u)))).filter(Boolean);
        const enemies = await this.#loadEnemies();
        const cols = docs.map((d) => ({ d, e: enemies.find((x) => x.uuid === d.uuid), f: featuresOfActor(d).features }));
        const rows = [['TV', (c) => c.e?.tv ?? '–'], [T('RoleLabel'), (c) => ROLE_LABEL(c.e?.role)], [T('OriginLabel'), (c) => (c.e?.origin ? ORIGIN_LABEL(c.e.origin) : T('Unrated'))]];
        for (const [area, names] of Object.entries(FEATURES)) for (const n of names) rows.push([`${T(`Area.${area}`)} / ${n}`, (c) => (c.f[area][n] === null ? '–' : nf(c.f[area][n], 2))]);
        const html = `<table><thead><tr><th></th>${cols.map((c) => `<th>${esc(c.d.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(([k, fn]) => `<tr><td>${esc(k)}</td>${cols.map((c) => `<td class="num">${esc(fn(c))}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
        await DialogV2.wait({ window: { title: T('Compare') }, position: { width: 640 }, content: html, buttons: [{ action: 'close', label: T('Close'), default: true }], rejectClose: false, modal: false });
    }

    async #editTv(uuid) {
        const e = (await this.#loadEnemies()).find((x) => x.uuid === uuid);
        if (!e) return;
        const cur = overrideOf(uuid);
        const content = `<p><b>${esc(e.name)}</b> <small>${esc(T('Original'))}: ${e.original ?? '–'}</small></p><div class="form-group"><label>TV</label><input type="number" min="0" step="1" name="tv" value="${cur?.tv ?? e.tv ?? ''}"></div>
            <div class="form-group"><label>${esc(T('RoleLabel'))}</label><select name="role"><option value="">–</option>${ROLES.map((r) => `<option value="${r}" ${(cur?.role ?? e.role) === r ? 'selected' : ''}>${esc(ROLE_LABEL(r))}</option>`).join('')}</select></div><p class="dim">${esc(T('SlValueNote'))}</p>`;
        const r = await DialogV2.wait({ window: { title: T('EditTv') }, content, buttons: [{ action: 'save', label: T('Save'), default: true, callback: (ev, b) => ({ tv: b.form.elements.tv.value, role: b.form.elements.role.value }) }, { action: 'reset', label: T('ResetOriginal') }, { action: 'close', label: T('Close') }], rejectClose: false, modal: false });
        if (r === 'reset') await clearOverride(uuid);
        else if (r && typeof r === 'object') {
            const tv = r.tv === '' ? null : Number(r.tv);
            if (tv !== null && !(tv >= 0)) return ui.notifications.warn(T('PositiveOnly'));
            await setOverride(uuid, { tv, role: r.role || null, source: 'manual', original: e.original });
        }
        resetEnemyIndex();
        this.#enemies = null;
        this.render();
    }

    /* --------------------------- threat analysis -------------------------- */

    async #runAnalysis() {
        const a = this.#analysis;
        if (!a?.uuid) return;
        a.running = true;
        const doc = await fromUuid(a.uuid);
        if (!doc) { a.running = false; return ui.notifications.warn(T('Missing')); }
        const info = await tvOfUuid(a.uuid);
        const { features, unevaluated } = featuresOfActor(doc);
        const refs = referenceList();
        const fam = (doc.name ?? '').toLowerCase();
        const est = estimate({ role: info?.role, features }, refs, { exclude: (p) => (p.name ?? '').toLowerCase() === fam || (p.family ?? '').toLowerCase() === fam });
        const hash = JSON.stringify(features);
        const stored = overrideOf(a.uuid);
        const missing = [];
        for (const [area, names] of Object.entries(FEATURES)) for (const n of names) if (features[area][n] === null) missing.push(`${area}.${n}`);
        a.result = { name: doc.name, est, current: info, unevaluated, missing, hash, stale: !!(stored?.source === 'estimate' && stored.hash && stored.hash !== hash) };
        a.running = false;
        a.final = est.ok ? est.tv : (info?.tv ?? null);
        a.role = info?.role ?? null;
        this.render();
    }

    #applyAnalysis() {
        const a = this.#analysis;
        if (a?.final === null || a?.final === undefined || !(a.final >= 0)) return ui.notifications.warn(T('PositiveOnly'));
        const origin = a.result.est.ok && a.final === a.result.est.tv ? 'estimate' : 'manual';
        const existing = this.#plan.entries.filter((e) => e.uuid === a.uuid);
        if (!existing.length) addEntry(this.#plan, { uuid: a.uuid, name: a.result.name, role: a.role, tv: a.final, origin }, this.#wave);
        for (const e of this.#plan.entries.filter((x) => x.uuid === a.uuid)) { e.tv = a.final; e.role = a.role ?? e.role; e.origin = origin; }
        this.#touch();
        ui.notifications.info(T('Applied'));
        this.render();
    }

    /** Writes the final value as the validated threat level of the NPC (the only way to set it) */
    async #validate() {
        const a = this.#analysis;
        if (!validThreatValue(a?.final)) return ui.notifications.warn(T('PositiveOnly'));
        const doc = await fromUuid(a.uuid).catch(() => null);
        if (doc?.documentName !== 'Actor' || doc.type !== 'npc' || doc.pack && doc.collection?.locked) return ui.notifications.warn(T('ValidateFailed'));
        // what backs the value: checked reference, estimate of the tool, or nothing (then the GM confirms it)
        const origin = originOfValidation({ current: a.result?.current, est: a.result?.est, final: a.final });
        if (origin === 'manual') {
            const ok = await DialogV2.confirm({ window: { title: T('Validate') }, content: `<p>${esc(T('ValidateManualText', { tv: a.final }))}</p>`, rejectClose: false });
            if (!ok) return;
        }
        await doc.update({ 'system.threatLevel': Number(a.final), [`flags.${SYSTEM_ID}.${VALIDATION_FLAG}`]: { tv: Number(a.final), origin, by: game.user.id, at: Date.now() } }, { [VALIDATION_OPTION]: true });
        // one source: the separate SL value is replaced by the validated value
        await clearOverride(a.uuid);
        resetEnemyIndex();
        this.#enemies = null;
        ui.notifications.info(T('Validated', { tv: a.final }));
        await this.#runAnalysis();
    }

    async #saveSl() {
        const a = this.#analysis;
        if (a?.final === null || a?.final === undefined || !(a.final >= 0)) return ui.notifications.warn(T('PositiveOnly'));
        const origin = a.result.est.ok && a.final === a.result.est.tv ? 'estimate' : 'manual';
        await setOverride(a.uuid, { tv: a.final, role: a.role, source: origin, original: a.result.current.original, hash: a.result.hash, coverage: a.result.est.coverage });
        resetEnemyIndex();
        this.#enemies = null;
        ui.notifications.info(T(a.result?.current?.validated ? 'SlSavedValidatedWins' : 'SlSaved'));
        await this.#runAnalysis();
    }

    async #importReference() {
        const text = await DialogV2.prompt({ window: { title: T('RefImport') }, content: `<p class="dim">${esc(T('RefImportHint'))}</p><textarea name="t" rows="12" style="width:100%"></textarea>`, ok: { label: T('Preview'), callback: (e, b) => b.form.elements.t.value }, rejectClose: false, modal: false });
        if (!text) return;
        const r = parseReferenceImport(text);
        if (!r.ok) return ui.notifications.error(T('ImportFailed'));
        const ok = await DialogV2.confirm({ window: { title: T('RefImport') }, content: `<p>${esc(T('RefImportPreview', { n: r.profiles.length, bad: r.rejected.length }))}</p>${r.rejected.length ? `<p class="dim">${esc(r.rejected.join(', '))}</p>` : ''}`, rejectClose: false, modal: false });
        if (!ok) return;
        await saveReference(r.profiles);
        this.render();
    }

    /* ----------------------------- menu & save ---------------------------- */

    async #menuAction(kind) {
        this.element?.querySelector('.menu')?.classList.remove('open');
        const plan = this.#plan;
        const guard = async () => (this.#dirty ? DialogV2.confirm({ window: { title: T('Unsaved') }, content: `<p>${esc(T('UnsavedText'))}</p>`, rejectClose: false, modal: false }) : true);
        if (kind === 'save') { await savePlan(plan); plan.xpSnapshot = Object.fromEntries(this.#members().map((r) => [r.uuid, r.manualXp ?? r.xp]).filter(([, v]) => v !== null)); await savePlan(plan); this.#dirty = false; ui.notifications.info(T('Saved')); return this.render(); }
        if (kind === 'new') { if (!(await guard())) return; this.#plan = blankPlan(T('NewName')); this.#plan.groupUuids = plan.groupUuids; this.#wave = DEFAULT_WAVE; this.#dirty = true; return this.render(); }
        if (kind === 'open') {
            if (!(await guard())) return;
            const plans = listPlans();
            if (!plans.length) return ui.notifications.info(T('NoPlans'));
            const id = await DialogV2.prompt({ window: { title: T('Menu.open') }, content: `<select name="id" style="width:100%">${plans.map((p) => `<option value="${p.id}">${esc(p.name)} · ${esc(new Date(p.modified).toLocaleString())}</option>`).join('')}</select>`, ok: { label: T('Menu.open'), callback: (e, b) => b.form.elements.id.value }, rejectClose: false, modal: false });
            if (id) await this.#load(id);
            return;
        }
        if (kind === 'duplicate') { await savePlan(plan); const c = await copyPlan(plan.id); if (c) { this.#plan = c; this.#wave = c.waves[0].id; this.#dirty = false; ui.notifications.info(T('Duplicated')); } return this.render(); }
        if (kind === 'export') return foundry.utils.saveDataToFile(exportPlan(plan), 'application/json', `tactica-${(plan.name || 'plan').replace(/[^\w-]+/g, '_')}.json`);
        if (kind === 'import') return this.#import();
        if (kind === 'delete') {
            if (!(await DialogV2.confirm({ window: { title: T('Menu.delete') }, content: `<p>${esc(T('DeleteConfirm', { name: plan.name }))}</p>`, rejectClose: false, modal: false }))) return;
            await deletePlan(plan.id);
            this.#plan = null; this.#dirty = false; this.#plan = blankPlan(T('NewName')); this.#wave = DEFAULT_WAVE;
            return this.render();
        }
        if (kind === 'prepare') return this.#prepare();
    }

    async #load(id) {
        const plan = getPlan(id);
        if (!plan) return;
        this.#plan = plan;
        this.#wave = plan.waves[0]?.id ?? DEFAULT_WAVE;
        this.#dirty = false;
        // changes against the stored state are shown; recalculating with the current values is a deliberate act
        const enemies = await this.#loadEnemies();
        const current = { xp: Object.fromEntries(this.#members().map((r) => [r.uuid, r.manualXp ?? r.xp])), tv: {} };
        for (const e of plan.entries) {
            const hit = enemies.find((x) => x.uuid === e.uuid);
            if (hit) current.tv[e.uuid] = { tv: hit.tv, origin: hit.origin, role: hit.role, name: hit.name };
            else if (!uuidExists(e.uuid)) current.tv[e.uuid] = undefined;
        }
        plan.unresolved = plan.entries.filter((e) => !(e.uuid in current.tv) || current.tv[e.uuid] === undefined).map((e) => e.uuid).filter((u) => !uuidExists(u));
        const changes = changesSince(plan, { xp: current.xp, tv: Object.fromEntries(Object.entries(current.tv).filter(([, v]) => v !== undefined)) });
        if (changes.length) {
            const lines = changes.map((c) => `<li>${esc(c.kind === 'xp' ? `${T('SpentXp')}: ${nf(c.was)} → ${nf(c.now)}` : c.kind === 'tv' ? `${c.name}: TV ${c.was ?? '–'} → ${c.now ?? '–'}` : `${c.name}: ${T('Unresolved')}`)}</li>`).join('');
            const ok = await DialogV2.confirm({ window: { title: T('Changes') }, content: `<p>${esc(T('ChangesText'))}</p><ul>${lines}</ul>`, yes: { label: T('Recalculate') }, no: { label: T('KeepStored') }, rejectClose: false, modal: false });
            if (ok) { refreshEntries(plan, current.tv); this.#dirty = true; }
        }
        this.render();
    }

    async #import() {
        const text = await DialogV2.prompt({ window: { title: T('Menu.import') }, content: `<p class="dim">${esc(T('ImportHint'))}</p><textarea name="t" rows="14" style="width:100%"></textarea>`, ok: { label: T('Preview'), callback: (e, b) => b.form.elements.t.value }, rejectClose: false, modal: false });
        if (!text) return;
        const r = importPlan(text, foundry.utils.randomID(10), uuidExists);
        if (!r.ok) return ui.notifications.error(`${T('ImportFailed')}: ${r.errors.join(', ')}`);
        const existing = listPlans().some((p) => p.name === r.plan.name);
        const html = `<p><b>${esc(r.plan.name)}</b>: ${r.plan.entries.length} ${esc(T('Lines'))}, ${r.plan.waves.length} ${esc(T('Waves'))}</p>${existing ? `<p class="warn">${esc(T('ImportSameName'))}</p>` : ''}${r.missing.length ? `<p class="warn">${esc(T('ImportMissing', { n: r.missing.length }))}</p><ul>${r.missing.map((u) => `<li>${esc(u)}</li>`).join('')}</ul>` : ''}${r.warnings.length ? `<p class="dim">${esc(T('ImportWarnings', { n: r.warnings.length }))}</p>` : ''}`;
        if (!(await DialogV2.confirm({ window: { title: T('ImportPreview') }, content: html, yes: { label: T('Menu.import') }, rejectClose: false, modal: false }))) return;
        r.plan.created = 0;
        await savePlan(r.plan);
        this.#plan = r.plan;
        this.#wave = r.plan.waves[0].id;
        this.#dirty = false;
        this.render();
    }

    async #prepare() {
        if (this.#busy) return;
        this.#busy = true;
        try {
            await savePlan(this.#plan);
            this.#dirty = false;
            await prepareScenePreview(this.#plan, this.#wave, { onChanged: async () => { this.#plan = getPlan(this.#plan.id) ?? this.#plan; this.render(); } });
        } finally {
            this.#busy = false;
        }
    }

    async close(options) {
        this.#resize?.disconnect();
        if (this.#dirty && game.user.isGM && !options?.force) {
            const ok = await DialogV2.confirm({ window: { title: T('Unsaved') }, content: `<p>${esc(T('UnsavedText'))}</p>`, rejectClose: false, modal: false });
            if (!ok) return this;
        }
        return super.close(options);
    }
}

export { addWaveToCombat };
