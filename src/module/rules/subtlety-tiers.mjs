/**
 * Table 8-3 (Core Rulebook p. 125): the levels of the warband's Subtlety. The ranges are the ten bands 01-10 ... 91-100 (a value of 0 counts as the first band).
 * ATTENTION: the names and the descriptions of the table were NOT in the order that asked for this table; the fields are EMPTY on purpose and must be
 * filled from the book (nothing here is invented). `TIERS_COMPLETE` stays false until then and the panel says so.
 */
export const TIERS = Object.freeze(
    Array.from({ length: 10 }, (_, i) => Object.freeze({ from: i * 10 + 1, to: (i + 1) * 10, name: '', text: '' })),
);

export const TIERS_COMPLETE = TIERS.every((t) => t.name && t.text);
