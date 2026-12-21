/**
 * Manufactorum: selling with a buyer search (pure). Core book p. 120-121 as set down in docs/manufactorum.md:
 * the buyer is searched like goods are (chance of the item's effective tier at this market); after a FAILED search the seller may push:
 * the price halves again and the buyer is two stages easier (variant B). A found buyer makes the offer; the offer is kept in a
 * sale record until the seller accepts, cancels, or the visit is left. Money and items are booked by the executor only (actions/trade-flow.mjs).
 * Record: { id, actorId, itemId, key, name, qty, listPrice, craftsmanship, tier, pushes, status: 'failed'|'found', chance, roll, unit, regular, visitId, attemptedAt, by }
 */
import { chanceFor } from './profiles.mjs';
import { buyerTierAfterPushes, canPush, sellOffer, validPrice } from './pricing.mjs';
import { rollSucceeds } from './availability.mjs';
import { canRetry } from './retry.mjs';

export const emptySales = () => ({ records: {} });

/** The chance to find a buyer after `pushes` pushes. `evaluation` = evaluate() of the item at this place. null = no sale possible. */
export function buyerChance({ evaluation, profile, pushes = 0 }) {
    if (!evaluation || evaluation.ok === false || evaluation.blocked) return null;
    if (evaluation.always) return 100;
    const tier = buyerTierAfterPushes(evaluation.tier, pushes);
    if (pushes === 0 && evaluation.chance != null) return evaluation.chance; // modifier with a fixed chance counts
    return chanceFor(profile, tier);
}

/** May a sale be started (checks that do not need a roll)? reason: price | tier | notTradable | blocked | access | equipped | stock | qty */
export function checkSale({ item, evaluation, qty }) {
    if (!validPrice(Number(item.listPrice))) return { ok: false, reason: 'price' };
    if (!evaluation || evaluation.ok === false) return { ok: false, reason: 'tier' };
    if (evaluation.notTradable) return { ok: false, reason: 'notTradable' };
    if (evaluation.blocked) return { ok: false, reason: 'blocked' };
    if (evaluation.gmAccess) return { ok: false, reason: 'access' };
    if (item.equipped) return { ok: false, reason: 'equipped' };
    if (!Number.isInteger(qty) || qty < 1) return { ok: false, reason: 'qty' };
    if (qty > Number(item.owned)) return { ok: false, reason: 'stock' };
    return { ok: true };
}

/** Is a new (unpushed) search allowed? An older FAILED record of the same character and item blocks it like a failed availability roll. */
export function planSearch({ previous, now, visitId, routesOpen }) {
    if (!previous || previous.status !== 'failed') return { allowed: true };
    const r = canRetry({ attempt: previous, now, visitId, routesOpen });
    return { allowed: r.allowed, retry: r };
}

/** The result of one search step (the first search or a push) as a record */
export function searchResult({ base, evaluation, profile, pushes, factorPercent, roll, now, visitId, by }) {
    const chance = buyerChance({ evaluation, profile, pushes });
    const found = chance != null && rollSucceeds(roll, chance);
    const offer = sellOffer({ listPrice: base.listPrice, craftsmanship: base.craftsmanship, condition: base.condition, factorPercent, pushes, itemTier: evaluation.tier });
    return { ...base, pushes, chance, roll, status: found ? 'found' : 'failed', unit: found && offer.ok ? offer.unit : null, regular: offer.regular ?? null, buyerTier: offer.buyerTier ?? null, visitId, attemptedAt: now, by };
}

/** May the seller push now? Only after a failed search, and only while the buyer is not yet widespread */
export const pushAllowed = (record) => !!record && record.status === 'failed' && canPush({ buyerSearchFailed: true, buyerTier: buyerTierAfterPushes(record.tier, record.pushes) });

export const setRecord = (sales, record) => ({ ...sales, records: { ...sales.records, [record.id]: record } });
export const dropRecord = (sales, id) => {
    const { [id]: _gone, ...rest } = sales.records ?? {};
    return { ...sales, records: rest };
};
/** The newest record of a character and item (for the retry rule) */
export const recordFor = (sales, actorId, key) => Object.values(sales.records ?? {}).filter((r) => r.actorId === actorId && r.key === key).sort((a, b) => b.attemptedAt - a.attemptedAt)[0] ?? null;
/** A record is only good in the visit it was made in */
export const stale = (record, visitId) => record.visitId !== visitId;
