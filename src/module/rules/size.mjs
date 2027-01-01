/**
 * Size (Table 4-6, v3 matrix; pure). Size 4 is average. Per step: attacks against the creature +10 / −10 to hit, its Stealth tests −10 / +10, the base movement +1 / −1
 * (movement is already derived from the size in documents/base-actor.mjs). Never below size 1 or above 10.
 */
const clamp = (n) => Math.min(10, Math.max(1, Math.round(Number(n)) || 4));
export const hitModifierAgainst = (size) => (clamp(size) - 4) * 10;
export const stealthModifier = (size) => -(clamp(size) - 4) * 10;

/** The base half-move: Agility Bonus plus the Size adjustment (applied FIRST), never below 1 (Size trait, Core p. 138) */
export const baseHalfMove = (agilityBonus, size) => Math.max(1, (Number(agilityBonus) || 0) + clamp(size) - 4);

/** Crawler: the base movement is halved (rounded up); returns the distances and the note for the tooltip */
export function crawlerMovement(m, hasCrawler) {
    if (!m || !hasCrawler) return { movement: m, note: '' };
    const half = Math.ceil(m.half / 2);
    return { movement: { half, full: half * 2, charge: half * 3, run: half * 6 }, note: `Crawler: base movement ${m.half} halved (rounded up) to ${half}.` };
}

/**
 * Quadruped (Core p. 137): the normal movement (Agility Bonus with the Size adjustment, minimum 1) is doubled, then 2 metres are added for every COMPLETE pair of legs
 * beyond four (four legs at Agility Bonus 4: 8, six legs: 10, eight legs: 12). The number of legs is the level of the trait: Quadruped (6) is six legs;
 * level 0 to 4 means four legs. Full, Charge and Run keep their multiples.
 */
export function quadrupedMovement({ agilityBonus = 0, size = 4, level = 0, hasQuadruped = false } = {}) {
    if (!hasQuadruped) return null;
    const legs = Math.max(4, Math.floor(Number(level) || 0));
    const pairs = Math.floor((legs - 4) / 2);
    // the Size adjustment comes first, then the movement is doubled, then 2 m for every COMPLETE pair of legs beyond four
    const half = baseHalfMove(agilityBonus, size) * 2 + pairs * 2;
    return { movement: { half, full: half * 2, charge: half * 3, run: half * 6 }, note: `Quadruped: ${legs} legs, half-move = 2 × (Agility Bonus + Size adjustment)${pairs ? ` + ${pairs * 2} (${pairs} pair${pairs > 1 ? 's' : ''} of legs beyond four)` : ''} = ${half} m.` };
}
