/**
 * Tactica Imperialis: prepare a scene (preview first, tokens only after the GM confirms), add tokens to a combat exactly once,
 * and the Combat Tracker row. Nothing here starts a combat or rolls initiative.
 */
import { tr } from '../i18n.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { wavesDueAtRound } from './encounter.mjs';
import { getPlan, isGM, listPlans, newId, savePlan } from './store.mjs';
import { uuidExists, tvOfUuid } from './world.mjs';
import { summarizeGroup } from './tt.mjs';
import { trackerSummary } from './tracker.mjs';

const { DialogV2 } = foundry.applications.api;
const T = (k, d) => tr(`DH2.Tactica.${k}`, d);
const esc = (s) => foundry.utils.escapeHTML(String(s ?? ''));
const FOLDER = 'Tactica Imperialis';

const flagOf = (doc) => doc.getFlag(SYSTEM_ID, 'tactica') ?? null;

/* ----------------------------- prepare scene ---------------------------- */

export async function prepareScenePreview(plan, waveId, { onChanged } = {}) {
    if (!isGM()) return ui.notifications.warn(T('GmOnly'));
    const wave = plan.waves.find((w) => w.id === waveId) ?? plan.waves[0];
    const entries = plan.entries.filter((e) => e.wave === wave.id);
    if (!entries.length) return ui.notifications.warn(T('NoEntries'));
    const missing = entries.filter((e) => !uuidExists(e.uuid));
    const fromPack = entries.filter((e) => !missing.includes(e) && e.uuid.startsWith('Compendium.'));
    const scenes = game.scenes.map((s) => `<option value="${s.uuid}" ${(plan.sceneUuid ? s.uuid === plan.sceneUuid : s.id === canvas.scene?.id) ? 'selected' : ''}>${esc(s.name)}</option>`).join('');
    const waveOptions = plan.waves.map((w, i) => `<option value="${w.id}" ${w.id === wave.id ? 'selected' : ''}>${esc(w.name || T('WaveN', { n: i + 1 }))}${w.prepared ? ` (${esc(T('AlreadyPrepared'))})` : ''}</option>`).join('');
    const list = entries.map((e) => `<li>${e.count} × ${esc(e.name)}${missing.includes(e) ? ` <span class="chip bad">${esc(T('Unresolved'))}</span>` : ''}</li>`).join('');
    const content = `<form class="dh-tactica-prep"><div class="form-group"><label>${esc(T('TargetScene'))}</label><select name="scene">${scenes}</select></div>
        <div class="form-group"><label>${esc(T('Wave'))}</label><select name="wave">${waveOptions}</select></div>
        <div class="form-group"><label>${esc(T('Placement'))}</label><select name="placement"><option value="view">${esc(T('PlaceView'))}</option><option value="center">${esc(T('PlaceCenter'))}</option></select></div>
        <div class="form-group"><label>${esc(T('HiddenPlacement'))}</label><input type="checkbox" name="hidden" checked></div>
        <ul>${list}</ul>${missing.length ? `<p style="color:#d08a7a">${esc(T('PrepMissing', { n: missing.length }))}</p>` : ''}
        ${fromPack.length ? `<p>${esc(T('PrepImport', { n: new Set(fromPack.map((e) => e.uuid)).size }))}</p>` : ''}<p class="notes">${esc(T('PrepNote'))}</p></form>`;
    const result = await DialogV2.wait({
        window: { title: T('PrepareScene'), icon: 'fa-solid fa-compass' }, content, rejectClose: false, modal: false,
        buttons: [
            { action: 'go', label: T('Confirm'), default: true, icon: 'fa-solid fa-check', callback: (ev, b) => ({ scene: b.form.elements.scene.value, wave: b.form.elements.wave.value, placement: b.form.elements.placement.value, hidden: b.form.elements.hidden.checked }) },
            { action: 'cancel', label: T('Cancel') },
        ],
    });
    if (!result || typeof result !== 'object') return null; // cancelled: nothing was changed
    const out = await executePrepare(plan.id, result);
    await onChanged?.();
    return out;
}

