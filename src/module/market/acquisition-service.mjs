/**
 * Manufactorum: the out-of-turn acquisition test (Influence, Dark Heresy 2E) for an item that was not found. The player asks, the GM approves
 * (with an optional modifier) or declines; the executor rolls. Success = a one-time release of the item for this character (location-store.releaseItem),
 * so the normal purchase follows. Requests live in the world setting `market-requests` (nothing secret in it).
 */
import { namedTalents, requisitionBase } from '../rules/test-offers.mjs';
import { chosenQuality, withQuality } from '../rules/market/quality-variants.mjs';
import { qualityText } from '../rules/market/craftsmanship.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { tr } from '../i18n.mjs';
import { hasGM, isExecutor, sendRequest } from '../actions/gm-executor.mjs';
import { availabilityEase, easierAvailability, markUsed, acquisitionModifier, acquisitionTarget, addRequest, canRequest, emptyRequests, prune, updateRequest } from '../rules/market/acquisition.mjs';
import { rowView } from '../rules/market/row-view.mjs';
import { buildEntry } from '../rules/market/catalog.mjs';
import { marketAreaOf, tradeStatus } from '../rules/market/location.mjs';
import { byIdOf } from '../rules/market/location-model.mjs';
import { readFresh, writeFresh } from './fresh.mjs';
import { intake, marketStamp } from './intake.mjs';
import { currentLocation, marketOn, marketState, releaseItem } from './location-store.mjs';
import { storedAvailability } from './availability-service.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
export const REQUESTS = 'market-requests';
const T = (k, d) => tr(`DH2.Market.${k}`, d);
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const card = (lines, extra = {}) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate"><div class="dh-card__eyebrow">${esc(T('Acquisition'))}</div>${lines.map((l) => `<p class="dh-note">${esc(l)}</p>`).join('')}</div>`, ...extra });

export function registerRequestSettings() {
    game.settings.register(SYSTEM_ID, REQUESTS, { scope: 'world', config: false, type: Object, default: emptyRequests() });
}
export const storedRequests = () => readFresh(REQUESTS, emptyRequests());
const save = (r) => writeFresh(REQUESTS, prune(r));

const mayAct = (userId, actor) => {
    const user = game.users.get(userId);
    return !!user && actor?.type === 'acolyte' && (user.isGM || actor.testUserPermission(user, 'OWNER'));
};

/** The current market status of the item for the actor, on the executor (has the GM data) */
async function statusOf(source, quality = 'common') {
    const loc = currentLocation();
    const state = marketState();
    const trade = tradeStatus(loc, byIdOf(state));
    const base = buildEntry({ uuid: source.uuid, name: source.name, type: source.type, system: source.system, flags: source.flags });
    // the quality the player asks for: only an allowed quality counts; the stored one otherwise
    const q = chosenQuality(base, quality);
    const entry = q ? withQuality(base, q) : null;
    if (!entry) return { entry: null, status: 'missingData', trade, visitId: state.visit.visitId };
    const v = rowView(entry, { trade, stored: storedAvailability(), areaId: marketAreaOf(loc), visitId: state.visit.visitId, now: game.time.worldTime, routesOpen: loc?.routesOpen !== false, buyFactor: loc?.buyFactor ?? 100 });
    return { entry, status: v.status, trade, visitId: state.visit.visitId };
}

async function runRequest({ actorId, itemUuid, userId, quality = 'common', qty = 1 }) {
    const actor = game.actors.get(actorId);
    if (!actor || !mayAct(userId, actor)) return;
    const source = await fromUuid(itemUuid);
    if (!source || source.documentName !== 'Item') return;
    const { entry, status, trade, visitId } = await statusOf(source, quality);
    const tell = (text) => card([text], { whisper: [userId] });
    if (!trade.ok) return tell(T(`Reason.${trade.reason}`));
    if (!entry) return tell(T('NoItemData'));
    if (acquisitionModifier({ availability: source.system?.availability, craftsmanship: qualityText(entry.quality) }) === null) return tell(T('NoItemData'));
    const requests = storedRequests();
    const can = canRequest({ status, requests, actorId, key: entry.key, visitId, quality: entry.quality });
    if (!can.ok) return tell(T(`AcqRefused.${can.reason}`));
    const rec = { id: foundry.utils.randomID(16), actorId, actorName: actor.name, userId, userName: game.users.get(userId)?.name ?? '', key: entry.key, name: entry.name, quality: entry.quality, qty, visitId, createdAt: game.time.worldTime };
    await save(addRequest(requests, rec));
    await card([T('AcqAsked', { who: actor.name, item: entry.name })], { whisper: game.users.filter((u) => u.isGM || u.id === userId).map((u) => u.id) });
}

