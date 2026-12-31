/**
 * Manufactorum: where the locations live, and the one door through which they change.
 *
 * - PUBLIC half (everything a player may see) + the active location + the market visit: world setting `market-state`.
 * - PRIVATE half (GM notes, modifiers, locks, releases, authorisations): a JournalEntry whose default ownership is NONE; a player's client
 *   never receives it. (A world setting would reach every client.) Only a GM creates, reads and writes it.
 * - Players only read. Every change checks `game.user.isGM`; a player's attempt is refused with a message.
 * A change is written as one new state (the reducers in rules/market/location-model.mjs), so two GMs cannot half-apply a step.
 */
import { privateKeyUpdate } from '../rules/market/private-update.mjs';
import { emptyTrade, grantException, revokeException, setMode } from '../rules/market/trade-mode.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { moduleOn } from '../modules.mjs';
import { block, blockCategory, consume, release as addRelease, revoke, unblock, unblockCategory } from '../rules/market/release.mjs';
import { SAMPLE_TEMPLATES, activate, activeLocation, addLocation, byIdOf, deactivate, duplicateLocation, emptyState, fromTemplate, mergeLocation, newLocation, removeLocation, splitLocation, startVisit, updateLocation, validateLocation, canEnableTrade } from '../rules/market/location-model.mjs';

export const MARKET_STATE = 'market-state';
const JOURNAL_FLAG = 'market-private';
const CHANGED = 'dh-market-changed';

export function registerMarketSettings() {
    game.settings.register(SYSTEM_ID, MARKET_STATE, {
        scope: 'world',
        config: false,
        type: Object,
        default: emptyState(),
        onChange: () => {
            cache = null;
            window.dispatchEvent(new Event(CHANGED));
        },
    });
}
export const onMarketChanged = (fn) => window.addEventListener(CHANGED, fn);
export const offMarketChanged = (fn) => window.removeEventListener(CHANGED, fn);

/* ------------------------------ private journal ------------------------------ */

let cache = null;

const privateJournal = () => game.journal?.find((j) => j.getFlag(SYSTEM_ID, JOURNAL_FLAG) === true) ?? null;

async function ensurePrivateJournal() {
    let doc = privateJournal();
    if (doc) return doc;
    doc = await JournalEntry.create({ name: 'Manufactorum (GM)', ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { [SYSTEM_ID]: { [JOURNAL_FLAG]: true, privates: {} } } });
    return doc;
}

const readPrivates = () => (game.user.isGM ? (privateJournal()?.getFlag(SYSTEM_ID, 'privates') ?? {}) : {});

/** The state as this client may see it: the GM gets whole locations, a player only the public halves */
export function marketState() {
    if (cache) return cache;
    const pub = foundry.utils.deepClone(game.settings.get(SYSTEM_ID, MARKET_STATE) ?? emptyState());
    const base = { ...emptyState(), ...pub };
    if (game.user.isGM) {
        const privates = readPrivates();
        base.locations = Object.fromEntries(Object.entries(base.locations ?? {}).map(([id, p]) => [id, mergeLocation(p, privates[id])]));
    } else {
        base.locations = Object.fromEntries(Object.entries(base.locations ?? {}).map(([id, p]) => [id, mergeLocation(p, {})]));
    }
    cache = base;
    return base;
}
export const currentLocation = () => activeLocation(marketState());
export const locationById = (id) => byIdOf(marketState())(id);
export const marketOn = () => moduleOn('market');

/** Writes a whole new state: public part into the setting, private part into the hidden journal */
async function writeState(state) {
    const live = game.settings.get(SYSTEM_ID, MARKET_STATE);
    state = { ...state, rev: (Number(live?.rev) || 0) + 1 };
    const pubLocations = {};
    const privates = {};
    for (const [id, loc] of Object.entries(state.locations)) {
        const { public: pub, private: priv } = splitLocation(loc);
        pubLocations[id] = pub;
        privates[id] = priv;
    }
    const doc = await ensurePrivateJournal();
    // not merged: removed locations must disappear from the private half too
    await doc.update({ [`flags.${SYSTEM_ID}`]: { ...(doc.flags?.[SYSTEM_ID] ?? {}), [JOURNAL_FLAG]: true, privates } }, { recursive: false, diff: false });
    await game.settings.set(SYSTEM_ID, MARKET_STATE, { version: state.version, rev: state.rev, locations: pubLocations, activeId: state.activeId, visit: state.visit, trade: state.trade ?? emptyTrade() });
    cache = null;
    return true;
}

function requireGM() {
    if (game.user.isGM) return true;
    ui.notifications.warn(tr('DH2.Market.GmOnly'));
    return false;
}

/** Runs one change on the current state; returns the new state or null when it was refused */
async function change(step) {
    if (!requireGM()) return null;
    const current = marketState();
    const next = step(current);
    if (!next || next === current) return null;
    const ok = await writeState(next);
    return ok ? marketState() : null;
}

const newId = () => foundry.utils.randomID(16);

/* ------------------------------ the operations of the GM ------------------------------ */

