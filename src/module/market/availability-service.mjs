/**
 * Manufactorum: the availability check of one item at the active market.
 * The roll is made by ONE window only (the executor GM, see actions/gm-executor.mjs); a player asks through the socket and sees the result in the
 * chat card and in the stored results (world setting `market-availability`). A repeated request with the same operation id is a no-op.
 * The result belongs to the market area and the item variant, not to the character (see rules/market/availability-store.mjs).
 */
import { chosenQuality, variantsOf } from '../rules/market/quality-variants.mjs';
import { qualityText } from '../rules/market/craftsmanship.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { readFresh, writeFresh } from './fresh.mjs';
import { intake, marketStamp } from './intake.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
import { prerollMarket } from '../rules/market/preroll.mjs';
import { catalog, entryByKey } from './catalog-service.mjs';
import { accessOf } from '../rules/market/catalog.mjs';
import { baseTierOf, evaluate, variantKey } from '../rules/market/availability.mjs';
import { determineStock } from './stock-service.mjs';
import { emptyAvailability, entryKey, lookup, planCheck, record, reset, rolledEntry } from '../rules/market/availability-store.mjs';
import { gate } from '../rules/market/release.mjs';
import { resolveModifier } from '../rules/market/modifiers.mjs';
import { marketAreaOf, tradeStatus } from '../rules/market/location.mjs';
import { remainingParts } from '../rules/market/retry.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { marketState, currentLocation, marketOn } from './location-store.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
export const AVAILABILITY = 'market-availability';
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));

export function registerAvailabilitySettings() {
    game.settings.register(SYSTEM_ID, 'market-autoroll', { name: 'Manufactorum: roll the availability of the whole market when a new visit starts', hint: 'Everybody then sees the same results; nobody has to test item by item. The GM can also roll by hand in the Manufactorum.', scope: 'world', config: true, default: true, type: Boolean });
    game.settings.register(SYSTEM_ID, 'market-visit-reroll', { name: 'Manufactorum: every new visit rolls the availability anew', hint: 'On: when the group arrives at a world (a new visit), the earlier results of that market are dropped, found items included, and everything is rolled again. Off: an item that was found stays found until the GM resets it.', scope: 'world', config: true, default: true, type: Boolean });
    game.settings.register(SYSTEM_ID, AVAILABILITY, { scope: 'world', config: false, type: Object, default: emptyAvailability() });
}
export const storedAvailability = () => readFresh(AVAILABILITY, emptyAvailability());
export const saveAvailability = (state) => writeFresh(AVAILABILITY, state);

/** Stable key of an item: the compendium source (copies in an actor keep it), else its own uuid */
export const itemKeyOf = (item) => item.flags?.core?.sourceId ?? item._stats?.compendiumSource ?? item.uuid;

/** What the modifiers see of an item. Tags come from the item's Manufactorum flag until the catalogue (phase 6) classifies them. */
export const describeItem = (item) => {
    const uuid = itemKeyOf(item);
    const own = item.flags?.[SYSTEM_ID]?.market ?? {};
    const entry = entryByKey(uuid);
    return { uuid, category: item.type, subcategory: item.system?.class ?? item.system?.type ?? null, tags: Array.isArray(own.tags) ? own.tags : (entry?.tags ?? []), access: marketAccess(item, entry) };
};

/** Who may trade the item: its own flag first (an item that is no goods stays none), then the catalogue entry of its compendium source */
export const marketAccess = (item, entry = entryByKey(itemKeyOf(item))) => {
    const own = accessOf(item.flags?.[SYSTEM_ID]?.market);
    return own !== 'regular' ? own : (entry?.access ?? 'regular');
};

/** The explicit Manufactorum availability of an item (optional field), if the data model has one */
const explicitTier = (item) => item.system?.manufactorum?.availability ?? item.flags?.[SYSTEM_ID]?.market?.availability ?? null;

/** The authorisation keys a GM gave to a character (flag), as a list */
export const authorizationsOf = (actor) => {
    const list = actor?.flags?.[SYSTEM_ID]?.market?.authorizations ?? actor?.getFlag?.(SYSTEM_ID, 'market')?.authorizations;
    return Array.isArray(list) ? list : [];
};

