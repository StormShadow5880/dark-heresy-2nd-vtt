/**
 * Manufactorum: what a location allows (pure). A location never gets a default market: without a location, a valid profile or an enabled
 * trade there is no buying, selling or availability roll. Browsing stays possible.
 */
import { MARKET_PROFILES, NO_TRADE, isProfile } from './profiles.mjs';
import { locationKind, worldType } from './worlds.mjs';

export const NO_LOCATION = null; // displayed as "-none-"

/**
 * The market profile of a location: { profile, reason }. `profile` is a key of MARKET_PROFILES, or null when trade is closed.
 * reason: null | 'no-trade' | 'no-world-type' | 'custom-without-profile' | 'no-reference' | 'invalid-reference' | 'invalid-profile'
 * `byId` finds the reference world (a location) by id.
 */
export function resolveProfile(location, byId = () => null, depth = 0) {
    if (!location) return { profile: null, reason: 'no-location' };
    const kind = locationKind(location.kind ?? 'planet');
    const manual = location.marketProfile;
    if (manual !== undefined && manual !== null && manual !== '') {
        if (manual === NO_TRADE) return { profile: null, reason: 'no-trade' };
        return isProfile(manual) ? { profile: manual, reason: null } : { profile: null, reason: 'invalid-profile' };
    }
    if (kind?.profile === NO_TRADE) return { profile: null, reason: 'no-trade' };
    if (kind?.profile === 'manual') return { profile: null, reason: 'custom-without-profile' };
    if (kind?.profile === 'reference') {
        if (!location.referenceId) return { profile: null, reason: 'no-reference' };
        const ref = depth < 3 ? byId(location.referenceId) : null;
        if (!ref) return { profile: null, reason: 'invalid-reference' };
        return resolveProfile(ref, byId, depth + 1);
    }
    if (kind && kind.profile !== 'world') return MARKET_PROFILES[kind.profile] ? { profile: kind.profile, reason: null } : { profile: null, reason: 'invalid-profile' };
    // a planet: the world type decides
    const type = worldType(location.worldType);
    if (!type) return { profile: null, reason: 'no-world-type' };
    if (type.profile === null) return { profile: null, reason: 'custom-without-profile' };
    if (type.profile === NO_TRADE) return { profile: null, reason: 'no-trade' };
    return { profile: type.profile, reason: null };
}

/**
 * May this location trade, and what? { ok, reason, profile }
 * reasons: no-location | trade-disabled | the reasons of resolveProfile
 */
export function tradeStatus(location, byId = () => null) {
    if (!location) return { ok: false, reason: 'no-location', profile: null, buy: false, sell: false };
    const { profile, reason } = resolveProfile(location, byId);
    if (!profile) return { ok: false, reason, profile: null, buy: false, sell: false };
    if (!location.tradeEnabled) return { ok: false, reason: 'trade-disabled', profile, buy: false, sell: false };
    return { ok: true, reason: null, profile, buy: location.buyEnabled !== false, sell: location.sellEnabled !== false };
}

/** The market area id: the world id unless the GM set one (a city and its port share the market of the world) */
export const marketAreaOf = (location) => location?.marketAreaId || location?.worldId || null;