async function runDecide({ type, requestId, modifier = 0, userId }) {
    if (!game.users.get(userId)?.isGM) return;
    const requests = storedRequests();
    const rec = requests.records[requestId];
    if (!rec || rec.status !== 'pending') return;
    if (type === 'acq-decline') {
        await save(updateRequest(requests, requestId, { status: 'declined' }));
        return card([T('AcqDeclined', { who: rec.actorName, item: rec.name })], { whisper: [rec.userId, userId] });
    }
    const actor = game.actors.get(rec.actorId);
    const source = await fromUuid(rec.key);
    if (!actor || !source || rec.visitId !== marketState().visit.visitId) {
        await save(updateRequest(requests, requestId, { status: 'expired' }));
        return card([T('AcqExpired', { item: rec.name })], { whisper: [rec.userId, userId] });
    }
    // the ORIGINAL availability of the item (the stage the house rules moved it to does not count) and the official craftsmanship modifier of the requested quality
    const ease = availabilityEase({ background: actor.system?.bio?.background, backgroundId: actor.system?.bio?.backgroundId, type: source.type });
    const requisition = requisitionBase({ talents: namedTalents(actor.items), influence: actor.characteristics?.influence?.total, fellowship: actor.characteristics?.fellowship?.total });
    const target = acquisitionTarget({ influence: requisition.value, availability: easierAvailability(source.system?.availability, ease), craftsmanship: qualityText(rec.quality ?? 'common'), gmModifier: modifier });
    if (target === null) return card([T('NoItemData')], { whisper: [userId] });
    // no dice animation (neither of its own nor through the chat message): the card shows the numbers
    const check = await actor.rollCheck(target, { show: false });
    if (check.success) await releaseItem(rec.key, { actorId: rec.actorId, once: true, quality: rec.quality ?? 'common', qty: rec.qty ?? 1, visitId: rec.visitId });
    await save(updateRequest(requests, requestId, { status: check.success ? 'success' : 'failed', roll: check.roll.total, target, dos: check.dos, dof: check.dof }));
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<div class="dh-ui dh-card dh-card--ornate ${check.success ? 'is-success' : 'is-failure'}"><div class="dh-card__eyebrow">${esc(T('Acquisition'))}</div><p class="dh-note">${esc(rec.name)}: ${esc(check.success ? T('AcqSuccess') : T('AcqFailed'))}</p><p class="dh-note">${esc(T('AcqRoll', { roll: check.roll.total, target, degrees: check.success ? check.dos : check.dof }))}</p>${ease ? `<p class="dh-note">Replace the Weak Flesh: availability counts ${ease} levels easier (${esc(source.system?.availability)} as ${esc(easierAvailability(source.system?.availability, ease))}).</p>` : ''}</div>`,
    });
}

const run = (data) => (data.type === 'acq-request' ? runRequest(data) : runDecide(data));
const shared = (raw) => intake(raw, run, { needsStamp: raw?.type === 'acq-request' });

function send(data) {
    if (!marketOn()) return;
    const d = { userId: game.user.id, opId: foundry.utils.randomID(16), stamp: marketStamp(), ...data };
    if (isExecutor()) return shared(d);
    if (!hasGM()) return ui.notifications.warn(T('NoGm'));
    return sendRequest(d);
}

/** A player asks for an acquisition test for an item that was not found */
export const requestAcquisition = ({ actor, uuid, quality = 'common', qty = 1 }) => send({ type: 'acq-request', actorId: actor.id, itemUuid: uuid, quality, qty });
/** GM only */
export const approveAcquisition = (requestId, modifier = 0) => (game.user.isGM ? send({ type: 'acq-approve', requestId, modifier }) : ui.notifications.warn(T('GmOnly')));
export const declineAcquisition = (requestId) => (game.user.isGM ? send({ type: 'acq-decline', requestId }) : ui.notifications.warn(T('GmOnly')));

export function registerAcquisition() {
    game.socket.on(SOCKET, (data) => {
        if (!String(data?.type).startsWith('acq-') || !isExecutor()) return;
        shared(data);
    });
    // the GM is told when a request comes in
    Hooks.on('updateSetting', (s) => {
        if (s.key !== `${SYSTEM_ID}.${REQUESTS}` || !game.user.isGM) return;
        const n = Object.values(storedRequests().records).filter((r) => r.status === 'pending').length;
        if (n) ui.notifications.info(T('AcqPendingNotice', { n }));
    });
}

/** Executor: the purchase used the once-release up */
export const useRequest = (actorId, key, visitId) => save(markUsed(storedRequests(), actorId, key, visitId));
