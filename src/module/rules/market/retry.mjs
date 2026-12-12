/**
 * Manufactorum: when a failed availability roll may be repeated, and what counts as a new visit (pure).
 * Core book p. 119: a new attempt is allowed when the group arrives on a new planet, or when a week has passed and the world has open trade routes.
 * Only the in-game time counts (world time in seconds, the same base as the clock), never the real clock.
 */
import { DAY } from '../world-clock.mjs';

export const WEEK = 7 * DAY;

/**
 * @param attempt { attemptedAt, visitId }  the stored failed attempt
 * @param now world time now (s)
 * @param visitId id of the current market visit
 * @param routesOpen are the trade routes open
 * @returns {{ allowed: boolean, reason: 'new-visit'|'week'|'routes-closed'|'wait', remaining: number }} remaining = seconds until the week is over (0 when over)
 */
export function canRetry({ attempt, now, visitId, routesOpen, weekSeconds = WEEK }) {
    if (!attempt) return { allowed: true, reason: 'new-visit', remaining: 0 };
    if (attempt.visitId !== visitId) return { allowed: true, reason: 'new-visit', remaining: 0 };
    const retryAt = Number(attempt.attemptedAt) + weekSeconds;
    // a clock that was set back is not a second chance: the same retryAt counts, the waiting time just gets longer
    const remaining = Math.max(0, retryAt - Number(now));
    if (remaining > 0) return { allowed: false, reason: 'wait', remaining };
    if (!routesOpen) return { allowed: false, reason: 'routes-closed', remaining: 0 };
    return { allowed: true, reason: 'week', remaining: 0 };
}

/** { days, hours, minutes } of a number of seconds, rounded up to whole minutes */
export function remainingParts(seconds) {
    const total = Math.max(0, Math.ceil(Number(seconds) / 60));
    return { days: Math.floor(total / 1440), hours: Math.floor((total % 1440) / 60), minutes: total % 60 };
}

/**
 * Is a change of location a new market visit? Only a real change to ANOTHER world counts (or an explicit trip of the GM). Going to "-none-" and back,
 * another city of the same planet, a rename or an edit of the configuration is no new visit.
 * @returns {{ visitId, worldId, isNew }}  `worldId` is the last world that was visited (the none-state is skipped)
 */
export function resolveVisit({ lastWorldId = null, lastVisitId = null, nextWorldId = null, explicitTravel = false, newId }) {
    if (!nextWorldId) return { visitId: lastVisitId, worldId: lastWorldId, isNew: false };
    if (explicitTravel || nextWorldId !== lastWorldId || !lastVisitId) return { visitId: newId, worldId: nextWorldId, isNew: true };
    return { visitId: lastVisitId, worldId: lastWorldId, isNew: false };
}
