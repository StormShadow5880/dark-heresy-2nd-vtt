/**
 * Manufactorum: world types, location kinds and the specialisation templates (pure data + small helpers).
 * `origin` says where an assignment comes from: RAW = named in the core book, HOUSE_RULE = ours (see the order of the project).
 * The world NAMES of the second table are attested in the core book (pages in `pages`), their market profile is a house rule.
 */
import { ORIGIN, NO_TRADE } from './profiles.mjs';

const w = (key, profile, origin, pages = []) => ({ key, profile, origin, pages });

export const WORLD_TYPES = Object.freeze([
    // official assignment (p. 119)
    w('primitive', 'primitive', ORIGIN.RAW),
    w('feudal', 'feudal', ORIGIN.RAW),
    w('agrarian', 'agrarian', ORIGIN.RAW),
    w('shrine', 'shrine', ORIGIN.RAW),
    w('hive', 'hive', ORIGIN.RAW),
    w('forge', 'forge', ORIGIN.RAW),
    // names attested in the core book, profile = house rule
    w('administratum', 'hive', ORIGIN.HOUSE_RULE, [241]),
    w('mining', 'agrarian', ORIGIN.HOUSE_RULE, [276, 279]),
    w('developing', 'feudal', ORIGIN.HOUSE_RULE, [285]),
    w('forgeMoon', 'forge', ORIGIN.HOUSE_RULE, [240]),
    w('frontier', 'feudal', ORIGIN.HOUSE_RULE, [303, 339]),
    w('industrial', 'hive', ORIGIN.HOUSE_RULE, [249, 295]),
    w('production', 'hive', ORIGIN.HOUSE_RULE, [135, 296]),
    w('recruitment', 'feudal', ORIGIN.HOUSE_RULE, [278]),
    w('knight', 'feudal', ORIGIN.HOUSE_RULE, [119, 277]),
    w('penal', 'primitive', ORIGIN.HOUSE_RULE, [288]),
    w('death', 'primitive', ORIGIN.HOUSE_RULE, [77, 153, 218, 286]),
    w('dead', NO_TRADE, ORIGIN.HOUSE_RULE, [280]),
    w('crypt', NO_TRADE, ORIGIN.HOUSE_RULE, [294]),
    // additional types of Dark Maledictum (house rule)
    w('fortress', 'hive', ORIGIN.HOUSE_RULE),
    w('garrison', 'shrine', ORIGIN.HOUSE_RULE),
    w('prison', 'primitive', ORIGIN.HOUSE_RULE),
    w('cemetery', 'feudal', ORIGIN.HOUSE_RULE),
    w('garden', 'agrarian', ORIGIN.HOUSE_RULE),
    w('paradise', 'hive', ORIGIN.HOUSE_RULE),
    w('trade', 'forge', ORIGIN.HOUSE_RULE),
    w('capital', 'forge', ORIGIN.HOUSE_RULE),
    w('research', 'shrine', ORIGIN.HOUSE_RULE),
    w('colony', 'feudal', ORIGIN.HOUSE_RULE),
    w('war', 'feudal', ORIGIN.HOUSE_RULE),
    w('devastated', 'primitive', ORIGIN.HOUSE_RULE),
    w('quarantine', NO_TRADE, ORIGIN.HOUSE_RULE),
    w('daemon', NO_TRADE, ORIGIN.HOUSE_RULE),
    w('xenos', NO_TRADE, ORIGIN.HOUSE_RULE),
    w('unexplored', NO_TRADE, ORIGIN.HOUSE_RULE),
    // the GM chooses; trade stays closed until a valid profile is set
    w('custom', null, ORIGIN.CUSTOM),
]);

export const worldType = (key) => WORLD_TYPES.find((t) => t.key === key) ?? null;

/**
 * Kinds of location. `profile`: a fixed profile; 'reference' = taken from the reference world (RAW, p. 119); 'manual' = the GM picks one;
 * `needsReference`: the location is useless without a valid reference world.
 */
const k = (key, profile, origin, extra = {}) => ({ key, profile, origin, needsReference: profile === 'reference', ...extra });
export const LOCATION_KINDS = Object.freeze([
    k('planet', 'world', ORIGIN.RAW), // the profile of the world type
    k('orbitShip', 'reference', ORIGIN.RAW),
    k('tradeShip', 'reference', ORIGIN.RAW),
    k('station', 'reference', ORIGIN.RAW),
    k('warship', 'shrine', ORIGIN.HOUSE_RULE),
    k('freeTrader', 'hive', ORIGIN.HOUSE_RULE),
    k('explorator', 'shrine', ORIGIN.HOUSE_RULE),
    k('tradePort', 'hive', ORIGIN.HOUSE_RULE),
    k('mechanicusStation', 'forge', ORIGIN.HOUSE_RULE),
    k('spaceHulk', NO_TRADE, ORIGIN.HOUSE_RULE),
    k('derelict', NO_TRADE, ORIGIN.HOUSE_RULE),
    k('otherVessel', 'manual', ORIGIN.HOUSE_RULE),
]);
export const locationKind = (key) => LOCATION_KINDS.find((x) => x.key === key) ?? null;

/**
 * Specialisation templates (house rules): what a world type makes one step easier / harder. The keys are trade tags (see tags.mjs).
 * They are only a proposal: the GM decides per location whether to take them over. They do not depend on the market profile.
 */
export const SPECIALISATIONS = Object.freeze({
    agrarian: { easier: ['food', 'simpleTools'], harder: ['augmentation', 'highTechnology'] },
    mining: { easier: ['tools', 'respiratoryProtection', 'industrialEquipment'], harder: ['luxury'] },
    forge: { easier: ['technology', 'augmentation', 'spareParts'], harder: ['luxury'] },
    shrine: { easier: ['religious', 'devotionalItems'], harder: ['forbiddenTechnology'] },
    hive: { easier: ['consumables', 'clothing'], harder: [] },
    death: { easier: ['survival', 'protectiveClothing'], harder: ['electronics', 'luxury'] },
    administratum: { easier: ['dataSlates', 'stationery', 'informationSystems'], harder: ['industrialEquipment'] },
    paradise: { easier: ['luxury', 'clothing', 'services'], harder: ['industrialEquipment'] },
    research: { easier: ['diagnostics', 'scientificInstruments'], harder: ['massProducedGoods'] },
    frontier: { easier: ['survival', 'tools'], harder: ['augmentation', 'highTechnology'] },
});

/** The trade tags (language independent keys, list confirmed by the table); items may carry several */
export const TRADE_TAGS = Object.freeze([
    'food', 'tools', 'simpleTools', 'industrialEquipment', 'respiratoryProtection', 'augmentation', 'highTechnology', 'technology', 'spareParts',
    'luxury', 'religious', 'devotionalItems', 'forbiddenTechnology', 'consumables', 'clothing', 'survival', 'protectiveClothing', 'electronics',
    'informationSystems', 'dataSlates', 'stationery', 'medicine', 'drugs', 'diagnostics', 'scientificInstruments', 'services', 'massProducedGoods',
]);
