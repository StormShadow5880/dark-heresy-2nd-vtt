/**
 * Death of an enemy token (Foundry glue; rules in rules/npc-critical.mjs and rules/death-record.mjs).
 * - settings of the critical-damage house rules (Troop, Master) and of the automatic death record;
 * - finds the token that was really hit (linked tokens share one actor: the record belongs to ONE token);
 * - writes the PUBLIC record on the token (`flags.<system>.deathRecord`) and the secret part into the GM-only store;
 * - marks the token as dead like Foundry does (defeated status + combatant), takes everything back on Undo / revival.
 * Only a GM client writes; a player's client asks the executor GM over the socket.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { DEFAULT_SETTINGS, isDeadByCritical, roleOfActor } from '../rules/npc-critical.mjs';
import { DEATH_FLAG, buildDeathRecord, publicPart, shouldRecord, revokeByEvent, reviveRecord, isLive } from '../rules/death-record.mjs';
import { isExecutor } from '../actions/gm-executor.mjs';
import * as store from '../loot/death-store.mjs';

const SOCKET = `system.${SYSTEM_ID}`;

export function registerDeathSettings() {
    const reg = (key, name, hint, def = true) => game.settings.register(SYSTEM_ID, key, { name, hint, scope: 'world', config: true, type: Boolean, default: def });
    reg('troopInstantDeath', 'DH2.Death.Settings.Troop', 'DH2.Death.Settings.TroopHint');
    reg('masterTrueGrit', 'DH2.Death.Settings.Master', 'DH2.Death.Settings.MasterHint');
    reg('deathRecordAuto', 'DH2.Death.Settings.Auto', 'DH2.Death.Settings.AutoHint');
}

/** Settings of the critical rules (falls back to the defaults without Foundry) */
export function critSettings() {
    try {
        return { troopInstantDeath: !!game.settings.get(SYSTEM_ID, 'troopInstantDeath'), masterTrueGrit: !!game.settings.get(SYSTEM_ID, 'masterTrueGrit') };
    } catch {
        return DEFAULT_SETTINGS;
    }
}
const autoOn = () => { try { return !!game.settings.get(SYSTEM_ID, 'deathRecordAuto'); } catch { return false; } };

/** The record on a token (public part) or null */
export const recordOf = (tokenDoc) => tokenDoc?.getFlag?.(SYSTEM_ID, DEATH_FLAG) ?? null;

/**
 * The token that was hit. A token actor (unlinked) knows its token; a linked actor only when the hit came with the token's uuid or exactly one
 * token of it stands on the scene. Several tokens and no hint: null (nothing is guessed, the GM marks the death by hand).
 */
export function tokenOf(actor, hintUuid = null) {
    if (hintUuid) { try { const d = fromUuidSync(hintUuid); if (d?.documentName === 'Token') return d; } catch { /* below */ } }
    if (actor?.isToken && actor.token) return actor.token;
    const tokens = actor?.getActiveTokens?.(true, true) ?? [];
    return tokens.length === 1 ? tokens[0] : null;
}

/** Marks the token as dead the way Foundry does (defeated overlay; the combatant is defeated). Does not touch wounds. */
async function markDefeated(tokenDoc) {
    try {
        const combatants = game.combats?.contents?.flatMap((c) => c.combatants.filter((x) => x.tokenId === tokenDoc.id && x.sceneId === tokenDoc.parent?.id)) ?? [];
        for (const c of combatants) if (!c.isDefeated) await c.update({ defeated: true });
        const id = CONFIG.specialStatusEffects?.DEFEATED;
        if (id && tokenDoc.actor && !tokenDoc.actor.statuses?.has(id)) await tokenDoc.actor.toggleStatusEffect(id, { active: true, overlay: true });
    } catch (e) {
        console.warn('Dark Heresy 2e | could not mark the token as defeated', e);
    }
}

/**
 * Records ONE lethal hit. Idempotent: the same event or a later hit changes nothing.
 * @param d { tokenUuid, actorUuid, fields for buildDeathRecord }
 */
export async function recordDeath(d) {
    if (!game.user.isGM) return game.users.activeGM ? game.socket.emit(SOCKET, { type: 'death-record', data: d }) : null;
    if (!isExecutor() && !d.force) return null; // one GM window writes (a second GM window of the same world leaves it to the executor)
    const tokenDoc = d.tokenUuid ? await fromUuid(d.tokenUuid) : null;
    if (!tokenDoc || tokenDoc.documentName !== 'Token') return null;
    const existing = recordOf(tokenDoc);
    if (!shouldRecord(existing, d.eventId).create) return existing;
    const full = buildDeathRecord({ ...d, tokenUuid: tokenDoc.uuid });
    await store.mutate((all) => ({ ...all, [full.deathId]: { tokenUuid: tokenDoc.uuid, record: full, results: {}, boardId: null, at: Date.now() } }));
    await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, publicPart(full));
    if (!d.silent) await markDefeated(tokenDoc);
    return full;
}

