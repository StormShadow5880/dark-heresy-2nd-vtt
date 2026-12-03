/**
 * A target that dodges a Blast leaves the area: its token is moved to just outside the edge of the circle.
 * Any direction is fine (house decision); this one runs away from the centre, east if the token sits on the centre.
 * Pure geometry in pixels; the scene decides the pixel size of a metre.
 */

/**
 * @param {object} i
 * @param {{x:number,y:number}} i.centre centre of the circle (px)
 * @param {{x:number,y:number,width:number,height:number}} i.token token top-left and size (px)
 * @param {number} i.radiusPx radius of the circle (px)
 * @param {number} [i.gridPx] square grid size; with it the result snaps to the grid (just outside, never back inside)
 * @returns {{x:number,y:number}|null} new top-left of the token, null if nothing sensible can be computed
 */
export function dodgeDestination({ centre, token, radiusPx, gridPx = 0 } = {}) {
    const r = Number(radiusPx);
    if (!centre || !token || !(r > 0) || !(token.width > 0) || !(token.height > 0)) return null;
    const cx = token.x + token.width / 2;
    const cy = token.y + token.height / 2;
    let dx = cx - centre.x;
    let dy = cy - centre.y;
    const len = Math.hypot(dx, dy);
    if (len === 0) {
        dx = 1;
        dy = 0;
    } else {
        dx /= len;
        dy /= len;
    }
    // the token's centre lies this far from the circle's centre: the edge plus the token's own reach in that direction
    const reach = Math.abs(dx) * (token.width / 2) + Math.abs(dy) * (token.height / 2);
    const distance = r + reach + 1;
    let x = centre.x + dx * distance - token.width / 2;
    let y = centre.y + dy * distance - token.height / 2;
    if (gridPx > 0) {
        // round away from the centre so that the snap never pulls the token back into the area
        const snap = (value, direction) => (direction >= 0 ? Math.ceil(value / gridPx) : Math.floor(value / gridPx)) * gridPx;
        x = snap(x, dx);
        y = snap(y, dy);
    }
    return { x: Math.round(x), y: Math.round(y) };
}

/** True if the token (by its centre) stands outside the circle */
export function outsideCircle({ centre, token, radiusPx }) {
    return Math.hypot(token.x + token.width / 2 - centre.x, token.y + token.height / 2 - centre.y) > radiusPx;
}
