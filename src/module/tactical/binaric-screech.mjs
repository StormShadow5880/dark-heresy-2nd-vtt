/**
 * Binaric Screech (Core Rulebook p. 396 for NPCs; a house-rule talent for player characters): a Haywire field at a point you can see, up to 30 m,
 * radius = Intelligence bonus in metres. One d10 for the whole field; it decays Dead Zone -> Major -> Minor (rules/tactical/haywire.mjs), counted on
 * the initiative position of the user. The cooldown (1d5 rounds) starts with the attempt. Fields and cooldowns live on the combat (tactical-store.mjs).
 * The effect on tests, movement and fatigue is offered by `fieldAt()` / the card of the field; the GM buttons correct it. NOT verified in a real Foundry.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { L, chat, localisedDialog, notify } from './texts.mjs';
import { bookAction, previewAction } from '../combat/action-account.mjs';
import { tacticalByName } from '../rules/tactical/actions.mjs';
import { advance, bookFatigue, currentLevel, isOver, newField, levelOfRoll, strongest, testMalus, servoMovement } from '../rules/tactical/haywire.mjs';
import { RANGE_M, circleTouchesRect, cooldownText, metres, pointCheck, radiusOf, readyIn, startCooldown } from '../rules/tactical/screech.mjs';
import { change, stateOf } from './tactical-store.mjs';
import { fieldAt, haywireLevelFor } from './haywire-lookup.mjs';
import { sendRequest, hasGM } from '../actions/gm-executor.mjs';

const DialogV2 = localisedDialog(foundry.applications.api.DialogV2);
const SOCKET = `system.${SYSTEM_ID}`;
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const LEVEL_NAME = { minor: 'Minor Haywire (−10)', major: 'Major Haywire (−20)', dead: 'Dead Zone' };
let executorApi = null;

/** The player picks a point on the canvas: the next click, Escape cancels */
function pickPoint() {
    return new Promise((resolve) => {
        notify.info('Click the centre of the field on the map (Escape cancels).');
        const done = (v) => { canvas.stage.off('pointerdown', onDown); window.removeEventListener('keydown', onKey, true); resolve(v); };
        const onDown = (ev) => done(canvas.stage.toLocal(ev.global ?? ev.data?.global));
        const onKey = (ev) => ev.key === 'Escape' && done(null);
        canvas.stage.once('pointerdown', onDown);
        window.addEventListener('keydown', onKey, true);
    });
}

const tokenOf = (actor) => canvas.tokens?.placeables.find((t) => t.actor === actor && t.document.id === game.combat?.combatant?.tokenId) ?? actor.getActiveTokens()[0];
const seen = (origin, point) => !CONFIG.Canvas.polygonBackends.sight.testCollision(origin, point, { type: 'sight', mode: 'any' });

