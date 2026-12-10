/**
 * Where the clock window sits and how big it is (pure). The clock is a small floating window that the player drags wherever it does
 * not cover anything; it can be reduced to a pill (date and time only) and switched off. This file only holds the arithmetic.
 */
export const DOCK_MARGIN = 6;

/** Default place (px) of a window that was never moved: centred, below the top row of the Foundry interface */
export const DEFAULT_TOP = 64;

const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);

/**
 * Keeps the window inside the visible screen (a saved place from a bigger monitor, a resized browser window).
 * @param place { x, y } the left and top edge in px
 * @param size { width, height } of the window
 * @param screen { vw, vh } of the browser window
 */
export function clampPlace(place, size, screen) {
    const width = Math.max(0, num(size.width));
    const height = Math.max(0, num(size.height));
    const maxX = Math.max(DOCK_MARGIN, num(screen.vw) - width - DOCK_MARGIN);
    const maxY = Math.max(DOCK_MARGIN, num(screen.vh) - height - DOCK_MARGIN);
    return { x: Math.round(Math.min(maxX, Math.max(DOCK_MARGIN, num(place.x)))), y: Math.round(Math.min(maxY, Math.max(DOCK_MARGIN, num(place.y)))) };
}

/** Is a stored place usable? (two finite numbers; anything else = never moved) */
export const hasPlace = (place) => !!place && Number.isFinite(Number(place.x)) && Number.isFinite(Number(place.y)) && place.x !== null && place.y !== null;

/** The place of a window that was never moved */
export const defaultPlace = (size, screen) => ({ x: Math.round((num(screen.vw) - num(size.width)) / 2), y: DEFAULT_TOP });

/** A GM decision is due (encounter, interrupted rest, check): the pill opens by itself so that it is not overlooked */
export function needsAttention(rest, isGM) {
    return !!isGM && !!rest && ['encounter', 'interrupted', 'recovery'].includes(rest.status);
}

/** Is the window shown as a pill? The setting says so, unless something needs the GM */
export const showsPill = ({ compact, attention }) => !!compact && !attention;
