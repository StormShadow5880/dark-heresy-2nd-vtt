/**
 * Availability audit (Phase 1b): a stricter trade-tag classifier, AUDIT ONLY (the productive one is src/module/rules/market/catalog.mjs classify()).
 * Differences to the productive version, each one aimed at a false hit found in the audit:
 *   1. a rule matches at the START of a word (never inside one): "ration" no longer matches "Integration", "servo" not "Reservoir", "photo" not "Photon";
 *   2. weapons and ammunition get no tool/clothing/stationery/food/medicine tags from their NAME (a "Warhammer" is not a hammer tool, a "Quill" dart is no pen);
 *   3. armour gets no clothing tag except real garments (robes, uniforms);
 *   4. the description is read as a second witness for drugs and consumables: a drug is tagged `medicine` only if its text speaks of healing/medicae use.
 * Pure; no Foundry.
 */
import { TRADE_TAGS } from '../../src/module/rules/market/worlds.mjs';

const W = (words) => new RegExp(`(?<![a-z])(?:${words})`, 'i'); // start of a word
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

const GATED_FOR_COMBAT = new Set(['medicine', 'diagnostics', 'scientificInstruments', 'respiratoryProtection', 'protectiveClothing', 'dataSlates', 'informationSystems', 'stationery', 'electronics', 'simpleTools', 'industrialEquipment', 'luxury', 'food', 'survival', 'clothing', 'spareParts']);
const GARMENT = /robes?\b|uniform|fatigues/i;
const HEALING_TEXT = /\b(heal|wound|medicae|treat|cure|antidote|toxin|poison|disease|recover|stabili[sz]e|first aid)/i;

/** @returns string[] trade tags */
export function classifyStrict({ type, name = '', description = '' }) {
    const tags = new Set();
    const combat = type === 'weapon' || type === 'ammunition';
    for (const [tag, re] of NAME_RULES) {
        if (!re.test(name)) continue;
        if (combat && GATED_FOR_COMBAT.has(tag)) continue;
        if (type === 'armour' && tag === 'clothing' && !GARMENT.test(name)) continue;
        if (type === 'armour' && tag === 'survival') continue;
        if (type === 'cybernetic' && tag === 'industrialEquipment') continue;
        tags.add(tag);
    }
    if (type === 'tool' || type === 'gear') tags.add('tools');
    if (type === 'consumable') tags.add('consumables');
    if (type === 'drug') {
        tags.add('consumables');
        if (HEALING_TEXT.test(description) && !/narcotic|hallucin|dream-like|frenzy|psy rating/i.test(description)) tags.add('medicine');
        if (tags.has('medicine') && /narcotic|hallucin|dream-like|frenzy/i.test(description)) tags.delete('medicine');
    }
    if (type === 'ammunition') tags.add('massProducedGoods');
    if (type === 'cybernetic') { tags.add('augmentation'); tags.add('highTechnology'); }
    if (type === 'forceField') { tags.add('technology'); tags.add('highTechnology'); }
    if (type === 'weaponModification') tags.add('technology');
    if (tags.has('simpleTools')) tags.delete('industrialEquipment');
    return [...tags].filter((t) => TRADE_TAGS.includes(t));
}
