/**
 * Manufactorum: the location data model and the state around it (pure, no Foundry).
 * One state object: { version, locations: { id: location }, activeId, visit: { worldId, visitId } }.
 * A location is split in a PUBLIC part (what players may see) and a PRIVATE part (GM only: notes, modifiers, locks, releases, authorisations).
 * The store keeps the private part where players cannot read it (see market/location-store.mjs); the reducers below work on whole locations.
 * All reducers return a new state and never touch the one they get. They do not check permissions: the store lets only a GM write.
 */
import { MARKET_PROFILES, NO_TRADE, isProfile } from './profiles.mjs';
import { LOCATION_KINDS, SPECIALISATIONS, locationKind, worldType } from './worlds.mjs';
import { resolveProfile, tradeStatus } from './location.mjs';
import { resolveVisit } from './retry.mjs';
import { MODES, specialisationModifiers } from './modifiers.mjs';
import { validFactor } from './pricing.mjs';
import { afterMarketChange, emptyTrade } from './trade-mode.mjs';

/** The trade mode belongs to the active market: whenever the place or the visit changes it is closed again and every exception is gone */
const withTrade = (before, after) => { const reset = afterMarketChange(before, after); return reset ? { ...after, trade: reset } : after; };

/** 2 = the eleven-stage scale (modifiers in single stages, see migration.mjs); a state of version 1 is read correctly and rewritten by the explicit migration */
export const STATE_VERSION = 2;

/** Fields that only a GM may read */
export const PRIVATE_FIELDS = Object.freeze(['gmNotes', 'modifiers', 'blockedCategories', 'blockedItems', 'releasedItems', 'authorizations']);

export const emptyState = () => ({ version: STATE_VERSION, locations: {}, activeId: null, visit: { worldId: null, visitId: null }, trade: emptyTrade() });

/** A new location with the defaults of the order; trade stays off until the configuration is complete */
export function newLocation(id, data = {}) {
    return {
        id,
        worldId: data.worldId ?? id,
        worldName: '',
        name: '',
        kind: 'planet',
        worldType: null,
        marketProfile: null, // a GM override; null = taken from the world type / the reference world
        referenceId: null,
        marketAreaId: null,
        tradeEnabled: false,
        buyEnabled: true,
        sellEnabled: true,
        routesOpen: true,
        buyFactor: 100,
        sellFactor: 100,
        stockBase: null, // base quantity of the stock for the profiles that the GM sets (hive, forge); null = not set
        publicText: '',
        origin: 'auto',
        // private
        gmNotes: '',
        modifiers: [],
        blockedCategories: [],
        blockedItems: [],
        releasedItems: [],
        authorizations: [],
        ...data,
    };
}

/** The two halves of a location */
export function splitLocation(location) {
    const pub = {};
    const priv = {};
    for (const [key, value] of Object.entries(location ?? {})) (PRIVATE_FIELDS.includes(key) ? priv : pub)[key] = value;
    return { public: pub, private: priv };
}
export const mergeLocation = (pub, priv) => ({ ...newLocation(pub?.id), ...(pub ?? {}), ...(priv ?? {}) });

/** What a player may see about a location (the tooltip of the clock) */
export function publicView(location, byId = () => null) {
    if (!location) return null;
    const { profile, reason } = resolveProfile(location, byId);
    const status = tradeStatus(location, byId);
    return {
        id: location.id,
        worldName: location.worldName,
        name: location.name,
        kind: location.kind,
        worldType: location.worldType,
        profile,
        profileReason: reason,
        tradeOk: status.ok,
        tradeReason: status.reason,
        routesOpen: location.routesOpen !== false,
        text: location.publicText,
    };
}

/** The one line of the clock: world and place; the UI adds the translated world type. null = "-none-" */
export function clockLine(location) {
    if (!location) return null;
    const first = location.worldName || location.name || '';
    const second = location.worldName && location.name && location.name !== location.worldName ? location.name : '';
    return { world: first, place: second, kind: location.kind, worldType: location.worldType };
}

/** Problems of a location: [{ field, code }]; an empty list = valid. `byId` finds other locations (reference worlds). */
export function validateLocation(location, byId = () => null) {
    const problems = [];
    const add = (field, code) => problems.push({ field, code });
    if (!String(location?.name ?? '').trim() && !String(location?.worldName ?? '').trim()) add('name', 'required');
    if (!locationKind(location?.kind)) add('kind', 'invalid');
    if (location?.worldType && !worldType(location.worldType)) add('worldType', 'invalid');
    const mp = location?.marketProfile;
    if (mp !== null && mp !== undefined && mp !== '' && !isProfile(mp)) add('marketProfile', 'invalid');
    for (const field of ['buyFactor', 'sellFactor']) if (!validFactor(location?.[field])) add(field, 'factor');
    if (location?.stockBase !== null && location?.stockBase !== undefined && !(Number.isInteger(location.stockBase) && location.stockBase >= 1 && location.stockBase <= 999)) add('stockBase', 'invalid');
    const kind = locationKind(location?.kind);
    if (kind?.needsReference) {
        if (!location.referenceId) add('referenceId', 'required');
        else if (!byId(location.referenceId)) add('referenceId', 'missing');
        else if (location.referenceId === location.id) add('referenceId', 'self');
    }
    for (const m of location?.modifiers ?? []) if (!MODES.includes(m?.mode)) add('modifiers', 'invalid-mode');
    return problems;
}

/** Can trade be switched on? Only with a complete configuration (a valid profile). Returns { ok, reason } */
export function canEnableTrade(location, byId = () => null) {
    const { profile, reason } = resolveProfile({ ...location, tradeEnabled: true }, byId);
    return profile ? { ok: true, reason: null } : { ok: false, reason };
}

