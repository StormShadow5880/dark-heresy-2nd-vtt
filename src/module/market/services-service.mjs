/**
 * Manufactorum: the list of the MRG services and the curios (read from the system compendia, cached). Services and curios are no goods:
 * the shop catalogue (catalog-service.mjs) skips these packs.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { MRG_PACKS } from '../rules/market/mrg.mjs';
import { serviceOf } from '../rules/market/services.mjs';
import { curioIndex } from '../rules/market/curios.mjs';

const M = `flags.${SYSTEM_ID}.mrg`;
const SERVICE_FIELDS = ['externalId', 'category', 'service', 'qualityOrUnit', 'priceMode', 'priceSolar', 'priceText', 'world', 'sourcePage', 'details', 'testIM', 'outcomeIM'].map((k) => `${M}.${k}`);
let services = null;
let curios = null;

const packOf = (name) => game.packs.get(`${SYSTEM_ID}.${name}`);

/** [{ key (uuid), ...serviceOf, test, outcome }] sorted by category, service, quality */
export async function serviceList() {
    if (services) return services;
    const pack = packOf(MRG_PACKS.services);
    const index = pack ? await pack.getIndex({ fields: SERVICE_FIELDS }) : [];
    services = [...index]
        .map((row) => {
            const s = serviceOf(row);
            const m = row.flags?.[SYSTEM_ID]?.mrg ?? {};
            return s ? { key: row.uuid ?? `Compendium.${pack.collection}.Item.${row._id}`, ...s, test: m.testIM ?? '', outcome: m.outcomeIM ?? '' } : null;
        })
        .filter(Boolean)
        .sort((a, b) => a.category.localeCompare(b.category) || a.service.localeCompare(b.service) || a.id.localeCompare(b.id));
    return services;
}

/** Map number 1..100 -> { key (uuid), name } of the curios, or null when the compendium is incomplete */
export async function curioList() {
    if (curios) return curios;
    const pack = packOf(MRG_PACKS.curios);
    const index = pack ? await pack.getIndex({ fields: [`${M}.d100`] }) : [];
    const rows = [...index].map((r) => ({ ...r, uuid: r.uuid ?? `Compendium.${pack.collection}.Item.${r._id}` }));
    const map = curioIndex(rows);
    curios = map ? new Map([...map].map(([n, r]) => [n, { key: r.uuid, name: r.name, d100: n }])) : null;
    return curios;
}
export const invalidateServices = () => {
    services = null;
    curios = null;
};
