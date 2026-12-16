/**
 * Manufactorum: the market profiles (pure, no Foundry). The six profiles are fixed data; a GM override is stored separately and never changes this table.
 * The chances per availability stage are the binding matrix of Dark Maledictum (stages.mjs).
 */
import { PROFILE_ORDER, STAGES, STAGE_MATRIX, chanceOfStage, moveStage, normalizeStage } from './stages.mjs';


/** The eleven availability stages, from easy to hard (see stages.mjs). Keys are language independent. */
export const TIERS = STAGES;

/** Rule origin of a datum: RAW (core book), HOUSE_RULE (ours), CUSTOM (GM), DISABLED (no trade) */
export const ORIGIN = { RAW: 'RAW', HOUSE_RULE: 'HOUSE_RULE', CUSTOM: 'CUSTOM', DISABLED: 'DISABLED' };

/** Chance in percent per stage, per profile; built from the one central matrix (stages.mjs). Unique is always 0 (needs a GM release). */
export const MARKET_PROFILES = Object.freeze(
    Object.fromEntries(PROFILE_ORDER.map((profile, col) => [profile, Object.freeze(Object.fromEntries(STAGES.map((stage) => [stage, STAGE_MATRIX[stage][col]])))])),
);

/** "No trade" is a profile key too, but it has no chances */
export const NO_TRADE = 'none';
export const PROFILE_KEYS = [...Object.keys(MARKET_PROFILES), NO_TRADE];

export const isProfile = (key) => PROFILE_KEYS.includes(key);

/** The chance (0..100) of a stage in a profile; null when the profile has no trade or does not exist, or the stage is unknown */
export function chanceFor(profileKey, tier) {
    return chanceOfStage(profileKey, tier);
}

/** Moves a stage by whole stages. steps < 0 = easier, steps > 0 = harder; the result is kept between ubiquitous and unique. */
export function shiftTier(tier, steps) {
    return moveStage(tier, steps);
}

export { normalizeStage };