export async function startScreech(actor) {
    const action = tacticalByName('Binaric Screech');
    const combat = game.combat;
    const combatant = combat?.combatants.find((c) => c.actorId === actor.id && c.id === combat.combatant?.id);
    if (!combat?.started || !combatant) return notify.warn('Binaric Screech is only available on your turn in a running combat.'), false;
    if (!hasGM()) return notify.warn('No GM is connected.'), false;
    const cooldown = stateOf(combat).cooldowns[actor.id];
    if (readyIn(cooldown, combat.round) > 0) return notify.warn(`Binaric Screech: ${cooldownText(cooldown)}.`), false;
    const check = previewAction(combatant, { name: action.name, cost: 1, subtypes: action.subtype, tactical: true });
    if (!check.ok) return notify.warn(check.problems.map((p) => p.text).join(' ')), false;
    const token = tokenOf(actor);
    if (!token) return notify.warn('The character has no token on this scene.'), false;
    const int = actor.getCharacteristicFuzzy?.('Intelligence');
    const radius = radiusOf(int?.bonus);
    const point = await pickPoint();
    if (!point) return false;
    const m = canvas.grid.measurePath([token.center, point]);
    const distanceM = metres(m.distance, canvas.scene.grid.units);
    const ok = pointCheck({ distanceM, visible: seen(token.center, point) });
    if (!ok.ok) return notify.warn({ unit: `The scene unit "${canvas.scene.grid.units}" is not metres: the GM places the field by hand.`, range: `The point is ${distanceM?.toFixed(1)} m away; the limit is ${RANGE_M} m.`, sight: 'You have no line of sight to that point.' }[ok.reason]), false;
    const skill = actor.skills?.techUse;
    const ask = await DialogV2.confirm({ classes: ['dh-ui', 'dh-dialog'], window: { title: 'Binaric Screech' }, content: `<p>Half Action (Attack and Concentration). Tech-Use test at +10 (${(skill?.current ?? 0) + 10}%). Point ${distanceM.toFixed(1)} m away, radius ${radius} m (Intelligence bonus). The cooldown of 1d5 rounds starts with this attempt, even if the test fails.</p><p>Continue?</p>`, rejectClose: false, modal: false });
    if (ask !== true) return false;
    const opId = foundry.utils.randomID(16);
    const booked = await bookAction(combatant, { id: opId, name: action.name, cost: 1, subtypes: action.subtype, tactical: true }, combat);
    if (!booked.ok) return notify.warn(booked.problems.join(' ')), false;
    if (booked.replay) return false;
    const test = await actor.rollCheck((skill?.current ?? 0) + 10);
    const payload = { type: 'tactical-screech', opId: `${opId}-apply`, userId: game.user.id, actorId: actor.id, source: { combatantId: combatant.id, tokenUuid: token.document.uuid }, success: test.success, rolled: test.roll.total, target: (skill?.current ?? 0) + 10, point: { x: point.x, y: point.y }, radiusM: radius, distanceM, sceneId: canvas.scene.id };
    if (executorApi?.isExecutor()) await executorApi.runOnce({ id: payload.opId, kind: payload.type, label: 'screech' }, () => applyScreech(payload));
    else await sendRequest(payload);
    return true;
}

async function applyScreech(p) {
    const combat = game.combat;
    const source = combat?.combatants.get(p.source.combatantId);
    if (!source) return;
    const lines = [`Tech-Use test at ${p.target}%: rolled ${p.rolled}, ${p.success ? 'success' : 'failure'}.`];
    const d5roll = (await new Roll('1d5').evaluate()).total;
    let field = null;
    await change(async (state) => {
        state.cooldowns[p.actorId] = startCooldown(state.cooldowns[p.actorId], { round: combat.round, roll: d5roll });
        if (p.success) {
            const roll = (await new Roll('1d10').evaluate()).total;
            const d5 = roll >= 9 ? (await new Roll('1d5').evaluate()).total : null;
            field = newField({ id: foundry.utils.randomID(16), combatUuid: combat.uuid, sceneId: p.sceneId, center: p.point, radiusM: p.radiusM, roll, d5, round: combat.round, anchorCombatantId: p.source.combatantId, sourceTokenUuid: p.source.tokenUuid });
            lines.push(`d10: ${roll}${d5 ? `, prolonged: d5 ${d5}` : ''}. ${field.steps.length ? `Field: ${field.steps.map((s) => LEVEL_NAME[s]).join(' → ')}.` : 'No effect.'}`);
            if (field.steps.length) state.fields.push(field);
        }
        return state;
    }, combat);
    lines.push(`Cooldown: ${cooldownText(stateOf(combat).cooldowns[p.actorId])} (1d5 = ${d5roll}).`);
    if (field?.steps.length) {
        const scene = game.scenes.get(p.sceneId);
        const px = scene.grid.size / scene.grid.distance;
        const [region] = await scene.createEmbeddedDocuments('Region', [{ name: 'Binaric Screech', color: '#8a2be2', shapes: [{ type: 'circle', x: p.point.x, y: p.point.y, radius: p.radiusM * px }], visibility: 2, flags: { [SYSTEM_ID]: { tacticalField: field.id } } }]).catch(() => []);
        if (region) await change((s) => { const f = s.fields.find((x) => x.id === field.id); if (f) f.regionUuid = region.uuid; return s; }, combat);
        lines.push('Within the field only the strongest level applies; levels never add. Technology-dependent tests suffer the malus, a Dead Zone shuts the technology down; creatures with organs of the machine take Fatigue (at most 1 per round).');
    }
    const buttons = field?.steps.length ? `<p>${['check:Check affected', 'level:Correct level', 'end:End field'].map((b) => { const [a, l] = b.split(':'); return `<button type="button" data-tactical-field="${field.id}" data-act="${a}">${l}</button>`; }).join(' ')}</p>` : '';
    await chat({ speaker: ChatMessage.getSpeaker({ actor: source.actor }), content: `<div class="dh-ui dh-card"><h3>Binaric Screech</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}${buttons}</div>` });
}

