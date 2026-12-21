/**
 * Death record of ONE enemy token (pure). Only a real death creates one; the first lethal hit is the one that counts.
 * Stored on the TokenDocument (`flags.dark-heresy-2nd.deathRecord`, so two tokens of one actor never share a record). Foundry flags are readable by
 * every client, so the token only carries the PUBLIC part (what the table saw anyway); wounds, critical numbers, the role and the loot rolls live in
 * the GM-only store (loot/death-store.mjs) under the same `deathId`.
 *
 * secret record (GM store): the full record described in docs/rules/loot-damage-and-critical-npcs.md
 * public part (token): { version, deathId, eventId, tokenUuid, timestamp, status, lootCause, hitLocation, weaponName, areaOfEffect, lootProcessed, lootBoardId }
 */
import { isCause } from './loot/damage-table.mjs';

export const DEATH_VERSION = 1;
export const DEATH_FLAG = 'deathRecord';
export const STATUSES = Object.freeze(['confirmed', 'revoked', 'revived']);
export const TRIGGERS = Object.freeze(['troopCritical', 'criticalTotal', 'manual', 'effect', 'unknown']);

const PUBLIC = ['version', 'deathId', 'eventId', 'tokenUuid', 'timestamp', 'status', 'lootCause', 'hitLocation', 'weaponName', 'areaOfEffect', 'lootProcessed', 'lootBoardId'];

const rid = () => {
    const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let out = '';
    for (let i = 0; i < 16; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
};
const orNull = (v) => (v === undefined || v === '' || (typeof v === 'number' && Number.isNaN(v)) ? null : v);

/**
 * A new record. Missing information is `null`, never invented. Complete documents, items, chat messages and rolls never go in here.
 * @param i fields of the task description (see docs); `cause` is one of CAUSES or null (the GM decides when salvaging)
 */
export function buildDeathRecord(i = {}, { newId = rid, now = Date.now() } = {}) {
    return {
        version: DEATH_VERSION,
        deathId: i.deathId ?? newId(),
        eventId: orNull(i.eventId),
        tokenUuid: orNull(i.tokenUuid),
        combatId: orNull(i.combatId),
        round: orNull(i.round),
        timestamp: i.timestamp ?? now,
        role: orNull(i.role),
        attackerUuid: orNull(i.attackerUuid),
        weaponName: orNull(i.weaponName),
        weaponGroup: orNull(i.weaponGroup),
        damageType: orNull(i.damageType),
        hitLocation: orNull(i.hitLocation),
        damageRaw: orNull(i.damageRaw),
        damageAfterReduction: orNull(i.damageAfterReduction),
        woundsBefore: orNull(i.woundsBefore),
        criticalDamageBefore: orNull(i.criticalDamageBefore),
        criticalDamageRaw: orNull(i.criticalDamageRaw),
        criticalDamageApplied: orNull(i.criticalDamageApplied),
        criticalDamageTotal: orNull(i.criticalDamageTotal),
        trueGritApplied: i.trueGritApplied === undefined ? null : !!i.trueGritApplied,
        deathTrigger: TRIGGERS.includes(i.deathTrigger) ? i.deathTrigger : 'unknown',
        lootCause: isCause(i.lootCause) ? i.lootCause : null,
        areaOfEffect: i.areaOfEffect === undefined ? null : !!i.areaOfEffect,
        resolution: orNull(i.resolution) ?? 'automatic',
        status: 'confirmed',
        lootProcessed: false,
        lootBoardId: null,
        lootDamageResults: {},
    };
}

/** The part that may sit on the token (readable by everybody) */
export function publicPart(record) {
    return Object.fromEntries(PUBLIC.map((k) => [k, record?.[k] ?? null]));
}

/** Is this stored record a valid, current record */
export const isLive = (rec) => !!rec && rec.version === DEATH_VERSION && rec.status === 'confirmed' && !!rec.deathId;

/**
 * Should a lethal hit create a record? Not when a confirmed record exists (the first lethal hit stays, later hits of a salvo never overwrite it,
 * a repeated message of the same damage event changes nothing). After a revoke or a revive a new death makes a NEW record with a new deathId.
 * @returns {{ create: boolean, reason?: 'exists'|'same-event' }}
 */
export function shouldRecord(existing, eventId = null) {
    if (!existing) return { create: true };
    if (eventId && existing.eventId === eventId && existing.status === 'confirmed') return { create: false, reason: 'same-event' };
    if (isLive(existing)) return { create: false, reason: 'exists' };
    if (eventId && existing.eventId === eventId) return { create: false, reason: 'same-event' }; // a revoked event cannot be replayed
    return { create: true };
}

/**
 * Taking back the lethal hit (Undo). The record becomes `revoked`. If its loot is already on a board the GM is told: nothing is rolled back silently.
 * @param ctx { boardOpen: boolean, delivered: boolean } what the loot board knows about this death
 * @returns {{ record, changed: boolean, conflict: null|'distributed'|'on-board' }}
 */
export function revokeByEvent(record, eventId, ctx = {}) {
    if (!isLive(record) || !eventId || record.eventId !== eventId) return { record, changed: false, conflict: null };
    const conflict = record.lootProcessed ? (ctx.delivered ? 'distributed' : 'on-board') : null;
    return { record: { ...record, status: 'revoked', revokedAt: Date.now() }, changed: true, conflict };
}

/** A real revival closes the record; the next death gets a new one */
export function reviveRecord(record) {
    return isLive(record) ? { ...record, status: 'revived', revivedAt: Date.now() } : record;
}

/** The GM corrects cause / zone / area on the record (loot rolls stay and are re-read on the new table) */
export function correctCause(record, { cause, hitLocation, areaOfEffect } = {}) {
    const next = { ...record };
    if (cause !== undefined) next.lootCause = isCause(cause) ? cause : null;
    if (hitLocation !== undefined) next.hitLocation = orNull(hitLocation);
    if (areaOfEffect !== undefined) next.areaOfEffect = !!areaOfEffect;
    next.resolution = 'manual';
    return next;
}

/**
 * Which hit of a salvo kills: hits are evaluated in order; the first lethal one is the death, the rest are recorded but change nothing.
 * @param steps [{ lethal: boolean, ... }] in rule order
 * @returns {number} index of the lethal hit, or -1
 */
export const firstLethal = (steps) => steps.findIndex((s) => !!s?.lethal);

/* ------------------------------ indirect causes ------------------------------ */

/** Delayed damage (bleeding after a chain weapon, burning, poison): a compact origin reference, only when it is unambiguous */
export function originOfEffect(effect = {}) {
    const kind = String(effect.kind ?? '').toLowerCase();
    const map = { bleeding: 'chain', blood: 'chain', burning: 'flame', fire: 'flame', poison: 'poison', toxin: 'poison' };
    const cause = map[kind] ?? null;
    return { cause, from: orNull(effect.sourceEventId), viaEffect: kind || null };
}

/** Psychic attacks: purely mental = mental, explosive power = explosion (area), everything else unknown (manual decision) */
export function causeOfPsychic(power = {}) {
    const type = String(power.attackType ?? '').toLowerCase();
    const mental = power.mental === true || String(power.damageType ?? '').toLowerCase() === 'mental';
    if (mental) return { cause: 'mental', area: false };
    if (type === 'psychic blast' || type === 'psychic-blast') return { cause: 'explosion', area: true };
    return { cause: null, area: false };
}
