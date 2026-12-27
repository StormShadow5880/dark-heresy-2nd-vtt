/**
 * Manufactorum: the catalogue of the tradable compendium items (pure).
 * An entry is built from the INDEX data of an item (no document is loaded): name, type, price, availability, craftsmanship.
 * Tags: a tag list set on the item (flag) wins; otherwise a cautious automatic classification by item type and name. An item that matches nothing
 * simply has no tag (it is then only found by category, subcategory, item or location level modifiers) and shows in the classification report.
 * HOUSE_RULE: the tags are a project convention, not Imperium Maledictum rules.
 */
import { qualityPlan } from './quality-variants.mjs';
import { qualityOf } from './craftsmanship.mjs';
import { baseTierOf, variantKey } from './availability.mjs';
import { indexOfStage } from './stages.mjs';
import { TRADE_TAGS } from './worlds.mjs';

export const TRADABLE_TYPES = Object.freeze(['weapon', 'armour', 'ammunition', 'consumable', 'drug', 'tool', 'cybernetic', 'weaponModification', 'armourModification', 'gear', 'forceField', 'backpack']);
export const isTradable = (type) => TRADABLE_TYPES.includes(type);

/**
 * [tag, name pattern]: an item without any stored tag list gets the tag when its name matches. A pattern matches only at the START of a word
 * (never inside one): "ration" does not hit "Integration", "servo" not "Reservoir", "photo" not "Photon".
 */
const W = (words) => new RegExp(`(?<![a-z])(?:${words})`, 'i');
const NAME_RULES = [
    ['medicine', W('medi-?kit|medicae|stimm|antidote|salve|panacea|bandage|surgical|suture|injector|inhaler|syrinx|narthecium')],
    ['diagnostics', W('auspex|scanner|monitor|diagnos|detector|augur')],
    ['scientificInstruments', W('microscope|chronometer|analy[sz]er|spectro|survey')],
    ['respiratoryProtection', W('respirator|rebreather|breather|gas mask|filter plug|breath')],
    ['protectiveClothing', W('vac-?suit|void suit|hazard|mackintosh|poncho|photo-?visor|enviro|hazmat')],
    ['dataSlates', W('data-?slate')],
    ['informationSystems', W('cogitator|logis|data-?vault|data-?tether')],
    ['stationery', W('quill|ink\\b|parchment|paper|scroll|stylus|writing kit')],
    ['electronics', W('vox|micro-?bead|lumen|glow-?(globe|lamp)|magnoc|pict\\b|pict-|recorder|vid-|photo(?!n)|comm\\b|comm-|auspex|scanner|servo-?skull|hailer')],
    ['simpleTools', W('hammer|wrench|spanner|pliers|toolkit|lock ?pick|crowbar|shovel|grapnel|rope|chisel|saw\\b|axe\\b|pick\\b|combi-?tool|multikey')],
    ['industrialEquipment', W('servo|las-?cutter|lascutter|plasma torch|welder|drill\\b|forge|cutter|rig\\b|loader')],
    ['religious', W('aquila|reliquary|prayer|litany|rosarius|sacred|blessed|psalm|chaplet|purity seal|ecclesiarch|incense|icon\\b|rosary')],
    ['devotionalItems', W('icon\\b|rosary|aquila|chaplet|purity seal|incense|prayer|reliquary')],
    ['forbiddenTechnology', W('xenos|alien|archeotech|digi-|graviton|ghost|eldar|tau\\b|ork\\b|necron|stasis|warp')],
    ['luxury', W('amasec|wine|perfume|cigar|lho|fine |jewel|gilded|noble|silk|brandy')],
    ['food', W('ration|food|nutri|protein|grain|bread|meal|water\\b|wine|amasec|brandy|recaf')],
    ['survival', W('survival|ration|tent|bedroll|filter|flare\\b|canteen|compass|rebreather|rope|grapnel|water\\b|lantern|torch')],
    ['clothing', W('robes?\\b|uniform|cloak\\b|boots|gloves|hat\\b|fatigues|hood\\b|jerkin|tunic')],
    ['spareParts', W('spare|parts|component|replacement')],
];
/** Name rules that make no sense for weapons and ammunition (a Warhammer is no hammer tool, a Quill dart is no pen) */
const NOT_FOR_COMBAT = new Set(['medicine', 'diagnostics', 'scientificInstruments', 'respiratoryProtection', 'protectiveClothing', 'dataSlates', 'informationSystems', 'stationery', 'electronics', 'simpleTools', 'industrialEquipment', 'luxury', 'food', 'survival', 'clothing', 'spareParts']);
const GARMENT = /robes?\b|uniform|fatigues/i;