/** A Haywire weapon or grenade (tactical/haywire-weapon.mjs): the same field, the same decay, anchored on the initiative place of the attacker */
export async function applyHaywireWeapon(p) {
    const combat = game.combat;
    if (!combat?.started) return;
    const roll = (await new Roll('1d10').evaluate()).total;
    const d5 = roll >= 9 ? (await new Roll('1d5').evaluate()).total : null;
    const field = newField({ id: foundry.utils.randomID(16), combatUuid: combat.uuid, sceneId: p.sceneId, center: p.point, radiusM: p.radiusM, roll, d5, round: combat.round, anchorCombatantId: p.anchorCombatantId, sourceTokenUuid: p.sourceTokenUuid });
    const lines = [`${p.weapon}: Haywire field of ${p.radiusM} m. d10: ${roll}${d5 ? `, prolonged: d5 ${d5}` : ''}. ${field.steps.length ? `Field: ${field.steps.map((s) => LEVEL_NAME[s]).join(' → ')}.` : 'No effect.'}`];
    if (field.steps.length) {
        await change((state) => { state.fields.push(field); return state; }, combat);
        const scene = game.scenes.get(p.sceneId);
        const px = scene.grid.size / scene.grid.distance;
        const [region] = await scene.createEmbeddedDocuments('Region', [{ name: 'Haywire', color: '#8a2be2', shapes: [{ type: 'circle', x: p.point.x, y: p.point.y, radius: p.radiusM * px }], visibility: 2, flags: { [SYSTEM_ID]: { tacticalField: field.id } } }]).catch(() => []);
        if (region) await change((s) => { const f = s.fields.find((x) => x.id === field.id); if (f) f.regionUuid = region.uuid; return s; }, combat);
        lines.push('A second field in the same place does not add: only the strongest level counts. The field weakens one step each round (counted on the turn of the attacker).');
    }
    const buttons = field.steps.length ? `<p>${['check:Check affected', 'level:Correct level', 'end:End field'].map((b) => { const [a, l] = b.split(':'); return `<button type="button" data-tactical-field="${field.id}" data-act="${a}">${l}</button>`; }).join(' ')}</p>` : '';
    await chat({ content: `<div class="dh-ui dh-card"><h3>Haywire</h3>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}${buttons}</div>` });
}

export { testMalus, servoMovement, fieldAt, haywireLevelFor };