/** The suggestion for the market profile of a world type: { profile, origin } or null (the GM may change it) */
export function suggestedProfile(worldTypeKey) {
    const t = worldType(worldTypeKey);
    if (!t || t.profile === null) return null;
    return { profile: t.profile, origin: t.origin };
}

/** Takes over the specialisation templates of the world type as modifiers (replaces the ones that came from a template before) */
export function adoptSpecialisations(location) {
    const spec = SPECIALISATIONS[location.worldType];
    const kept = (location.modifiers ?? []).filter((m) => m.source !== 'worldType');
    return { ...location, modifiers: [...kept, ...specialisationModifiers(spec)] };
}

/* ------------------------------------------------------------------ state ------------------------------------------------------------------ */

export const byIdOf = (state) => (id) => state.locations[id] ?? null;
export const activeLocation = (state) => (state.activeId ? (state.locations[state.activeId] ?? null) : null);

export function addLocation(state, location) {
    if (!location?.id || state.locations[location.id]) return state;
    return { ...state, locations: { ...state.locations, [location.id]: location } };
}

/** Changes fields of a location; the id never changes. Editing the active location is no new visit. */
export function updateLocation(state, id, patch) {
    const old = state.locations[id];
    if (!old) return state;
    const { id: _ignored, ...rest } = patch ?? {};
    return { ...state, locations: { ...state.locations, [id]: { ...old, ...rest, id } } };
}

/** Deletes a location; when it was active, the active location becomes "-none-". The market visit stays as it was. */
export function removeLocation(state, id) {
    if (!state.locations[id]) return state;
    const { [id]: _gone, ...rest } = state.locations;
    return withTrade(state, { ...state, locations: rest, activeId: state.activeId === id ? null : state.activeId });
}

/** A copy of a location: new id, same world (a copy of a city belongs to the same planet), trade switched off until it is checked */
export function duplicateLocation(state, id, newId, suffix = ' (copy)') {
    const old = state.locations[id];
    if (!old || state.locations[newId]) return state;
    return addLocation(state, { ...structuredClone(old), id: newId, name: `${old.name}${suffix}`, tradeEnabled: false });
}

/**
 * Makes a location the active one. A different world starts a new market visit; the same world (another city, a rename) does not; an explicit trip does.
 * @param newVisitId the id to use when a new visit starts (made by the caller)
 */
export function activate(state, id, { newVisitId, explicitTravel = false } = {}) {
    const next = state.locations[id];
    if (!next) return state;
    const visit = resolveVisit({ lastWorldId: state.visit.worldId, lastVisitId: state.visit.visitId, nextWorldId: marketWorldOf(next), explicitTravel, newId: newVisitId });
    return withTrade(state, { ...state, activeId: id, visit: { worldId: visit.worldId, visitId: visit.visitId } });
}

/** "-none-": nothing is active; the last visit is kept, so going back to the same world is no new visit */
export const deactivate = (state) => withTrade(state, { ...state, activeId: null });

/** The world a location belongs to for the purpose of a visit: its world id, or the world id of its reference world is NOT used (a ship is its own place) */
export const marketWorldOf = (location) => location.worldId || location.id;

/** A visit that the GM starts by hand (the group travelled): the next activation of the same world counts as new */
export const startVisit = (state, newVisitId) => withTrade(state, { ...state, visit: { worldId: state.visit.worldId, visitId: newVisitId } });

/* ---------------------------------------------------------- sample templates (order, chapter 22) ---------------------------------------------------------- */

const tagMod = (key, steps, id) => ({ id: `tpl:${id}`, source: 'location', scope: { level: 'tag', key }, mode: 'steps', steps, unit: 'stage' });

/** Importable samples. They are never created or activated by themselves. */
export const SAMPLE_TEMPLATES = Object.freeze({
    krathos: {
        worldName: 'Krathos IV',
        name: 'Galgen-9',
        kind: 'planet',
        worldType: 'mining',
        marketProfile: 'agrarian',
        tradeEnabled: true,
        routesOpen: true,
        buyFactor: 100,
        sellFactor: 100,
        origin: 'CUSTOM',
        modifiers: [tagMod('tools', -2, 'tools'), tagMod('industrialEquipment', -2, 'industrial'), tagMod('respiratoryProtection', -2, 'respiratory'), tagMod('luxury', 2, 'luxury')],
    },
    gloria: {
        worldName: 'Gloria Imperialis',
        name: 'Gloria Imperialis',
        kind: 'warship',
        marketProfile: 'hive', // custom exception: a warship would be a shrine profile
        tradeEnabled: true,
        routesOpen: true,
        buyFactor: 100,
        sellFactor: 100,
        publicText: 'Haus Valcarius',
        origin: 'CUSTOM',
        modifiers: [tagMod('medicine', -2, 'medicine'), { id: 'tpl:house', source: 'location', scope: { level: 'tag', key: 'houseEquipment' }, mode: 'authorization' }],
    },
    codex: {
        worldName: 'Codex Ferreus',
        name: 'Codex Ferreus',
        kind: 'derelict',
        marketProfile: NO_TRADE,
        tradeEnabled: false,
        buyEnabled: false,
        sellEnabled: false,
        routesOpen: false,
        origin: 'CUSTOM',
        modifiers: [],
    },
});

export const sampleKeys = () => Object.keys(SAMPLE_TEMPLATES);
export const fromTemplate = (template, id) => newLocation(id, structuredClone(template));
