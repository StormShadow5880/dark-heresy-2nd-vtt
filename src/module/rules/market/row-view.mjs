/**
 * Manufactorum: what one catalogue row shows (pure): market status, effective tier, price at this place.
 * A player's client does not hold the GM modifiers: it passes `modifier: null` and `hidden: true`, so a row without a stored result shows
 * "unchecked" instead of a status that only the GM could know (always / exotic / blocked appear after the check).
 */
import { evaluate, marketStatus } from './availability.mjs';
import { entryKey, lookup } from './availability-store.mjs';
import { canRetry } from './retry.mjs';
import { buyPrice } from './pricing.mjs';

/**
 * @param entry catalogue entry (catalog.mjs)
 * @param ctx { trade, stored, areaId, visitId, now, routesOpen, buyFactor, modifier?, hidden?, released?, accessGranted?, rollRequired?, authorised? }
 * @returns {{ status, evaluation, chance, tier, price, retry, stored }}
 */
export function rowView(entry, ctx) {
    const stored = lookup(ctx.stored, ctx.areaId, entryKey(entry.key, entry.variant));
    // a player's client does not know the releases of the GM: a stored success of an SL exclusive item can only exist after a release
    const accessGranted = !!ctx.accessGranted || (!!ctx.hidden && entry.access === 'gm' && !!stored);
    const evaluation = ctx.trade?.ok && entry.baseTier ? evaluate({ baseTier: entry.baseTier, craftsmanship: entry.craftsmanship, profile: ctx.trade.profile, modifier: ctx.modifier ?? null, access: entry.access ?? 'regular', accessGranted }) : entry.baseTier ? null : { ok: false, reason: 'no-item-data' };
    const retry = stored && stored.success === false ? canRetry({ attempt: stored, now: ctx.now, visitId: ctx.visitId, routesOpen: ctx.routesOpen }) : null;
    let status = marketStatus({ trade: ctx.trade, evaluation: entry.price > 0 ? evaluation : { ok: false }, entry: stored, retry, released: !!ctx.released && !ctx.rollRequired, authorised: ctx.authorised !== false });
    // without the GM data an item with no result is unchecked, whatever its tier
    if (ctx.hidden && !stored && (status === 'always' || status === 'exotic' || status === 'unavailable' || status === 'authorization' || status === 'approval') && entry.access !== 'none' && !(status === 'approval' && entry.access === 'gm')) status = 'unchecked';
    const price = buyPrice({ listPrice: entry.price, craftsmanship: entry.craftsmanship, factorPercent: ctx.buyFactor ?? 100 });
    return { status, evaluation, chance: evaluation?.chance ?? null, tier: evaluation?.tier ?? entry.baseTier, index: evaluation?.index ?? null, calc: evaluation?.calc ?? null, price: price.ok ? price.unit : null, retry, stored };
}
