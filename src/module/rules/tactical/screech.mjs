/**
 * Binaric Screech (Core Rulebook p. 396; the purchase, the cooldown and the geometry are house rules), pure.
 * Range 30 m inclusive from the acting token to a visible point; the radius is the Intelligence bonus in metres (the effective one).
 * Cooldown 1d5 rounds, drawn once at the attempt: result N means "ready from the own turn in round R+N". It is stored for the combat, a repeat roll
 * makes no second cooldown. NPC ability and PC talent make ONE button and one cooldown.
 */
export const RANGE_M = 30;
export const COOLDOWN_DIE = 5;

export const radiusOf = (intelligenceBonus) => Math.max(0, Math.floor(Number(intelligenceBonus) || 0));

/** Distance in metres from scene units; null when the scene unit is not a known length (the GM must clarify, never pixels = metres) */
export function metres(distanceInUnits, unit) {
    const u = String(unit ?? '').trim().toLowerCase();
    const factor = { m: 1, meter: 1, metre: 1, meters: 1, metres: 1, km: 1000, ft: 0.3048, feet: 0.3048, foot: 0.3048, yd: 0.9144, yard: 0.9144, yards: 0.9144 }[u];
    return factor === undefined ? null : Number(distanceInUnits) * factor;
}

/** Is the point in range and visible? Returns { ok, reason } with the reason code ('unit' = the GM must clarify the scale) */
export function pointCheck({ distanceM, visible }) {
    if (distanceM === null || distanceM === undefined || !Number.isFinite(distanceM)) return { ok: false, reason: 'unit' };
    if (distanceM > RANGE_M + 1e-9) return { ok: false, reason: 'range' };
    if (!visible) return { ok: false, reason: 'sight' };
    return { ok: true, reason: null };
}

/** The cooldown: once per combat and user. `existing` is the stored { round, roll, readyRound } or null */
export function startCooldown(existing, { round, roll }) {
    if (existing && existing.round === round) return existing;
    return { round, roll, readyRound: round + roll };
}
export const readyIn = (cooldown, round) => (!cooldown ? 0 : Math.max(0, cooldown.readyRound - round));
export const cooldownText = (cooldown) => (cooldown ? `Ready from round ${cooldown.readyRound}` : 'Ready');

/** Does the circle touch the token's occupied rectangle (borders included)? All numbers in the same unit, token rectangle { x, y, w, h } */
export function circleTouchesRect(center, radius, rect) {
    const cx = Math.min(Math.max(center.x, rect.x), rect.x + rect.w);
    const cy = Math.min(Math.max(center.y, rect.y), rect.y + rect.h);
    return Math.hypot(center.x - cx, center.y - cy) <= radius + 1e-9;
}
