/**
 * Imperium Maledictum "Tools and Equipment" (core rulebook pp. 143-151), pure helpers for the build and the tests.
 * Data: src/data/im-equipment.yml. Compendium descriptions are English: new items get the English fluff and rule (fluffEn / ruleEn, the German drafts
 * fluff / rule stay in the data file); an existing item keeps its DH2 description unchanged (the DH2 profile is the standard, the IM profile is data only).
 * The structured values are written to `flags.dark-heresy-2nd.im` (page, IM availability, ENC, German name, search terms).
 */
export const FLAG_KEY = 'im';

/** The structured IM data of an item (stored as a flag; ENC is the IM encumbrance and is NOT kilograms) */
export function imFlag(entry) {
    return {
        n: entry.n,
        page: entry.page,
        price: entry.price ?? null,
        availability: entry.availability ?? null,
        enc: entry.enc ?? null,
        nameDe: entry.nameDe,
        search: [entry.nameDe, ...(entry.search ?? [])],
        profile: entry.new ? 'IM' : 'DH2',
        ...(entry.accessory ? { accessory: entry.accessory } : {}),
    };
}

const label = (entry) => (entry.ruleKind === 'Quellenlage' ? 'Source status' : 'Rule');

/** Description text of a NEW item: English fluff, then the rule as a separate section (the German drafts stay in the data file only) */
export function newDescription(entry) {
    return `${entry.fluffEn}\n\n${label(entry)} (Imperium Maledictum, p. ${String(entry.page).replace(/–/g, '-')}): ${entry.ruleEn}`;
}

/**
 * Applies the IM data to a pack document (mutates and returns it). `isNew`: the document was created for this entry.
 * Never touches price, availability, weight or `system.source` of an existing item.
 */
export function applyIm(doc, entry, isNew) {
    doc.system = doc.system ?? {};
    const flags = (doc.flags = doc.flags ?? {});
    const own = (flags['dark-heresy-2nd'] = flags['dark-heresy-2nd'] ?? {});
    own[FLAG_KEY] = imFlag(entry);
    if (isNew) {
        doc.system.description = newDescription(entry);
        doc.system.source = `Imperium Maledictum, p. ${String(entry.page).replace(/–/g, '-')}`;
        doc.system.origin = 'IM';
    }
    // an existing item keeps its own (English) description: the Imperium Maledictum profile is only data (flag), never text in the compendium
    return doc;
}
