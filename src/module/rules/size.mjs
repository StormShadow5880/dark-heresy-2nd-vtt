/**
 * Size (Table 4-6, v3 matrix; pure). Size 4 is average. Per step: attacks against the creature +10 / −10 to hit, its Stealth tests −10 / +10, the base movement +1 / −1
 * (movement is already derived from the size in documents/base-actor.mjs). Never below size 1 or above 10.
 */
const clamp = (n) => Math.min(10, Math.max(1, Math.round(Number(n)) || 4));
export const hitModifierAgainst = (size) => (clamp(size) - 4) * 10;
export const stealthModifier = (size) => -(clamp(size) - 4) * 10;

/** Crawler: the base movement is halved (rounded up); returns the distances and the note for the tooltip */
export function crawlerMovement(m, hasCrawler) {
    if (!m || !hasCrawler) return { movement: m, note: '' };
    const half = Math.ceil(m.half / 2);
    return { movement: { half, full: half * 2, charge: half * 3, run: half * 6 }, note: `Crawler: base movement ${m.half} halved (rounded up) to ${half}.` };
}