/** Tokens are created exactly once per entry copy: a claim on the wave (re-read before and after) and a check of the flags on the scene */
export async function executePrepare(planId, { scene: sceneUuid, wave: waveId, placement, hidden }) {
    if (!isGM()) return null;
    const scene = await fromUuid(sceneUuid);
    if (!scene) return ui.notifications.warn(T('Missing'));
    let plan = getPlan(planId);
    let wave = plan?.waves.find((w) => w.id === waveId);
    if (!wave) return null;
    if (wave.prepared?.status === 'running' && Date.now() - wave.prepared.at < 60000) return ui.notifications.warn(T('AlreadyRunning'));
    const claim = newId();
    wave.prepared = { ...(wave.prepared ?? {}), status: 'running', claim, at: Date.now(), by: game.user.id };
    plan.sceneUuid = sceneUuid;
    await savePlan(plan);
    plan = getPlan(planId);
    wave = plan.waves.find((w) => w.id === waveId);
    if (wave.prepared?.claim !== claim) return ui.notifications.warn(T('AlreadyRunning'));

    const folder = await ensureFolder();
    const existing = new Map();
    for (const t of scene.tokens) { const f = flagOf(t); if (f?.planId === planId) existing.set(`${f.waveId}|${f.entryUuid}|${f.index}`, t.id); }
    const entries = plan.entries.filter((e) => e.wave === waveId);
    const unresolved = [];
    const data = [];
    const dims = { size: scene.grid.size, cols: Math.max(1, Math.ceil(Math.sqrt(entries.reduce((s, e) => s + e.count, 0)))) };
    const centre = placement === 'view' && canvas.scene?.id === scene.id ? { x: canvas.stage.pivot.x, y: canvas.stage.pivot.y } : { x: scene.dimensions.sceneX + scene.dimensions.sceneWidth / 2, y: scene.dimensions.sceneY + scene.dimensions.sceneHeight / 2 };
    let n = 0;
    for (const e of entries) {
        const actor = await worldActorFor(e.uuid, folder);
        if (!actor) { unresolved.push(e.uuid); continue; }
        for (let i = 0; i < e.count; i++) {
            const idx = n++;
            if (existing.has(`${waveId}|${e.uuid}|${i}`)) continue;
            const x = centre.x + ((idx % dims.cols) - dims.cols / 2) * dims.size;
            const y = centre.y + (Math.floor(idx / dims.cols) - dims.cols / 2) * dims.size;
            const doc = await actor.getTokenDocument({ x: Math.round(x / dims.size) * dims.size, y: Math.round(y / dims.size) * dims.size, hidden: !!hidden });
            const obj = doc.toObject();
            obj.flags = { ...(obj.flags ?? {}), [SYSTEM_ID]: { ...(obj.flags?.[SYSTEM_ID] ?? {}), tactica: { planId, waveId, entryUuid: e.uuid, index: i } } };
            data.push(obj);
        }
    }
    const created = data.length ? await scene.createEmbeddedDocuments('Token', data) : [];
    plan = getPlan(planId);
    wave = plan.waves.find((w) => w.id === waveId);
    wave.prepared = { status: 'done', claim, at: Date.now(), by: game.user.id, sceneUuid, tokenIds: [...(wave.prepared?.tokenIds ?? []), ...created.map((t) => t.id)], unresolved };
    if (plan.startValue === undefined) plan.startValue = plan.entries.filter((e) => plan.waves.find((w) => w.id === e.wave)?.activated).reduce((s, e) => s + (e.tv ?? 0) * e.count, 0);
    plan.ttAtPrepare = plan.ttAtPrepare ?? null;
    await savePlan(plan);
    ui.notifications.info(T('Prepared', { n: created.length }));
    if (unresolved.length) ui.notifications.warn(T('PrepMissing', { n: unresolved.length }));
    return { created, unresolved };
}

async function ensureFolder() {
    let f = game.folders.find((x) => x.type === 'Actor' && x.name === FOLDER);
    if (!f) f = await Folder.create({ name: FOLDER, type: 'Actor' });
    return f;
}

/** A world actor for the UUID: a world actor as it is, a compendium actor imported once (found again by its source flag) */
async function worldActorFor(uuid, folder) {
    const doc = await fromUuid(uuid);
    if (!doc) return null;
    if (!doc.pack) return doc;
    const known = game.actors.find((a) => a.getFlag(SYSTEM_ID, 'tacticaSource') === uuid);
    if (known) return known;
    const imported = await Actor.implementation.create({ ...doc.toObject(), folder: folder?.id, flags: { ...(doc.flags ?? {}), [SYSTEM_ID]: { ...(doc.flags?.[SYSTEM_ID] ?? {}), tacticaSource: uuid } } });
    return imported;
}

/* ------------------------------ combat --------------------------------- */

/** Adds the tokens of a prepared wave to the combat of its scene, each token exactly once; an existing combat is kept, nothing is started */
export async function addWaveToCombat(planId, waveId) {
    if (!isGM()) return null;
    const plan = getPlan(planId);
    const wave = plan?.waves.find((w) => w.id === waveId);
    if (!wave?.prepared?.sceneUuid) return ui.notifications.warn(T('NotPrepared'));
    const scene = await fromUuid(wave.prepared.sceneUuid);
    if (!scene) return ui.notifications.warn(T('Missing'));
    let combat = game.combats.find((c) => c.scene?.id === scene.id) ?? null;
    if (!combat) combat = await Combat.create({ scene: scene.id, active: false });
    const tokens = scene.tokens.filter((t) => { const f = flagOf(t); return f?.planId === planId && f.waveId === waveId; });
    // read again right before writing: a second GM or a double click must not add the same token twice
    const have = new Set(combat.combatants.map((c) => c.tokenId));
    const add = tokens.filter((t) => !have.has(t.id)).map((t) => ({ tokenId: t.id, sceneId: scene.id, actorId: t.actorId, hidden: t.hidden }));
    if (add.length) await combat.createEmbeddedDocuments('Combatant', add);
    const planIds = new Set(combat.getFlag(SYSTEM_ID, 'tacticaPlans') ?? []);
    if (!planIds.has(planId)) { planIds.add(planId); await combat.setFlag(SYSTEM_ID, 'tacticaPlans', [...planIds]); }
    ui.notifications.info(T('AddedToCombat', { n: add.length }));
    return { combat, added: add.length };
}

