/**
 * Spray (pure): the weapon sweeps a cone from the attacker towards the target; every target in it avoids the hit with a free Agility test (+/-0,
 * no Reaction), with Leaping Dodge with the Dodge skill instead. A failed test leaves the usual Dodge (a Reaction) open.
 * Geometry: points in pixels, the range already in pixels. The angle of the cone is a constant (SPRAY_ANGLE) and has to be confirmed against the rulebook.
 */
import { hasTalent } from './talent-query.mjs';

export const SPRAY_ANGLE = 30;

/** Is the point inside the cone (origin, aim point, length, full angle in degrees)? The origin itself counts. */
export function inCone({ origin, aim, point, length, angle = SPRAY_ANGLE } = {}) {
    const dx = point.x - origin.x;
    const dy = point.y - origin.y;
    const dist = Math.hypot(dx, dy);
    if (dist === 0) return true;
    if (dist > length) return false;
    const a = Math.atan2(aim.y - origin.y, aim.x - origin.x);
    let diff = Math.abs(Math.atan2(dy, dx) - a);
    if (diff > Math.PI) diff = 2 * Math.PI - diff;
    return diff <= ((angle / 2) * Math.PI) / 180 + 1e-9;
}

/** The direction of the cone in degrees as Foundry wants it (0 = east, clockwise on the canvas) */
export const coneDirection = (origin, aim) => (Math.atan2(aim.y - origin.y, aim.x - origin.x) * 180) / Math.PI;

/**
 * The free test against a Spray: Agility; with Leaping Dodge the Dodge skill (the better of the two, the player may choose it by taking the talent)
 * @returns {{ skill: 'agility'|'dodge', target: number, label: string }|null}
 */
export function sprayAvoid({ talents = [], agility = 0, dodge = 0 } = {}) {
    const ag = Number(agility) || 0;
    const dg = Number(dodge) || 0;
    const leaping = hasTalent(talents, 'Leaping Dodge');
    if (leaping && dg > ag) return { skill: 'dodge', target: dg, label: 'Avoid Spray (Dodge, Leaping Dodge)' };
    return ag > 0 ? { skill: 'agility', target: ag, label: 'Avoid Spray (Ag)' } : null;
}

/** The outcome of the free test for the row: success = every hit is avoided */
export const sprayAvoidOutcome = (hitCount) => ({ prevented: hitCount, remaining: [], missed: true });