/** Turn start (the active GM window): the field decays when the turn of its anchor begins in a later round; an ended field loses its Region */
export async function sweepFields(combat) {
    if (!combat?.started || game.user !== game.users.activeGM) return;
    const notes = [];
    await change(async (state) => {
        const out = [];
        for (const f of state.fields) {
            const n = f.anchorCombatantId === combat.combatant?.id ? advance(f, combat.round) : f;
            if (n !== f) notes.push({ field: n, over: isOver(n) });
            if (isOver(n)) { if (n.regionUuid) (await fromUuid(n.regionUuid))?.delete(); continue; }
            out.push(n);
        }
        state.fields = out;
        return state;
    }, combat);
    for (const { field, over } of notes) await chat({ content: `<div class="dh-ui dh-card"><p>Binaric Screech field: ${over ? 'it ends' : esc(LEVEL_NAME[currentLevel(field)])}.</p></div>` });
}

export function registerScreech(api) {
    executorApi = api;
    game.socket.on(SOCKET, (data) => {
        if (data?.type === 'tactical-screech' && api.isExecutor()) api.runOnce({ id: data.opId, kind: data.type, label: 'screech' }, () => applyScreech(data));
        if (data?.type === 'tactical-haywire' && api.isExecutor()) api.runOnce({ id: data.opId, kind: data.type, label: 'haywire' }, () => applyHaywireWeapon(data));
    });
    // the GM buttons of the field card
    Hooks.on('renderChatMessageHTML', (message, html) => {
        if (!game.user.isGM) return;
        html.querySelectorAll('button[data-tactical-field]').forEach((b) => b.addEventListener('click', async () => {
            const combat = game.combat;
            const f = stateOf(combat).fields.find((x) => x.id === b.dataset.tacticalField);
            if (!f) return notify.info('The field no longer exists.');
            if (b.dataset.act === 'check') {
                const scene = game.scenes.get(f.sceneId);
                const names = scene.tokens.filter((t) => fieldAt(t) && fieldAt(t) !== null && circleTouchesRect(f.center, f.radiusM * scene.grid.size / scene.grid.distance, { x: t.x, y: t.y, w: t.width * scene.grid.size, h: t.height * scene.grid.size })).map((t) => t.name);
                return chat({ whisper: [game.user.id], content: `<div class="dh-ui dh-card"><p>Touched by the field now (${esc(LEVEL_NAME[currentLevel(f)])}): ${esc(names.join(', ') || 'nobody')}. Technology classification of their items is yours to confirm.</p></div>` });
            }
            if (b.dataset.act === 'level') {
                const level = await DialogV2.wait({ window: { title: 'Correct level' }, content: '<p>Set the current level of this field.</p>', buttons: ['minor', 'major', 'dead'].map((l) => ({ action: l, label: LEVEL_NAME[l] })), rejectClose: false, modal: false }).catch(() => null);
                if (level) await change((s) => { const x = s.fields.find((y) => y.id === f.id); if (x) { x.steps = x.steps.slice(0, x.step).concat([level], x.steps.slice(x.step + 1)); } return s; }, combat);
                return;
            }
            await change((s) => { s.fields = s.fields.filter((x) => x.id !== f.id); return s; }, combat);
            if (f.regionUuid) (await fromUuid(f.regionUuid))?.delete();
        }));
    });
}


/** Dead Zone: a bearer of cybernetics takes 1 Fatigue per round (at most once per round and actor); called at the start of the turn of that combatant */
export async function deadZoneFatigue(combat, applyFatigue) {
    const combatant = combat?.combatant;
    const actor = combatant?.actor;
    if (!actor || game.user !== game.users.activeGM) return;
    if (haywireLevelFor(actor, combatant.token?.uuid) !== 'dead') return;
    if (![...actor.items].some((i) => i.type === 'cybernetic')) return;
    let fatigue = 0;
    await change((state) => {
        const r = bookFatigue(state.fatigue, actor.id, combat.round);
        state.fatigue = r.booked;
        fatigue = r.fatigue;
        return state;
    }, combat);
    if (!fatigue) return;
    await applyFatigue(actor, 1);
    await chat({ content: `<div class="dh-ui dh-card"><p>${esc(actor.name)}: Haywire Dead Zone, 1 Fatigue (cybernetics, once per round).</p></div>` });
}