/** Saves a location from the window: new when it has no id. Trade stays off when the configuration is not complete. Returns { id } or { problems } */
export async function saveLocation(data) {
    if (!requireGM()) return { problems: [{ field: 'gm', code: 'gm-only' }] };
    const state = marketState();
    const byId = byIdOf(state);
    const id = data.id || newId();
    const merged = { ...newLocation(id), ...(state.locations[id] ?? {}), ...data, id };
    const problems = validateLocation(merged, byId);
    if (problems.length) return { problems };
    if (merged.tradeEnabled && !canEnableTrade(merged, (x) => (x === id ? merged : byId(x))).ok) merged.tradeEnabled = false;
    await change((s) => (s.locations[id] ? updateLocation(s, id, merged) : addLocation(s, merged)));
    return { id };
}
export const deleteLocation = (id) => change((s) => removeLocation(s, id));
export const copyLocation = (id) => change((s) => duplicateLocation(s, id, newId()));
export async function activateLocation(id, opts = {}) {
    const before = marketState().visit.visitId;
    const next = await change((s) => activate(s, id, { newVisitId: newId(), ...opts }));
    if (next && next.visit.visitId !== before) Hooks.callAll('dhMarketVisitStarted');
    return next;
}
export const clearLocation = () => change((s) => deactivate(s));
export async function travelNow() {
    const next = await change((s) => startVisit(s, newId()));
    if (next) {
        Hooks.callAll('dhMarketVisitStarted');
        // an explicit trip of the group: the GM may call it a change of the star system (Subtlety, ui/subtlety-panel.mjs)
        Hooks.callAll('dhStarSystemTravel');
    }
    return next;
}

/* ------------------------------ the trade mode (rules/market/trade-mode.mjs) ------------------------------ */

/** The GM sets the global trade mode of the ACTIVE market (closed / orders / open); no market, no mode */
export const setTradeMode = (mode) => change((s) => (s.activeId ? { ...s, trade: setMode(s.trade, mode) } : s));
/** An exception for ONE character, bound to this market and visit */
export const grantTradeException = (actorId, mode) => change((s) => (s.activeId ? { ...s, trade: grantException(s.trade, { id: newId(), actorId, mode, locationId: s.activeId, visitId: s.visit.visitId }) } : s));
export const revokeTradeException = (id) => change((s) => ({ ...s, trade: revokeException(s.trade, id) }));

/** Imports a sample on request. It is never active by itself. */
export async function importSample(key) {
    const tpl = SAMPLE_TEMPLATES[key];
    if (!tpl || !requireGM()) return null;
    const id = newId();
    await change((s) => addLocation(s, fromTemplate(tpl, id)));
    return id;
}

/* ------------------------------ blocks and releases of the active location ------------------------------ */

const onActive = (fn) => change((s) => (s.activeId ? updateLocation(s, s.activeId, fn(s.locations[s.activeId])) : s));
export const blockItem = (key) => onActive((l) => block(l, key));
export const unblockItem = (key) => onActive((l) => unblock(l, key));
export const blockType = (type) => onActive((l) => blockCategory(l, type));
export const unblockType = (type) => onActive((l) => unblockCategory(l, type));
/** The GM releases an item here: for everybody or one character, permanent or once */
export const releaseItem = (key, { actorId = null, once = false, quality = null, qty = null, visitId = null } = {}) => onActive((l) => addRelease(l, { key, actorId, once, quality, qty, visitId, id: newId() }));
export const revokeRelease = (id) => onActive((l) => revoke(l, id));
/** Executor: uses up a once-release after the purchase (works for a player's order too: the executor is a GM) */
export const consumeRelease = (releaseRecord) => onActive((l) => consume(l, releaseRecord));

/** Other GM-only data of the Manufactorum (e.g. the snapshots for undo): one named record in the hidden journal */
export const readPrivate = (name) => (game.user.isGM ? (privateJournal()?.getFlag(SYSTEM_ID, name) ?? {}) : {});
export async function writePrivate(name, value) {
    if (!game.user.isGM) return;
    const doc = await ensurePrivateJournal();
    await doc.update({ [`flags.${SYSTEM_ID}`]: { ...(doc.flags?.[SYSTEM_ID] ?? {}), [name]: value } }, { recursive: false, diff: false });
}

/**
 * Changes single records of a named GM-only map WITHOUT rewriting the whole map (and the other names next to it): one small update, replace
 * (`==`) for a written record, delete (`-=`) for a removed one. `entries` = { key: value }, `remove` = [key]. Keys must not contain a dot.
 */
export async function writePrivateKeys(name, entries = {}, remove = []) {
    if (!game.user.isGM) return;
    const update = privateKeyUpdate(SYSTEM_ID, name, entries, remove);
    if (!Object.keys(update).length) return;
    const doc = await ensurePrivateJournal();
    await doc.update(update);
}

/** The migration only: replaces the whole state (public and private halves) in one write; GM only, refused on a revision conflict */
export const replaceMarketState = (state) => change(() => state);
