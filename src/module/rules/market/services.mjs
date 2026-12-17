/**
 * Manufactorum: services (pure). A service is a transaction: Solar leave the account, nothing enters the inventory, nothing is stocked or sold.
 * Modes (flag `priceMode` of the MRG package): fixed = the table price is charged automatically, quote = the GM names the price,
 * blocked = never bookable (the table says N/A). Unknown or missing prices are NEVER treated as free.
 */
import { mrgOf } from './mrg.mjs';

export const MODES = Object.freeze(['fixed', 'quote', 'blocked']);

/** World named in a service -> world type keys of a location (worlds.mjs) where it is offered. Exact names only; no guessing. */
export const SERVICE_WORLDS = Object.freeze({
    'Agri World': ['agrarian'],
    'Death World': ['death'],
    'Feral World': ['primitive'],
    'Feudal World': ['feudal'],
    'Forge World': ['forge'],
    'Hive World': ['hive'],
    'Shrine World': ['shrine'],
});

/** The service as the rules read it, or null when the item is no valid MRG service */
export function serviceOf(raw) {
    const m = mrgOf(raw);
    if (!m?.externalId || !MODES.includes(m.priceMode)) return null;
    const price = Number(m.priceSolar);
    return {
        id: m.externalId,
        name: raw.name,
        category: m.category ?? '',
        service: m.service ?? '',
        quality: m.qualityOrUnit ?? '',
        mode: m.priceMode,
        price: m.priceMode === 'fixed' && Number.isSafeInteger(price) && price > 0 ? price : null,
        priceText: m.priceText ?? '',
        world: m.world || '',
        page: m.sourcePage ?? null,
        details: m.details ?? '',
    };
}

/** Is the service offered at this location? `worldType` = key of the location; a service without a world is offered everywhere */
export function worldFits(service, worldType) {
    if (!service.world) return true;
    const allowed = SERVICE_WORLDS[service.world];
    return !!allowed && !!worldType && allowed.includes(worldType);
}

/**
 * The booking plan of one service.
 * @param service result of serviceOf
 * @param ctx { tradeOk, buyEnabled, worldType, isGM, quote (Solar named by the GM), balance }
 * @returns { ok, reason?, price? } reason: 'invalid' | 'blocked' | 'no-trade' | 'trade-off' | 'world' | 'gm-only' | 'quote' | 'price' | 'funds'
 */
export function planService(service, { tradeOk, buyEnabled = true, worldType = null, isGM = false, quote = null, balance = 0 }) {
    if (!service) return { ok: false, reason: 'invalid' };
    if (service.mode === 'blocked') return { ok: false, reason: 'blocked' };
    if (!tradeOk) return { ok: false, reason: 'no-trade' };
    if (buyEnabled === false) return { ok: false, reason: 'trade-off' };
    if (!worldFits(service, worldType)) return { ok: false, reason: 'world' };
    let price;
    if (service.mode === 'quote') {
        if (!isGM) return { ok: false, reason: 'gm-only' };
        const q = Number(quote);
        if (!Number.isSafeInteger(q) || q < 1) return { ok: false, reason: 'quote' };
        price = q;
    } else {
        price = service.price;
        if (!Number.isSafeInteger(price) || price < 1) return { ok: false, reason: 'price' };
    }
    if (price > Number(balance)) return { ok: false, reason: 'funds', price };
    return { ok: true, price };
}
