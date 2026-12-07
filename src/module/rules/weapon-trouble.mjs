/**
 * Jams and overheating of ranged weapons (pure). Thresholds and procedure as given by the project (DH2 core rulebook p. 148-150, 224):
 *  - jam on an UNMODIFIED attack roll of 96-100; semi-auto / full-auto / suppressing fire 94-100; Reliable only 100; Unreliable 91-100
 *  - Reliable / Unreliable together is a data conflict: no automatic jam is decided, the card says so
 *  - Spray has no attack roll: a natural 9 on a damage die jams the weapon (Reliable + Spray never)
 *  - Overheats: from an attack roll of 91 the weapon overheats; any other jam trigger of that weapon becomes an overheat. Never both from one event.
 *  - Overheat in round n: the weapon is locked in round n+1 and fires again from round n+2 (own state, not cleared by "clear a jam")
 *  - clearing a jam: Ballistic Skill test as a full action; success clears the jam and the contained ammunition is lost (reload separately),
 *    failure keeps the jam, a new try is possible in the next round
 */

import { tr } from '../i18n.mjs';

export const AUTO_FIRE_ACTIONS = ['Semi-Auto Burst', 'Full Auto Burst', 'Suppressing Fire - Semi', 'Suppressing Fire - Full'];
export const OVERHEAT_FROM = 91;

const has = (names, n) => (names ?? []).some((x) => String(x?.name ?? x).toLowerCase() === n);

export function specialFlags(names) {
    return { reliable: has(names, 'reliable'), unreliable: has(names, 'unreliable'), spray: has(names, 'spray'), overheats: has(names, 'overheats') };
}

/** The lowest unmodified roll that jams, or null when the data does not allow a decision (Reliable and Unreliable together) */
export function jamThreshold({ action, specials }) {
    const f = specialFlags(specials);
    if (f.reliable && f.unreliable) return null;
    if (f.reliable) return 100;
    if (f.unreliable) return 91;
    return AUTO_FIRE_ACTIONS.includes(action) ? 94 : 96;
}

/**
 * What an attack roll causes: { kind: null | 'jam' | 'overheat', conflict, threshold }.
 * @param roll the unmodified d100
 * @param hasAttackRoll false for attacks without an attack roll (Spray): nothing is decided here
 */
export function attackTrigger({ roll, action, specials, hasAttackRoll = true }) {
    const f = specialFlags(specials);
    const conflict = f.reliable && f.unreliable;
    const threshold = jamThreshold({ action, specials });
    if (!hasAttackRoll || f.spray) return { kind: null, conflict, threshold };
    const r = Number(roll);
    const overheat = f.overheats && r >= OVERHEAT_FROM;
    const jam = threshold !== null && r >= threshold;
    // one event never causes both: on an Overheats weapon a jam becomes an overheat
    const kind = overheat || (jam && f.overheats) ? 'overheat' : jam ? 'jam' : null;
    return { kind, conflict, threshold };
}

/**
 * The natural damage dice of the hits of an attack (before any modifier). INTERPRETATION: "any damage dice" is read as every die that was
 * actually rolled, so dice that a Tearing weapon discards count too; this is not a confirmed special rule.
 */
export const sprayDice = (hits) => (hits ?? []).flatMap((hit) => (hit?.damageRoll?.terms ?? []).flatMap((term) => (term?.results ?? []).map((r) => Number(r.result))));

/** Spray: a natural 9 on a damage die (before modifiers) jams the weapon, never with Reliable; on an Overheats weapon it overheats */
export function sprayTrigger({ dice, specials }) {
    const f = specialFlags(specials);
    if (!f.spray) return { kind: null, conflict: false };
    const conflict = f.reliable && f.unreliable;
    if (f.reliable) return { kind: null, conflict };
    if (!(dice ?? []).some((d) => Number(d) === 9)) return { kind: null, conflict };
    return { kind: f.overheats ? 'overheat' : 'jam', conflict };
}

/**
 * A jam or overheat happens (pure): the state to store, and whether it was set. A weapon that is already jammed or overheated by ANOTHER
 * event keeps that state; an overheat that is over by itself does not count. The same event may set its state again (a re-roll).
 */
export function markState(current, kind, { round = null, combatId = null, source = null } = {}) {
    if (!['jam', 'overheat'].includes(kind)) return { state: current ?? null, set: false };
    const held = current?.kind && !overheatEnded(current, { round, combatId }) && current.source !== source;
    if (held) return { state: current, set: false };
    return { state: newState(kind, { round, combatId, source }), set: true };
}

/** A re-roll or refund takes back only the state that this very event set; any later state stays untouched */
export function releaseState(current, source) {
    if (current && source && current.source === source) return { state: null, released: true };
    return { state: current ?? null, released: false };
}

/** The state stored at the weapon: { kind, round, combatId, source, attempt: { round, combatId } } */
export function newState(kind, { round = null, combatId = null, source = null } = {}) {
    return { kind, round, combatId, source, attempt: null };
}

/** The first round in which an overheated weapon fires again (round n+2), or null when it was not in a combat */
export const coolsInRound = (state) => (state?.kind === 'overheat' && state.round !== null && state.combatId ? state.round + 2 : null);

/**
 * Why the weapon cannot fire now, or null. An overheat from a combat ends by itself in round n+2 of the same combat; one without a
 * combat (or from another combat) stays until it is cooled by hand.
 */
export function fireBlock(state, now = {}) {
    if (!state?.kind) return null;
    if (state.kind === 'jam') return tr('DH2.WeaponTrouble.Block.Jam');
    const free = coolsInRound(state);
    if (free !== null && now.combatId === state.combatId && now.round >= free) return null;
    return free !== null && now.combatId === state.combatId
        ? tr('DH2.WeaponTrouble.Block.Cooling', { round: free })
        : tr('DH2.WeaponTrouble.Block.Overheated');
}

/** Is an overheat over by itself (the state can be removed) */
export const overheatEnded = (state, now = {}) => state?.kind === 'overheat' && fireBlock(state, now) === null;

/** A new try to clear a jam: only for a jam, and not twice in the same round of the same combat */
export function canAttemptClear(state, now = {}) {
    if (state?.kind !== 'jam') return { ok: false, reason: tr('DH2.WeaponTrouble.Clear.NotJammed') };
    const a = state.attempt;
    if (a && now.combatId && a.combatId === now.combatId && a.round === now.round) return { ok: false, reason: tr('DH2.WeaponTrouble.Clear.TriedThisRound') };
    return { ok: true, reason: '' };
}

/** The state after a clearing attempt: success removes it, failure remembers the round of the try */
export function afterAttempt(state, { success, round = null, combatId = null }) {
    // a failed try is a later change of the weapon: a refund of the attack that jammed it no longer takes the jam away
    return success ? null : { ...state, source: null, attempt: { round, combatId } };
}

/** The full text of an overheat for the chat card (the damage stays manual) */
export function overheatText({ damage, twoHanded }) {
    const arm = tr(twoHanded ? 'DH2.WeaponTrouble.Overheat.ArmRandom' : 'DH2.WeaponTrouble.Overheat.ArmWeapon');
    return tr('DH2.WeaponTrouble.Overheat.Text', { damage: damage || tr('DH2.WeaponTrouble.Overheat.DamageUnknown'), arm });
}