/** Full evaluation of an item at the active location (executor / GM only: it reads the private modifiers) */
export function evaluateItem(item, actor = null, quality = null) {
    const location = currentLocation();
    const state = marketState();
    const trade = tradeStatus(location, byIdOf(state));
    const base = { location, trade, key: null, evaluation: null };
    if (!trade.ok) return base;
    const baseTier = baseTierOf(item.system?.availability, explicitTier(item));
    const desc = { ...describeItem(item), quality: quality ?? undefined, visitId: state.visit.visitId };
    const held = authorizationsOf(actor);
    const { modifier: found } = resolveModifier(location.modifiers, desc, { id: actor?.id, factions: [], authorizations: held });
    const g = gate({ location, desc, modifier: found, actorId: actor?.id, held });
    // a chosen quality variant (validated by the caller) replaces the stored quality; its result is stored under its own variant key
    const craftsmanship = quality ? qualityText(quality) : item.system?.craftsmanship;
    const evaluation = evaluate({ baseTier, craftsmanship, profile: trade.profile, modifier: g.modifier, access: desc.access, accessGranted: !!g.accessGranted });
    const key = entryKey(desc.uuid, variantKey(craftsmanship));
    return { ...base, key, evaluation, areaId: marketAreaOf(location), gate: g, desc };
}

async function rollD100() {
    const r = await new Roll('1d100').evaluate();
    return r;
}

const card = (lines, cls = '') => `<div class="dh-ui dh-card dh-card--ornate ${cls}"><div class="dh-card__eyebrow">${esc(T('Availability'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`;

/** The quantity on offer is fixed as soon as the item is found (once per visit), so everybody can see the stock before buying; modes 'rules' and 'custom' only */
async function fixStock(ctx, state) {
    try {
        await determineStock({ lines: [{ stockKey: ctx.key, tier: ctx.evaluation?.tier }], profile: ctx.trade?.profile ?? null, areaId: ctx.areaId, visitId: state.visit.visitId, gmBase: ctx.location?.stockBase ?? null });
    } catch (e) {
        console.warn('Dark Heresy 2e | stock', e);
    }
}

/** Runs on the executor: check, roll, store, chat card. Returns { status } */
async function runCheck({ itemUuid, actorId, userId, opId, quality: asked }) {
    await catalog();
    const item = await fromUuid(itemUuid);
    if (!item || item.documentName !== 'Item') return { status: 'missing' };
    const actor = actorId ? game.actors.get(actorId) : null;
    // the quality must be one that the entry allows (a client value is never trusted); no quality asked = the stored one
    const entryOfItem = entryByKey(itemKeyOf(item));
    const quality = entryOfItem ? chosenQuality(entryOfItem, asked) : null;
    if (entryOfItem && quality === null) return { status: 'missing' };
    const ctx = evaluateItem(item, actor, entryOfItem ? quality : null);
    const say = (lines) => ChatMessage.create({ content: card(lines), speaker: ChatMessage.getSpeaker({ actor }) });
    if (!ctx.trade.ok) return (await say([T(`Reason.${ctx.trade.reason}`)]), { status: 'no-trade' });
    const name = quality && quality !== 'common' ? `${item.name} (${qualityText(quality)})` : item.name;
    const now = game.time.worldTime;
    const state = marketState();
    const stored = storedAvailability();
    if (ctx.evaluation?.notTradable) return (await say([`${name}: ${T('Status.notTradable')}`]), { status: 'not-tradable' });
    if (ctx.gate?.released && !ctx.gate?.rollRequired) return (await say([`${name}: ${T('Status.released')}`]), { status: 'released' });
    if (ctx.evaluation?.authorization && !ctx.gate?.authorised) return (await say([`${name}: ${T('Status.authorization', { key: ctx.gate?.needs ?? '' })}`]), { status: 'authorization' });
    if (ctx.evaluation?.approval) return (await say([`${name}: ${T('Status.approval')}`]), { status: 'approval' });
    const plan = planCheck({ evaluation: ctx.evaluation, entry: lookup(stored, ctx.areaId, ctx.key), now, visitId: state.visit.visitId, routesOpen: ctx.location.routesOpen !== false });
    switch (plan.action) {
        case 'missing': return (await say([`${name}: ${T('NoItemData')}`]), { status: 'missing' });
        case 'blocked': return (await say([`${name}: ${T('Status.unavailable')}`]), { status: 'blocked' });
        case 'always': return (await fixStock(ctx, state), await say([`${name}: ${T('Status.always')}`]), { status: 'always' });
        case 'exotic': return (await say([`${name}: ${T('Status.exotic')}`]), { status: 'exotic' });
        case 'found': return (await fixStock(ctx, state), await say([`${name}: ${T('Status.found')}`]), { status: 'found' });
        case 'wait': {
            const p = remainingParts(plan.retry.remaining);
            const why = plan.retry.reason === 'routes-closed' ? T('RoutesClosed') : T('RetryIn', p);
            return (await say([`${name}: ${T('Status.outOfStock')}`, why]), { status: 'wait' });
        }
        default: {
            const roll = await rollD100();
            const entry = rolledEntry({ roll: roll.total, chance: plan.chance, tier: ctx.evaluation.tier, visitId: state.visit.visitId, now, by: userId });
            await saveAvailability(record(stored, ctx.areaId, ctx.key, entry));
            if (entry.success) await fixStock(ctx, state);
            // the roll is not attached to the message: no dice animation (Dice So Nice shows only the rolls of a message); the card shows the numbers
            await ChatMessage.create({ content: card([`${name}: ${entry.success ? T('Status.found') : T('Status.outOfStock')}`, T('RollVsChance', { roll: entry.roll, chance: entry.chance })], entry.success ? 'is-success' : 'is-failure'), speaker: ChatMessage.getSpeaker({ actor }) });
            return { status: entry.success ? 'found' : 'failed' };
        }
    }
}

