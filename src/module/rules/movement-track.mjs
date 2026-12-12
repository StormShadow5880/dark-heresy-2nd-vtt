/**
 * Movement of a turn (pure). Rule as handed over by the project: a movement up to the half distance costs one Half Action; moving further
 * (up to the full distance) takes the second Half Action as well. Moving can be done before or after another action, but a movement is not
 * split: it stays "open" only until another action is taken. No distance is saved for later.
 */

/** The Half Actions that a total distance needs: 0 (none), 1 (up to half), 2 (up to full or beyond) */
export function moveCost(distance, { half, full }) {
    const d = Number(distance) || 0;
    if (d <= 0) return 0;
    return d <= half ? 1 : 2;
}

/**
 * How far a total distance is: 'half', 'full' or 'over'. `maxCost` is the number of Half Actions the movement may still use
 * (2 = both, 1 = only the first, 0 = none): a zone that the character could not pay for counts as 'over'.
 */
export function moveZone(distance, { half, full }, maxCost = 2) {
    const d = Number(distance) || 0;
    if (d <= half) return maxCost >= 1 ? 'half' : 'over';
    return d <= full && maxCost >= 2 ? 'full' : 'over';
}

/**
 * How many Half Actions a movement may use in total: those it has already used (an open movement) plus those left in the account,
 * at most 2. The rest of an already paid Half Action stays free: it is part of this number.
 */
export function allowedMoveCost({ track, open, remaining }) {
    const used = open && track ? track.cost : 0;
    return Math.max(0, Math.min(2, used + Math.max(0, Number(remaining) || 0)));
}

/** The furthest total distance of a movement that may use `maxCost` Half Actions */
export function maxMoveDistance(maxCost, { half, full }) {
    return maxCost >= 2 ? full : maxCost >= 1 ? half : 0;
}

/** Is this movement allowed? The total distance (already moved + new piece) must not be further than the actions allow. */
export function moveAllowed({ track, open, distance, remaining, limits }) {
    const total = (open && track ? track.distance : 0) + (Number(distance) || 0);
    const maxCost = allowedMoveCost({ track, open, remaining });
    return { allowed: total <= maxMoveDistance(maxCost, limits) + 1e-9, total, maxCost, max: maxMoveDistance(maxCost, limits) };
}

/**
 * One piece of movement.
 * @param track { distance, cost } of the movement that is still open, or null
 * @param open true while no other action was taken after that movement
 * @param distance the new piece of movement
 * @returns { track, charge, over } `charge` = Half Actions to take from the account now
 */
export function planMove({ track, open, distance, limits }) {
    const base = open && track ? track : { distance: 0, cost: 0 };
    const total = base.distance + (Number(distance) || 0);
    const cost = moveCost(total, limits);
    return { track: { distance: total, cost: Math.max(cost, base.cost) }, charge: Math.max(0, cost - base.cost), over: moveZone(total, limits) === 'over' };
}

export const ZONE_COLORS = { half: '#2fa8e8', full: '#e1c27e', over: '#c0392b' };

/**
 * The open movement after one of its Half Actions was given back: no cost left = no movement (null); otherwise the way is cut to what
 * the remaining cost covers (1 = the half distance), so that a new piece does not count the way that was given back.
 */
export function trimTrack(track, refundedCost, limits) {
    if (!track) return null;
    const cost = (Number(track.cost) || 0) - (Number(refundedCost) || 0);
    if (cost <= 0) return null;
    return { cost, distance: Math.min(Number(track.distance) || 0, maxMoveDistance(cost, limits)) };
}