/**
 * Tags of one item: [{ tag, source: 'item' | 'auto' }] without duplicates; only keys of TRADE_TAGS.
 * Priority: 1. a tag list stored on the item (also an EMPTY list: the item was reviewed and has no tag) - the approved market list is written
 * there when the compendia are built, a manual list in the source wins over it; 2. the structure of the item type; 3. name rules (word start only),
 * and only for an item with no stored list at all. An automatic result never replaces a stored list.
 */
export function classify({ type, name = '', itemTags = null }) {
    if (Array.isArray(itemTags)) return [...new Set(itemTags)].filter((t) => TRADE_TAGS.includes(t)).map((tag) => ({ tag, source: 'item' }));
    const tags = new Set();
    const combat = type === 'weapon' || type === 'ammunition';
    for (const [tag, re] of NAME_RULES) {
        if (!re.test(name)) continue;
        if (combat && NOT_FOR_COMBAT.has(tag)) continue;
        if (type === 'armour' && tag === 'clothing' && !GARMENT.test(name)) continue;
        if (type === 'armour' && tag === 'survival') continue;
        if (type === 'cybernetic' && tag === 'industrialEquipment') continue;
        tags.add(tag);
    }
    if (type === 'tool' || type === 'gear' || type === 'backpack') tags.add('tools');
    if (type === 'consumable') tags.add('consumables');
    if (type === 'drug') {
        tags.add('consumables');
        tags.add('drugs');
    }
    if (type === 'ammunition') tags.add('massProducedGoods');
    if (type === 'cybernetic') {
        tags.add('augmentation');
        tags.add('highTechnology');
    }
    if (type === 'forceField') {
        tags.add('technology');
        tags.add('highTechnology');
    }
    if (type === 'weaponModification') tags.add('technology');
    if (tags.has('simpleTools')) tags.delete('industrialEquipment');
    return [...tags].filter((t) => TRADE_TAGS.includes(t)).map((tag) => ({ tag, source: 'auto' }));
}

/**
 * Access of an item from its market flag: `tradable === false` = a system entry that is no goods ('none'), `access === 'gm'` = needs a release
 * of the GM in addition to its rarity, anything else = the regular market.
 */
export const accessOf = (flag) => (flag?.tradable === false ? 'none' : flag?.access === 'gm' ? 'gm' : 'regular');

/**
 * One catalogue entry from index data.
 * @param raw { uuid, name, type, img, system: { price, availability, craftsmanship, class, type, weight }, flags? }
 * @returns {{ key, uuid, name, type, img, category, subcategory, price, availability, baseTier, baseIndex, access, tradable, craftsmanship, variant, tags, issues[] }}
 */