const shared = (raw) => intake(raw, runCheck);

/** A player (or the GM) asks for the availability check of an item; `opId` is made when the button is pressed, so a double click rolls once */
export function requestCheck({ item, actor = null, quality = null, opId = foundry.utils.randomID(16) }) {
    if (!marketOn()) return;
    const data = { type: 'market-check', itemUuid: item.uuid, actorId: actor?.id ?? null, ...(quality ? { quality } : {}), userId: game.user.id, opId, stamp: marketStamp() };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export const resetAvailability = async (opts) => {
    if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
    const old = storedAvailability();
    await saveAvailability({ ...reset(old, opts), rev: old.rev });
};

/** Executor: rolls the availability of the whole catalogue for the active market once (everybody then sees the same result) */
async function runPreroll({ userId }) {
    if (!game.users.get(userId)?.isGM) return;
    const loc = currentLocation();
    const state = marketState();
    const trade = tradeStatus(loc, byIdOf(state));
    if (!trade.ok) return;
    // every allowed quality variant is rolled once (the stored result of a variant is never rolled again)
    const entries = (await catalog()).flatMap((e) => (e.qualities?.length > 1 ? variantsOf(e) : [e]));
    const dice = (await new Roll(`${Math.max(1, entries.length)}d100`).evaluate()).dice[0].results.map((r) => r.result);
    let i = 0;
    const evaluateEntry = (entry) => {
        const desc = { uuid: entry.key, category: entry.category, subcategory: entry.subcategory, tags: entry.tags, access: entry.access };
        const { modifier: found } = resolveModifier(loc.modifiers ?? [], desc, { authorizations: [] });
        const g = gate({ location: loc, desc, modifier: found, actorId: null, held: [] });
        // not tradable goods and items that wait for a release of the GM are never rolled in the common roll
        const skip = entry.access === 'none' || (entry.access === 'gm' && !g.accessGranted) || (g.released && !g.rollRequired) || found?.mode === 'authorization' || found?.mode === 'approval';
        return { evaluation: evaluate({ baseTier: entry.baseTier, craftsmanship: entry.craftsmanship, profile: trade.profile, modifier: g.modifier, access: entry.access, accessGranted: !!g.accessGranted }), skip };
    };
    const r = prerollMarket({ entries, evaluateEntry, stored: storedAvailability(), areaId: marketAreaOf(loc), visitId: state.visit.visitId, now: game.time.worldTime, routesOpen: loc.routesOpen !== false, roll: () => dice[i++ % dice.length], by: userId });
    if (r.rolled + r.found + r.failed === 0) return;
    await saveAvailability(r.state);
    await ChatMessage.create({ content: card([T('PrerollDone', { found: r.found, failed: r.failed })]) });
}

/** The GM (or the start of a visit, see `market-autoroll`) asks for the whole market to be rolled */
export function requestPreroll() {
    if (!game.user.isGM || !marketOn()) return;
    const data = { type: 'market-preroll', userId: game.user.id, opId: foundry.utils.randomID(16), stamp: marketStamp() };
    if (isExecutor()) return intake(data, runPreroll);
    if (!hasGM()) return;
    return sendRequest(data);
}

export function registerAvailability() {
    Hooks.on('dhMarketVisitStarted', async () => {
        // a new visit: the results of this market are dropped first (the GM who started the visit does it), then the whole market is rolled if wanted
        if (game.user.isGM && game.settings.get(SYSTEM_ID, 'market-visit-reroll')) {
            const areaId = marketAreaOf(currentLocation());
            if (areaId) await resetAvailability({ areaId });
        }
        if (game.settings.get(SYSTEM_ID, 'market-autoroll')) requestPreroll();
    });
    game.socket.on(SOCKET, (data) => {
        if (!['market-check', 'market-preroll'].includes(data?.type) || !isExecutor()) return;
        if (data.type === 'market-preroll') intake(data, runPreroll);
        else shared(data);
    });
}
