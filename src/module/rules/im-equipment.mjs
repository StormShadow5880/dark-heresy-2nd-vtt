/**
 * Imperium Maledictum "Tools and Equipment" (core rulebook pp. 143-151), pure helpers for the build and the tests.
 * Data: src/data/im-equipment.yml. New items get the German fluff and rule as their description; an existing item keeps its DH2 description and
 * gets a separate, labelled IM section (the DH2 profile stays the standard; the IM rule is shown as the alternative and is never applied in addition).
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

const label = (entry) => (entry.ruleKind === 'Quellenlage' ? 'Quellenlage' : 'Regel');

/** Description text of a NEW item: fluff, then the rule as a separate section */
export function newDescription(entry) {
    return `${entry.fluff}\n\n${label(entry)} (Imperium Maledictum, S. ${entry.page}): ${entry.rule}`;
}

/** The IM section that is added to the description of an EXISTING item */
export function alternativeSection(entry) {
    const price = entry.price != null ? ` · ${entry.price} Solar` : '';
    const enc = entry.enc != null ? ` · ENC ${entry.enc}` : '';
    return `Imperium Maledictum, S. ${entry.page}${price}${entry.availability ? ` · ${entry.availability}` : ''}${enc}\nAlternativprofil (Hinweis, wird nicht zusätzlich angewendet; es gilt das Profil oben, solange die SL das IM-Profil nicht wählt).\n${entry.fluff}\n${label(entry)}: ${entry.rule}`;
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
    const marker = 'Imperium Maledictum, S.';
    const text = String(doc.system.description ?? '');
    if (isNew) {
        doc.system.description = newDescription(entry);
        doc.system.source = `Imperium Maledictum, p. ${String(entry.page).replace(/–/g, '-')}`;
        doc.system.origin = 'IM';
    } else if (!text.includes(marker)) {
        doc.system.description = `${text}${text ? '\n\n' : ''}${alternativeSection(entry)}`;
    }
    return doc;
}
