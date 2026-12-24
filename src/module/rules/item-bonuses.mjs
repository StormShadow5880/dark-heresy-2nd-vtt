/**
 * Passive bonuses of equipment (Imperium Maledictum, pp. 143-151) as optional modifiers on the test (pure).
 * DH2 has no equipment effect on degrees of success on ordinary tests (only single talents and traits add degrees), so an IM "+n EG" becomes a
 * modifier of +10 per degree on the target number, like the +10 of the DH2 equipment (Medi-kit). The DH2 skill list has no Fortitude or Discipline:
 * the IM tests are mapped to the characteristic test that DH2 uses for the same thing (Fortitude -> Toughness, Discipline (Fear) -> Willpower),
 * Stealth is the same skill. Every bonus is chosen in the roll dialog (the conditions need a human judgement), never applied silently.
 * Psy Focus (IM +1 EG Psychic Mastery vs DH2 +10 Focus Power), the gas mask and the photo visor need advantage/disadvantage or an automatic
 * success and are not part of this module.
 */
/** House conversion of the project: one IM degree (EG) is a +10 modifier on the target number (as the +10 of the DH2 equipment) */
export const DEGREE_MODIFIER = 10;

export const ITEM_BONUSES = Object.freeze([
    { id: 'filtration-plugs', item: 'Filtration Plugs', degrees: 2, test: { char: 'toughness' }, condition: 'Nur gegen schädliche Gase, die Filter wirken beim Atmen durch die Nase. Kein Schutz vor Sauerstoffmangel.', page: 144 },
    { id: 'cameleoline-cloak', item: 'Cameleoline Cloak', degrees: 2, test: { skill: 'stealth' }, condition: 'Nur wenn du dich in deinem Zug nicht bewegt hast. Bewegung oder ein lautes Geräusch beendet den Effekt.', page: 143 },
    { id: 'holy-icon', item: 'Holy Icon', degrees: 1, test: { char: 'willpower' }, condition: 'Nur Furchtproben und nur mit Freigabe der SL (ausreichender Glaube).', page: 148 },
    // kind 'auto': no modifier, the test succeeds without degrees; kind 'note': only a line for the GM (the system has no disadvantage)
    { id: 'gas-mask', item: 'Respirator/Gas Mask', kind: 'auto', degrees: 0, test: { char: 'toughness' }, condition: 'Nur Widerstandsproben gegen luftgetragene Krankheitserreger. Keine pauschale Immunität gegen Gifte.', page: 144, note: 'automatic success against airborne pathogens (no degrees)' },
    { id: 'gas-mask-sight', item: 'Respirator/Gas Mask', kind: 'note', degrees: 0, test: { skill: 'awareness' }, condition: 'Getragen: Nachteil auf Awareness (Sight). Die SL wendet ihn an.', page: 144, note: 'disadvantage on Awareness (Sight), the GM applies it' },
]);

const norm = (s) => String(s ?? '').trim().toLowerCase();

/** The bonuses the character can choose for this test: the item is owned and the test fits. `itemNames`: names of the owned items */
export function applicableItemBonuses(itemNames = [], { skillKey = null, charKey = null } = {}) {
    const owned = new Set(itemNames.map(norm));
    return ITEM_BONUSES.filter((b) => owned.has(norm(b.item)) && ((b.test.skill && b.test.skill === skillKey) || (b.test.char && !skillKey && b.test.char === charKey)));
}

/** The modifiers of the chosen bonuses: { "Item (IM +2 EG)": +20 }. Each bonus counts once; unknown ids are ignored. */
export function itemBonusModifiers(chosen = [], available = ITEM_BONUSES) {
    const out = {};
    for (const id of new Set(chosen)) {
        const b = available.find((x) => x.id === id);
        if (b && !b.kind && b.modifier !== undefined) out[b.item] = (out[b.item] ?? 0) + b.modifier; // bonus written as data on the item (rules/item-effects.mjs)
        else if (b && !b.kind) out[`${b.item} (IM +${b.degrees} EG)`] = b.degrees * DEGREE_MODIFIER;
    }
    return out;
}

/** The gas mask: a chosen automatic success (no degrees invented) */
export function autoSuccess(chosen = [], available = ITEM_BONUSES) {
    const b = available.find((x) => x.kind === 'auto' && chosen.includes(x.id));
    return b ? { applies: true, note: `${b.item}: ${b.note}` } : { applies: false, note: '' };
}

/** Notes for the card from chosen 'note' entries */
export const itemNotes = (chosen = [], available = ITEM_BONUSES) => available.filter((x) => x.kind === 'note' && chosen.includes(x.id)).map((x) => `${x.item}: ${x.note}`);

/** Psy Focus (IM +1 EG Psychic Mastery = +10 after the house conversion, DH2 +10 Focus Power): both are the same +10, the DH2 "Has Focus" box carries it and one box means at most one focus */
export const ownsPsyFocus = (itemNames = []) => itemNames.some((n) => norm(n) === 'psy focus');
