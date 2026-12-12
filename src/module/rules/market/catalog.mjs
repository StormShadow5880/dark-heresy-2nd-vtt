/**
 * Manufactorum: the catalogue of the tradable compendium items (pure).
 * An entry is built from the INDEX data of an item (no document is loaded): name, type, price, availability, craftsmanship.
 * Tags: a tag list set on the item (flag) wins; otherwise a cautious automatic classification by item type and name. An item that matches nothing
 * simply has no tag (it is then only found by category, subcategory, item or location level modifiers) and shows in the classification report.
 * HOUSE_RULE: the tags are a project convention, not Imperium Maledictum rules.
 */
import { baseTierOf, variantKey } from './availability.mjs';
import { TRADE_TAGS } from './worlds.mjs';

export const TRADABLE_TYPES = Object.freeze(['weapon', 'armour', 'ammunition', 'consumable', 'drug', 'tool', 'cybernetic', 'weaponModification', 'gear', 'forceField']);
export const isTradable = (type) => TRADABLE_TYPES.includes(type);

/** [tag, name pattern]: an item gets the tag when its name matches */
const NAME_RULES = [
    ['medicine', /medi|stimm|heal|antidote|salve|panacea|bandage|surgical|suture|injector|syrinx|narthecium/],
    ['diagnostics', /auspex|scanner|monitor|diagnos|reader|detector|augur/],
    ['scientificInstruments', /microscope|chronometer|analy[sz]er|spectro|survey|chem/],
    ['respiratoryProtection', /respirator|rebreather|breather|gas mask|filter plug|breath/],
    ['protectiveClothing', /vac-?suit|environment|void suit|hazard|mackintosh|poncho|photo-?visor|enviro|hazmat/],
    ['dataSlates', /data-?slate|dataslate|slate/],
    ['informationSystems', /cogitator|logis|data-?vault|data-?tether|data tether/],
    ['stationery', /quill|\bink\b|parchment|paper|scroll|stylus/],
    ['electronics', /vox|micro-?bead|lumen|glow-?(globe|lamp)|magnoc|pict|recorder|vid-|photo|comm|auspex|scanner|servo-?skull/],
    ['simpleTools', /hammer|wrench|spanner|pliers|toolkit|lock ?pick|crowbar|shovel|grapnel|rope|chisel|saw\b|\baxe\b|pick\b/],
    ['industrialEquipment', /servo|las-?cutter|plasma torch|welder|\bdrill\b|forge|cutter|rig\b|loader/],
    ['religious', /aquila|reliquary|prayer|litany|rosarius|sacred|blessed|psalm|chaplet|purity seal|ecclesiarch|incense|\bicon\b|rosary/],
    ['devotionalItems', /\bicon\b|rosary|aquila|chaplet|purity seal|incense|prayer|reliquary/],
    ['forbiddenTechnology', /xenos|alien|archeotech|digi-|graviton|ghost|eldar|\btau\b|ork|necron|stasis|warp/],
    ['luxury', /amasec|wine|perfume|cigar|lho|fine |jewel|gilded|noble|silk|brandy|obscura/],
    ['food', /ration|food|nutri|protein|grain|bread|meal|\bwater\b|wine|amasec|brandy/],
    ['survival', /survival|ration|tent|bedroll|filter|flare|canteen|compass|rebreather|rope|grapnel|\bwater\b|lantern|torch/],
    ['clothing', /cloth|robe|uniform|\bcloak\b|boots|gloves|\bcoat\b|\bhat\b|fatigues|hood|jerkin|tunic|\bsuit\b/],
    ['spareParts', /spare|parts|component|ammo ?belt|replacement/],
];

/** Tags of one item: [{ tag, source: 'item' | 'auto' }] without duplicates; only keys of TRADE_TAGS */
export function classify({ type, name = '', itemTags = null }) {
    if (Array.isArray(itemTags)) return [...new Set(itemTags)].filter((t) => TRADE_TAGS.includes(t)).map((tag) => ({ tag, source: 'item' }));
    const n = String(name).toLowerCase();
    const tags = new Set();
    for (const [tag, re] of NAME_RULES) if (re.test(n)) tags.add(tag);
    if (type === 'tool' || type === 'gear') tags.add('tools');
    if (type === 'consumable') tags.add('consumables');
    if (type === 'drug') {
        tags.add('consumables');
        tags.add('medicine');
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
    return [...tags].map((tag) => ({ tag, source: 'auto' }));
}

/**
 * One catalogue entry from index data.
 * @param raw { uuid, name, type, img, system: { price, availability, craftsmanship, class, type, weight }, flags? }
 * @returns {{ key, uuid, name, type, img, category, subcategory, price, availability, baseTier, craftsmanship, variant, tags, issues[] }}
 */
export function buildEntry(raw, { explicitTier = null, itemTags = null } = {}) {
    const sys = raw.system ?? {};
    const price = Number(sys.price);
    const baseTier = baseTierOf(sys.availability, explicitTier);
    const issues = [];
    if (!(price > 0)) issues.push('no-price');
    if (!baseTier) issues.push('no-availability');
    const tags = classify({ type: raw.type, name: raw.name, itemTags });
    if (!tags.length) issues.push('no-tags');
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
        craftsmanship: sys.craftsmanship ?? 'Common',
        variant: variantKey(sys.craftsmanship),
        weight: Number(sys.weight) || 0,
        tags: tags.map((t) => t.tag),
        tagSource: tags[0]?.source ?? null,
        issues,
    };
}

/** An item can be bought only with a price and an availability (the catalogue still lists it, marked) */
export const isBuyable = (entry) => entry.price > 0 && !!entry.baseTier;

/**
 * Filters and sorts the catalogue.
 * filter: { text, category, subcategory, tag, tier, minPrice, maxPrice, buyableOnly, ids (Set of keys, e.g. found items) }
 * sort: 'name' | 'price' | 'priceDesc' | 'tier'; returns { rows, total, page, pages }
 */
export function searchCatalog(entries, filter = {}, { sort = 'name', page = 1, perPage = 50 } = {}) {
    const text = String(filter.text ?? '').trim().toLowerCase();
    const rank = { widespread: 0, scarce: 1, rare: 2, exotic: 3 };
    let rows = entries.filter((e) => {
        if (filter.buyableOnly && !isBuyable(e)) return false;
        if (filter.category && e.category !== filter.category) return false;
        if (filter.subcategory && e.subcategory !== filter.subcategory) return false;
        if (filter.tag && !e.tags.includes(filter.tag)) return false;
        if (filter.tier && e.baseTier !== filter.tier) return false;
        if (filter.minPrice != null && e.price < filter.minPrice) return false;
        if (filter.maxPrice != null && e.price > filter.maxPrice) return false;
        if (filter.ids && !filter.ids.has(e.key)) return false;
        if (text && !`${e.name} ${e.tags.join(' ')} ${e.subcategory ?? ''}`.toLowerCase().includes(text)) return false;
        return true;
    });
    const by = { name: (a, b) => a.name.localeCompare(b.name), price: (a, b) => a.price - b.price, priceDesc: (a, b) => b.price - a.price, tier: (a, b) => (rank[a.baseTier] ?? 9) - (rank[b.baseTier] ?? 9) };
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
