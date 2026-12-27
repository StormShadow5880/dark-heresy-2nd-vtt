/**
 * Craftsmanship (quality) of the Manufactorum: ONE central definition (pure). Nothing else keeps a copy of these numbers.
 *
 * House rule of the table (price factor and availability shift are Dark Maledictum rules, not the book):
 *   Poor   x 1/2 (rounded up)  availability -1 stage   requisition +10
 *   Common x 1                 0                       0
 *   Good   x 2                 +2 stages               -20
 *   Best   x 5                 +3 stages               -30
 * The requisition modifiers are the book values (DH2 core rulebook table 5-2, p. 141). A positive shift means a rarer market stage.
 * The price factor is a rational number (mul / div), so x 5 and x 1/2 are exact; a fraction is rounded UP to whole Solar.
 */
export const QUALITIES = Object.freeze(['poor', 'common', 'good', 'best']);

export const CRAFT = Object.freeze({
    poor: Object.freeze({ mul: 1, div: 2, shift: -1, requisition: 10 }),
    common: Object.freeze({ mul: 1, div: 1, shift: 0, requisition: 0 }),
    good: Object.freeze({ mul: 2, div: 1, shift: 2, requisition: -20 }),
    best: Object.freeze({ mul: 5, div: 1, shift: 3, requisition: -30 }),
});

/** A stored craftsmanship text in any spelling as a key; anything unknown (or empty) is Common */
export const qualityOf = (text) => {
    const key = String(text ?? '').trim().toLowerCase();
    return key in CRAFT ? key : 'common';
};
export const isQuality = (text) => QUALITIES.includes(String(text ?? '').trim().toLowerCase());
/** The text of the item field `system.craftsmanship` ('Poor' | 'Common' | 'Good' | 'Best') */
export const qualityText = (key) => (isQuality(key) ? key[0].toUpperCase() + key.slice(1).toLowerCase() : 'Common');

export const craftOf = (text) => ({ key: qualityOf(text), ...CRAFT[qualityOf(text)] });
export const availabilityShift = (text) => craftOf(text).shift;
export const requisitionModifier = (text) => craftOf(text).requisition;

/** The list price after the quality: a whole number of Solar, a fraction is rounded up */
export function priceAfterQuality(listPrice, text) {
    const { mul, div } = craftOf(text);
    return Math.floor((Number(listPrice) * mul + div - 1) / div);
}
