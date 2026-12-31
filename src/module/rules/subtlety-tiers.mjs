/**
 * Table 8-3, the Subtlety track (Core Rulebook p. 271): the special level 0 (the Inquisition revealed, an addition of this system) and the ten
 * bands 01-10 ... 91-100. Names and descriptions are in the language files under `DH2.Subtlety.Tier<key>.Name / .Text`; this file has only the bands.
 */
export const TIERS = Object.freeze([
    Object.freeze({ key: 0, from: 0, to: 0 }),
    ...Array.from({ length: 10 }, (_, i) => Object.freeze({ key: i + 1, from: i * 10 + 1, to: (i + 1) * 10 })),
]);

export const tierKeyOf = (key) => `DH2.Subtlety.Tier${key}`;