export function buildEntry(raw, { explicitTier = null, itemTags = null, market = null, hasQualityEffects = false } = {}) {
    const sys = raw.system ?? {};
    const flag = market ?? raw.flags?.['dark-heresy-2nd']?.market ?? {};
    explicitTier ??= flag.availability ?? null;
    itemTags ??= Array.isArray(flag.tags) ? flag.tags : null;
    const access = accessOf(flag);
    const price = Number(sys.price);
    const baseTier = baseTierOf(sys.availability, explicitTier);
    const issues = [];
    if (!(price > 0)) issues.push('no-price');
    if (!baseTier) issues.push('no-availability');
    const tags = classify({ type: raw.type, name: raw.name, itemTags });
    if (!tags.length && !Array.isArray(itemTags)) issues.push('no-tags');
    const plan = qualityPlan({ type: raw.type, craftsmanship: sys.craftsmanship, baseIndex: baseTier ? indexOfStage(baseTier) : null, access, flag, hasQualityEffects });
    return {
        key: raw.uuid,
        uuid: raw.uuid,
        name: raw.name,
        type: raw.type,
        img: raw.img ?? null,
        category: raw.type,
        subcategory: sys.class ?? sys.type ?? null,
        price: price > 0 ? price : 0,
        availability: sys.availability ?? '',
        baseTier,
        baseIndex: baseTier ? indexOfStage(baseTier) : null,
        access,
        tradable: access !== 'none',
        craftsmanship: sys.craftsmanship ?? 'Common',
        variant: variantKey(sys.craftsmanship),
        // quality variants (quality-variants.mjs): the stored quality, the qualities that can be bought, selectable or fixed
        quality: qualityOf(sys.craftsmanship),
        qualities: plan.allowed,
        qualityMode: plan.mode,
        weight: Number(sys.weight) || 0,
        // Heavy (X): only the stored data fields (rules/heavy.mjs), nothing derived
        heavy: Math.max(0, Math.trunc(Number(sys.heavy)) || 0),
        heavyUnpowered: Math.max(0, Math.trunc(Number(sys.heavyUnpowered)) || 0),
        search: [...(raw.flags?.['dark-heresy-2nd']?.im?.search ?? [])].join(' '),
        tags: tags.map((t) => t.tag),
        tagSource: tags[0]?.source ?? null,
        issues,
    };
}

/** An item can be bought only with a price and an availability (the catalogue still lists it, marked) */
export const isBuyable = (entry) => entry.price > 0 && !!entry.baseTier && entry.access !== 'none';

/**
 * Filters and sorts the catalogue.
 * filter: { text, category, subcategory, tag, tier, minPrice, maxPrice, buyableOnly, ids (Set of keys, e.g. found items) }
 * sort: 'name' | 'price' | 'priceDesc' | 'tier'; returns { rows, total, page, pages }
 */
export function searchCatalog(entries, filter = {}, { sort = 'name', page = 1, perPage = 50 } = {}) {
    const text = String(filter.text ?? '').trim().toLowerCase();
    let rows = entries.filter((e) => {
        if (e.access === 'none') return false; // system entries (Improvised, Unarmed) are never listed
        if (filter.buyableOnly && !isBuyable(e)) return false;
        if (filter.category && e.category !== filter.category) return false;
        if (filter.subcategory && e.subcategory !== filter.subcategory) return false;
        if (filter.tag && !e.tags.includes(filter.tag)) return false;
        if (filter.tier && e.baseTier !== filter.tier) return false;
        if (filter.minPrice != null && e.price < filter.minPrice) return false;
        if (filter.maxPrice != null && e.price > filter.maxPrice) return false;
        if (filter.ids && !filter.ids.has(e.key)) return false;
        if (text && !`${e.name} ${e.search ?? ''} ${e.tags.join(' ')} ${e.subcategory ?? ''}`.toLowerCase().includes(text)) return false;
        return true;
    });
    const by = { name: (a, b) => a.name.localeCompare(b.name), price: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price, tier: (a, b) => (a.baseIndex ?? 99) - (b.baseIndex ?? 99) };
    rows = [...rows].sort((a, b) => (by[sort] ?? by.name)(a, b) || a.name.localeCompare(b.name));
    const pages = Math.max(1, Math.ceil(rows.length / perPage));
    const p = Math.min(Math.max(1, page), pages);
    return { rows: rows.slice((p - 1) * perPage, p * perPage), total: rows.length, page: p, pages };
}

/** Distinct values for the filter lists */
export const facets = (entries) => ({
    categories: [...new Set(entries.map((e) => e.category))].sort(),
    subcategories: [...new Set(entries.map((e) => e.subcategory).filter(Boolean))].sort(),
    tags: TRADE_TAGS.filter((t) => entries.some((e) => e.tags.includes(t))),
});

/** The report data: counts of entries without price / availability / tags */
export function catalogIssues(entries) {
    const by = (code) => entries.filter((e) => e.issues.includes(code));
    return { total: entries.length, noPrice: by('no-price'), noAvailability: by('no-availability'), noTags: by('no-tags') };
}
