/**
 * Manufactorum: the availability check of one item at the active market.
 * The roll is made by ONE window only (the executor GM, see actions/gm-executor.mjs); a player asks through the socket and sees the result in the
 * chat card and in the stored results (world setting `market-availability`). A repeated request with the same operation id is a no-op.
 * The result belongs to the market area and the item variant, not to the character (see rules/market/availability-store.mjs).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { baseTierOf, evaluate, variantKey } from '../rules/market/availability.mjs';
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
    game.settings.register(SYSTEM_ID, AVAILABILITY, { scope: 'world', config: false, type: Object, default: emptyAvailability() });
}
export const storedAvailability = () => ({ ...emptyAvailability(), ...(game.settings.get(SYSTEM_ID, AVAILABILITY) ?? {}) });

/** Stable key of an item: the compendium source (copies in an actor keep it), else its own uuid */
export const itemKeyOf = (item) => item.flags?.core?.sourceId ?? item._stats?.compendiumSource ?? item.uuid;

/** What the modifiers see of an item. Tags come from the item's Manufactorum flag until the catalogue (phase 6) classifies them. */
export const describeItem = (item) => ({ uuid: itemKeyOf(item), category: item.type, subcategory: item.system?.class ?? item.system?.type ?? null, tags: item.flags?.[SYSTEM_ID]?.market?.tags ?? [] });

/** The explicit Manufactorum availability of an item (optional field), if the data model has one */
const explicitTier = (item) => item.system?.manufactorum?.availability ?? item.flags?.[SYSTEM_ID]?.market?.availability ?? null;

/** The authorisation keys a GM gave to a character (flag), as a list */
export const authorizationsOf = (actor) => {
    const list = actor?.flags?.[SYSTEM_ID]?.market?.authorizations ?? actor?.getFlag?.(SYSTEM_ID, 'market')?.authorizations;
    return Array.isArray(list) ? list : [];
};

/** Full evaluation of an item at the active location (executor / GM only: it reads the private modifiers) */
export function evaluateItem(item, actor = null) {
    const location = currentLocation();
    const state = marketState();
    const trade = tradeStatus(location, byIdOf(state));
    const base = { location, trade, key: null, evaluation: null };
    if (!trade.ok) return base;
    const baseTier = baseTierOf(item.system?.availability, explicitTier(item));
    const desc = describeItem(item);
    const held = authorizationsOf(actor);
    const { modifier: found } = resolveModifier(location.modifiers, desc, { id: actor?.id, factions: [], authorizations: held });
    const g = gate({ location, desc, modifier: found, actorId: actor?.id, held });
    const evaluation = evaluate({ baseTier, craftsmanship: item.system?.craftsmanship, profile: trade.profile, modifier: g.modifier });
    const key = entryKey(desc.uuid, variantKey(item.system?.craftsmanship));
    return { ...base, key, evaluation, areaId: marketAreaOf(location), gate: g, desc };
}

async function rollD100() {
    const r = await new Roll('1d100').evaluate();
    return r;
}

const card = (lines, cls = '') => `<div class="dh-ui dh-card dh-card--ornate ${cls}"><div class="dh-card__eyebrow">${esc(T('Availability'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`;

/** Runs on the executor: check, roll, store, chat card. Returns { status } */
async function runCheck({ itemUuid, actorId, userId, opId }) {
    const item = await fromUuid(itemUuid);
    if (!item) return { status: 'missing' };
    const actor = actorId ? game.actors.get(actorId) : null;
    const ctx = evaluateItem(item, actor);
    const say = (lines) => ChatMessage.create({ content: card(lines), speaker: ChatMessage.getSpeaker({ actor }) });
    if (!ctx.trade.ok) return (await say([T(`Reason.${ctx.trade.reason}`)]), { status: 'no-trade' });
    const name = item.name;
    const now = game.time.worldTime;
    const state = marketState();
    const stored = storedAvailability();
    if (ctx.gate?.released) return (await say([`${name}: ${T('Status.released')}`]), { status: 'released' });
    if (ctx.evaluation?.authorization && !ctx.gate?.authorised) return (await say([`${name}: ${T('Status.authorization', { key: ctx.gate?.needs ?? '' })}`]), { status: 'authorization' });
    if (ctx.evaluation?.approval) return (await say([`${name}: ${T('Status.approval')}`]), { status: 'approval' });
    const plan = planCheck({ evaluation: ctx.evaluation, entry: lookup(stored, ctx.areaId, ctx.key), now, visitId: state.visit.visitId, routesOpen: ctx.location.routesOpen !== false });
    switch (plan.action) {
        case 'missing': return (await say([`${name}: ${T('NoItemData')}`]), { status: 'missing' });
        case 'blocked': return (await say([`${name}: ${T('Status.unavailable')}`]), { status: 'blocked' });
        case 'always': return (await say([`${name}: ${T('Status.always')}`]), { status: 'always' });
        case 'exotic': return (await say([`${name}: ${T('Status.exotic')}`]), { status: 'exotic' });
        case 'found': return (await say([`${name}: ${T('Status.found')}`]), { status: 'found' });
        case 'wait': {
            const p = remainingParts(plan.retry.remaining);
            const why = plan.retry.reason === 'routes-closed' ? T('RoutesClosed') : T('RetryIn', p);
            return (await say([`${name}: ${T('Status.outOfStock')}`, why]), { status: 'wait' });
        }
        default: {
            const roll = await rollD100();
            const entry = rolledEntry({ roll: roll.total, chance: plan.chance, tier: ctx.evaluation.tier, visitId: state.visit.visitId, now, by: userId });
            await game.settings.set(SYSTEM_ID, AVAILABILITY, record(stored, ctx.areaId, ctx.key, entry));
            await ChatMessage.create({ rolls: [roll], content: card([`${name}: ${entry.success ? T('Status.found') : T('Status.outOfStock')}`, T('RollVsChance', { roll: entry.roll, chance: entry.chance })], entry.success ? 'is-success' : 'is-failure'), speaker: ChatMessage.getSpeaker({ actor }) });
            return { status: entry.success ? 'found' : 'failed' };
        }
    }
}

let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | market check', e)));
const shared = (data) => enqueue(() => runOnce({ id: data.opId, kind: data.type, label: data.type }, () => runCheck(data)));

/** A player (or the GM) asks for the availability check of an item; `opId` is made when the button is pressed, so a double click rolls once */
export function requestCheck({ item, actor = null, opId = foundry.utils.randomID(16) }) {
    if (!marketOn()) return;
    const data = { type: 'market-check', itemUuid: item.uuid, actorId: actor?.id ?? null, userId: game.user.id, opId };
    if (isExecutor()) return shared(data);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(data);
}

export const resetAvailability = async (opts) => {
    if (!game.user.isGM) return ui.notifications.warn(T('GmOnly'));
    await game.settings.set(SYSTEM_ID, AVAILABILITY, reset(storedAvailability(), opts));
};

export function registerAvailability() {
    game.socket.on(SOCKET, (data) => {
        if (data?.type !== 'market-check' || !isExecutor()) return;
        shared(data);
    });
}
