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

/** How far a total distance is: 'half', 'full' or 'over' (further than a full movement) */
export function moveZone(distance, { half, full }) {
    const d = Number(distance) || 0;
    if (d <= half) return 'half';
    return d <= full ? 'full' : 'over';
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
