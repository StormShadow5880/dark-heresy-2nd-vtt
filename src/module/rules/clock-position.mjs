/**
 * Where the clock bar sits (pure). By default at the top edge; a module that also lives at the top centre (Carousel Combat Tracker)
 * would be covered by it, so the bar moves below that element. A fixed extra offset covers any other module.
 */
export const BASE_TOP = 2;
export const GAP = 4;

/** Selectors of the elements at the top of the screen that the bar must not cover */
export const AVOID_SELECTORS = ['#combat-carousel', '.combat-carousel', '#carousel-combat-tracker', '.carousel-combat-tracker'];

/**
 * @param mode 'auto' | 'top'
 * @param manualOffset extra pixels (>= 0)
 * @param rects bounding boxes of the elements found by AVOID_SELECTORS ({ top, bottom, height, width })
 * @returns the `top` of the bar in px
 */
export function clockTop({ mode = 'auto', manualOffset = 0, rects = [] } = {}) {
    const manual = Math.max(0, Number(manualOffset) || 0);
    let top = BASE_TOP;
    if (mode === 'auto') {
        // only elements that are really visible at the top edge (a hidden or bottom-docked tracker does not push the bar)
        const near = rects.filter((r) => r && r.height > 0 && r.width > 0 && r.top < 160);
        if (near.length) top = Math.max(top, ...near.map((r) => Math.ceil(r.bottom) + GAP));
    }
    return top + manual;
}
