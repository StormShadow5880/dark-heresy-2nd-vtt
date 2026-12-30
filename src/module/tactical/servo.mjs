/**
 * Servo-armour movement under Haywire: base movement −1 (minor), −3 (major), 1 m (dead zone), never below 1 (rules/tactical/haywire.mjs servoMovement).
 * Only the wearer of equipped Power armour is affected (structured: armour type "Power"); the Full, Charge and Run distances keep their multiples of the Half distance.
 */
import { movementOf } from '../rules/hud-actions.mjs';
import { servoMovement } from '../rules/tactical/haywire.mjs';
import { haywireLevelFor } from './haywire-lookup.mjs';

export const wearsServo = (actor) => (actor?.items ?? []).some((i) => i.type === 'armour' && i.system?.equipped && String(i.system?.type ?? '').toLowerCase() === 'power');

/** Pure: the distances after a Haywire level (null level / not a wearer: unchanged) */
export function servoDistances(m, level, wearer) {
    if (!m || !wearer || !level) return m;
    const half = servoMovement(m.half, level);
    if (half === m.half) return m;
    const f = m.half > 0 ? half / m.half : 1;
    return { half, full: Math.max(half, Math.round(m.full * f)), charge: Math.max(half, Math.round(m.charge * f)), run: Math.max(half, Math.round(m.run * f)) };
}

/** The distances of the actor right now (at the position of its token) */
export function effectiveMovement(actor) {
    const m = movementOf(actor?.system);
    if (!m || !wearsServo(actor)) return m;
    return servoDistances(m, haywireLevelFor(actor), true);
}