/** Called when the hit is taken back (Undo): the record of that event becomes invalid; the GM is told about conflicts */
export async function revokeDeath({ tokenUuid, eventId }) {
    if (!game.user.isGM) return game.users.activeGM ? game.socket.emit(SOCKET, { type: 'death-revoke', data: { tokenUuid, eventId } }) : null;
    if (!isExecutor()) return null;
    const tokenDoc = tokenUuid ? await fromUuid(tokenUuid) : null;
    const rec = recordOf(tokenDoc);
    if (!rec) return null;
    const entry = await store.entryOf(rec.deathId);
    const board = lootBoardOf(rec);
    const r = revokeByEvent({ ...(entry?.record ?? rec), ...rec }, eventId, { delivered: !!board?.lines?.some((l) => l.originKey?.startsWith(`${rec.deathId}:`) && l.delivered) });
    if (!r.changed) return null;
    await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, publicPart(r.record));
    await store.mutate((all) => {
        const e = all[rec.deathId];
        return e ? { ...all, [rec.deathId]: { ...e, record: r.record } } : all;
    });
    if (r.conflict) ChatMessage.create({ whisper: ChatMessage.getWhisperRecipients('GM').map((u) => u.id), content: `<div class="dh-ui dh-card"><p class="dh-note dh-note--alert">${foundry.utils.escapeHTML(tr(`DH2.Death.Conflict.${r.conflict}`, { name: tokenDoc.name }))}</p></div>` });
    return r.record;
}

const lootBoardOf = (rec) => {
    try { const b = game.settings.get(SYSTEM_ID, 'lootBoard'); return b?.id && b.id === rec?.lootBoardId ? b : null; } catch { return null; }
};

/** A real revival (the defeated status is removed): the record is closed, the next death makes a new one */
export async function reviveToken(tokenDoc) {
    if (!game.user.isGM || !isExecutor()) return;
    const rec = recordOf(tokenDoc);
    if (!isLive(rec)) return;
    const next = reviveRecord(rec);
    await tokenDoc.setFlag(SYSTEM_ID, DEATH_FLAG, publicPart(next));
    await store.mutate((all) => {
        const e = all[rec.deathId];
        return e ? { ...all, [rec.deathId]: { ...e, record: { ...e.record, status: 'revived' } } } : all;
    });
}

/** The GM marks a death by hand (token HUD / dialog): cause and zone may be unknown */
export function markDeadManually(tokenDoc, { cause = null, hitLocation = null, areaOfEffect = null } = {}) {
    return recordDeath({ tokenUuid: tokenDoc.uuid, eventId: `manual:${foundry.utils.randomID(8)}`, lootCause: cause, hitLocation, areaOfEffect, deathTrigger: 'manual', resolution: 'manual', combatId: game.combat?.id ?? null, round: game.combat?.round ?? null });
}

export function registerDeath() {
    game.socket.on(SOCKET, (data) => {
        if (!isExecutor()) return;
        if (data?.type === 'death-record') recordDeath(data.data);
        if (data?.type === 'death-revoke') revokeDeath(data.data);
    });
    // an NPC that reaches the dead state by ANY way (sheet buttons, Tactica, the damage tool) gets the death record and the defeated overlay;
    // the damage tool writes its own record first (with the weapon and the zone), so this waits a moment and only fills the gap
    Hooks.on('updateActor', (actor, change) => {
        if (actor.type !== 'npc' || !isExecutor() || !autoOn()) return;
        if (foundry.utils.getProperty(change, 'system.wounds.critical') === undefined) return;
        const crit = Number(actor.system?.wounds?.critical) || 0;
        const role = roleOfActor(actor);
        if (!isDeadByCritical({ role, critical: crit, settings: critSettings() })) return;
        setTimeout(async () => {
            try {
                const tok = tokenOf(actor);
                if (!tok || isLive(recordOf(tok))) return;
                await recordDeath({ tokenUuid: tok.uuid, eventId: `sheet:${actor.id}:${crit}:${Date.now()}`, role, deathTrigger: crit >= 10 ? 'criticalTotal' : 'troopCritical', criticalDamageTotal: crit, resolution: 'manual', combatId: game.combat?.id ?? null, round: game.combat?.round ?? null });
            } catch (e) { console.warn('Dark Heresy 2e | death of the sheet', e); }
        }, 1500);
    });
    // the defeated status of a token is taken away: a revival
    Hooks.on('deleteCombatant', () => {});
    Hooks.on('updateCombatant', (c, change) => {
        if (change.defeated === false && isExecutor()) { const t = c.token; if (t) reviveToken(t); }
    });
    Hooks.on('deleteActiveEffect', (effect) => {
        if (!isExecutor()) return;
        const id = CONFIG.specialStatusEffects?.DEFEATED;
        if (id && effect.statuses?.has?.(id)) { const t = effect.parent?.token ?? effect.parent?.getActiveTokens?.(true, true)?.[0]; if (t) reviveToken(t); }
    });
}

export { autoOn as deathAutoOn };