/* -------------------------- combat tracker row ------------------------- */

function renderRow(app, html) {
    if (!isGM()) return;
    const root = html instanceof HTMLElement ? html : html?.[0];
    const combat = app.viewed ?? game.combat;
    if (!root || !combat) return;
    root.querySelector('.dh-tactica-row')?.remove();
    const ids = combat.getFlag(SYSTEM_ID, 'tacticaPlans') ?? [];
    if (!ids.length) return;
    const rows = ids.map((id) => getPlan(id)).filter(Boolean).map((plan) => {
        const cs = combat.combatants.map((c) => {
            const f = c.token ? flagOf(c.token) : null;
            return { pc: c.actor?.type === 'acolyte' && !f, planId: f?.planId, wave: f?.waveId, entryUuid: f?.entryUuid, tv: f?.tv ?? null, defeated: !!c.isDefeated };
        });
        const group = summarizeGroup((plan.groupUuids ?? []).map((u) => fromUuidSync(u)).filter(Boolean).map((a) => ({ id: a.id, name: a.name, xp: a._source.system.experience?.used, manualXp: plan.manualXp?.[a.uuid] })));
        const s = trackerSummary(plan, cs, { groupTT: group.tt });
        return `<details class="dh-tactica-row" style="margin:4px 8px;border:1px solid var(--ds-line);background:var(--ds-bg-2);color:var(--ds-parchment)"><summary style="cursor:pointer;padding:3px 8px"><i class="fa-solid fa-compass" style="color:var(--ds-accent)"></i> ${esc(plan.name)} · ${esc(T('Tracker.Active'))} ${s.active}${s.groupTT !== null ? ` / TT ${s.groupTT}` : ''}</summary>
            <div style="padding:4px 8px;display:grid;grid-template-columns:1fr auto;gap:2px 12px"><span>${esc(T('GroupTT'))}</span><b>${s.groupTT ?? '–'}</b><span>${esc(T('Tracker.Start'))}</span><b>${s.start}</b><span>${esc(T('Tracker.Active'))}</span><b>${s.active}${s.unrated ? ` (+${s.unrated} ${esc(T('Unrated'))})` : ''}</b><span>${esc(T('Tracker.Reserve'))}</span><b>${s.reserve}</b><span>${esc(T('Tracker.Counts'))}</span><b>${s.pcs} / ${s.npcs}</b></div></details>`;
    });
    if (!rows.length) return;
    const anchor = root.querySelector('.combat-tracker, ol, .directory-list') ?? root.firstElementChild;
    anchor?.insertAdjacentHTML('beforebegin', rows.join(''));
}

const noticed = new Set();

async function onRound(combat, changes) {
    if (!isGM() || changes.round === undefined || game.users.activeGM?.id !== game.user.id) return;
    for (const id of combat.getFlag(SYSTEM_ID, 'tacticaPlans') ?? []) {
        const plan = getPlan(id);
        if (!plan) continue;
        for (const w of wavesDueAtRound(plan, combat.round)) {
            const key = `${combat.id}|${id}|${w.id}`;
            if (noticed.has(key)) continue;
            noticed.add(key);
            // a notice for the GM only: the wave is activated after the GM confirms
            const ok = await DialogV2.confirm({ window: { title: T('WaveDue') }, content: `<p>${esc(T('WaveDueText', { plan: plan.name, wave: w.name || w.id, round: combat.round }))}</p>`, yes: { label: T('Activate') }, no: { label: T('Later') }, rejectClose: false, modal: false });
            if (ok) {
                const fresh = getPlan(id);
                const wv = fresh?.waves.find((x) => x.id === w.id);
                if (wv && !wv.activated) { wv.activated = true; await savePlan(fresh); }
                ui.combat?.render();
            }
        }
    }
}

export function registerTacticaHooks() {
    Hooks.on('renderCombatTracker', renderRow);
    Hooks.on('updateCombat', (combat, changes) => onRound(combat, changes).catch((e) => console.error('Tactica', e)));
    for (const h of ['updateCombatant', 'createCombatant', 'deleteCombatant']) Hooks.on(h, () => { if (isGM()) ui.combat?.render(); });
}
export { listPlans, tvOfUuid };
