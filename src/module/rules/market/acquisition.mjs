/**
 * Manufactorum: the acquisition test of Dark Heresy 2E for an item that the market roll did not find (pure).
 * A player asks, the GM approves (and may add a modifier), then the character makes an INFLUENCE test with a modifier by the item's availability
 * and craftsmanship. Success = the GM's release of this item for this character, once (rules/market/release.mjs), so the normal purchase follows.
 * One attempt per character and item in a market visit.
 *
 * Availability modifiers: Dark Heresy 2E core rulebook p. 141, table 5-1 (checked by the table's owner against the book).
 */
import { CRAFT } from './craftsmanship.mjs';

export const AVAILABILITY_MODIFIER = Object.freeze({
    ubiquitous: 70, // "automatic" in the book: no test needed; the number only keeps the target high
    abundant: 30,
    plentiful: 20,
    common: 10,
    average: 0,
    scarce: -10,
    rare: -20,
    'very rare': -30,
    'extremely rare': -40,
    'near unique': -50,
    unique: -60, // "or the GM decides" in the book
});
/** Core Rulebook p.141, table 5-2 (Craftsmanship, Requisition and Repair): Poor +10, Common 0, Good -20, Best -30 */
export const CRAFTSMANSHIP_MODIFIER = Object.freeze(Object.fromEntries(Object.entries(CRAFT).map(([k, c]) => [k, c.requisition])));

const norm = (t) => String(t ?? '').trim().toLowerCase();

/** null when the availability is unknown (then no test is possible) */
export function acquisitionModifier({ availability, craftsmanship = 'Common' }) {
    const a = AVAILABILITY_MODIFIER[norm(availability)];
    if (a === undefined) return null;
    return a + (CRAFTSMANSHIP_MODIFIER[norm(craftsmanship)] ?? 0);
}

/** The target number of the Influence test: Influence + availability/craftsmanship + the GM's modifier; at least 1 */
export function acquisitionTarget({ influence, availability, craftsmanship, gmModifier = 0 }) {
    const base = Number(influence);
    const mod = acquisitionModifier({ availability, craftsmanship });
    if (!Number.isFinite(base) || mod === null) return null;
    return Math.max(1, Math.min(100, base + mod + (Math.trunc(Number(gmModifier)) || 0)));
}

export const emptyRequests = () => ({ records: {} });

/** May this character ask? Only for an item that was not found, once per visit and item (a declined request may be repeated) */
export function canRequest({ status, requests, actorId, key, visitId, quality = 'common' }) {
    if (status !== 'outOfStock' && status !== 'retryPossible') return { ok: false, reason: 'status' };
    const same = Object.values(requests.records ?? {}).find((r) => r.actorId === actorId && r.key === key && r.visitId === visitId && (r.quality ?? 'common') === quality && r.status !== 'declined');
    if (same) return { ok: false, reason: same.status === 'pending' ? 'pending' : 'done', request: same };
    return { ok: true };
}

export const addRequest = (requests, rec) => ({ ...requests, records: { ...requests.records, [rec.id]: { status: 'pending', ...rec } } });
export const updateRequest = (requests, id, patch) => (requests.records?.[id] ? { ...requests, records: { ...requests.records, [id]: { ...requests.records[id], ...patch } } } : requests);
/** What a user sees: the GM all, a player the requests of the characters they own; newest first, at most 60 */
export const visibleRequests = (requests, { isGM, actorIds = [] }) => Object.values(requests.records ?? {}).filter((r) => isGM || actorIds.includes(r.actorId)).sort((a, b) => b.createdAt - a.createdAt).slice(0, 60);
export const pendingCount = (requests) => Object.values(requests.records ?? {}).filter((r) => r.status === 'pending').length;
/** Old requests are cleaned away: finished ones beyond the newest 60 */
export function prune(requests, limit = 60) {
    const all = Object.values(requests.records ?? {}).sort((a, b) => b.createdAt - a.createdAt);
    const keep = new Set([...all.filter((r) => r.status === 'pending'), ...all.filter((r) => r.status !== 'pending').slice(0, limit)].map((r) => r.id));
    return { ...requests, records: Object.fromEntries(Object.entries(requests.records).filter(([id]) => keep.has(id))) };
}

/** Did this character find the item by an acquisition test in this visit and not bought it yet? (shown as buyable to the player) */
export const acquiredFor = (requests, actorId, key, visitId) => Object.values(requests.records ?? {}).some((r) => r.actorId === actorId && r.key === key && r.visitId === visitId && r.status === 'success');
/** The purchase used the release up */
export function markUsed(requests, actorId, key, visitId) {
    const hit = Object.values(requests.records ?? {}).find((r) => r.actorId === actorId && r.key === key && r.visitId === visitId && r.status === 'success');
    return hit ? updateRequest(requests, hit.id, { status: 'used' }) : requests;
}

/**
 * Origin trait "Replace the Weak Flesh" (Adeptus Mechanicus, core p. 52): the availability of all cybernetics counts as two levels more available
 * (Rare as Average, Very Rare as Scarce, ...). Only for the acquisition test of this character; the shared market roll is not changed.
 * @returns {number} how many stages easier the item counts for this character (0 or 2)
 */
export const MECHANICUS_ID = 'background.adeptus-mechanicus';
/** The rule belongs to the background's internal id (never to a translated name); a character made before the id was stored keeps working by its data name */
export const isMechanicus = ({ background, backgroundId }) => (backgroundId ? backgroundId === MECHANICUS_ID : String(background ?? '').trim().toLowerCase() === 'adeptus mechanicus');
export const availabilityEase = ({ background, backgroundId, type }) => (isMechanicus({ background, backgroundId }) && type === 'cybernetic' ? 2 : 0);

/** The availability text moved `steps` stages towards "Ubiquitous" (never beyond it); unknown text stays as it is */
export function easierAvailability(text, steps = 0) {
    const list = Object.keys(AVAILABILITY_MODIFIER);
    const at = list.indexOf(norm(text));
    if (at < 0 || !steps) return text;
    // AVAILABILITY_MODIFIER is ordered from ubiquitous (easy) to unique (hard)
    return list[Math.max(0, at - steps)];
}
