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

/**
 * Quadruped: the half-move uses TWICE the Agility Bonus instead of once (size modifier as before); a creature with MORE than four legs adds a flat 2 metres
 * (the test case of the list: four legs 8, six legs 10 at Agility Bonus 4). The number of legs is the level of the trait: Quadruped (6) is six legs;
 * level 0 to 4 means four legs. Full, Charge and Run keep their multiples.
 */
export function quadrupedMovement({ agilityBonus = 0, size = 4, level = 0, hasQuadruped = false } = {}) {
    if (!hasQuadruped) return null;
    const legs = Math.max(4, Math.floor(Number(level) || 0));
    const half = Math.max(0, (Number(agilityBonus) || 0) * 2 + (Number(size) || 4) - 4 + (legs > 4 ? 2 : 0));
    return { movement: { half, full: half * 2, charge: half * 3, run: half * 6 }, note: `Quadruped: ${legs} legs, half-move = 2 × Agility Bonus${legs > 4 ? ' + 2 (more than four legs)' : ''} = ${half} m.` };
}
