/**
 * Manufactorum: availability tiers and the market profiles (pure, no Foundry).
 * Source of the matrix: Imperium Maledictum, German core book p. 119 (as handed over in the order; the book itself was not available to
 * the author of this file). The six official profiles are fixed data; a GM override is stored separately and never changes this table.
 */

/** The four tiers, from easy to hard. Keys are language independent. */
export const TIERS = ['widespread', 'scarce', 'rare', 'exotic'];

/** Rule origin of a datum: RAW (core book), HOUSE_RULE (ours), CUSTOM (GM), DISABLED (no trade) */
export const ORIGIN = { RAW: 'RAW', HOUSE_RULE: 'HOUSE_RULE', CUSTOM: 'CUSTOM', DISABLED: 'DISABLED' };

/** Chance in percent per tier. widespread is always 100, exotic always 0 (exotic needs a GM release). */
export const MARKET_PROFILES = Object.freeze({
    primitive: { widespread: 100, scarce: 15, rare: 0, exotic: 0 }, // Urzeitwelt
    feudal: { widespread: 100, scarce: 30, rare: 5, exotic: 0 }, // Feudalwelt
    agrarian: { widespread: 100, scarce: 45, rare: 15, exotic: 0 }, // Agrarwelt
    shrine: { widespread: 100, scarce: 60, rare: 25, exotic: 0 }, // Schreinwelt
    hive: { widespread: 100, scarce: 75, rare: 35, exotic: 0 }, // Makropolwelt
    forge: { widespread: 100, scarce: 90, rare: 45, exotic: 0 }, // Fabrikwelt
});

/** "No trade" is a profile key too, but it has no chances */
export const NO_TRADE = 'none';
export const PROFILE_KEYS = [...Object.keys(MARKET_PROFILES), NO_TRADE];

export const isProfile = (key) => PROFILE_KEYS.includes(key);

/** The chance (0..100) of a tier in a profile; null when the profile has no trade or does not exist */
export function chanceFor(profileKey, tier) {
    const row = MARKET_PROFILES[profileKey];
    if (!row || !TIERS.includes(tier)) return null;
    return row[tier];
}

/**
 * Moves a tier. steps < 0 = easier, steps > 0 = harder. Exotic never changes under ordinary modifiers (p. 119 table: exotic stays exotic).
 * An ordinary tier can become exotic by a harder step (rare, one step harder = exotic).
 */
export function shiftTier(tier, steps) {
    if (!TIERS.includes(tier)) return null;
    if (tier === 'exotic') return 'exotic';
    const n = Math.trunc(Number(steps) || 0);
    const index = Math.min(TIERS.length - 1, Math.max(0, TIERS.indexOf(tier) + n));
    return TIERS[index];
}
