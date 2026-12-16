/**
 * Availability audit (Phase 1): the eleven-stage scale of Dark Maledictum and the reference tables of the order.
 * AUDIT ONLY: nothing here is used by the productive market code (src/module/rules/market). Phase 2 will move what is approved into the system.
 */
export const SCALE = Object.freeze([
    { index: 0, key: 'ubiquitous', en: 'Ubiquitous', de: 'Allgegenwärtig', abbr: 'UB' },
    { index: 1, key: 'abundant', en: 'Abundant', de: 'Reichlich', abbr: 'AB' },
    { index: 2, key: 'plentiful', en: 'Plentiful', de: 'Weit verbreitet', abbr: 'PL' },
    { index: 3, key: 'common', en: 'Common', de: 'Gebräuchlich', abbr: 'CM' },
    { index: 4, key: 'average', en: 'Average', de: 'Durchschnittlich', abbr: 'AV' },
    { index: 5, key: 'scarce', en: 'Scarce', de: 'Knapp', abbr: 'SC' },
    { index: 6, key: 'rare', en: 'Rare', de: 'Selten', abbr: 'RA' },
    { index: 7, key: 'veryRare', en: 'Very Rare', de: 'Sehr selten', abbr: 'VR' },
    { index: 8, key: 'extremelyRare', en: 'Extremely Rare', de: 'Extrem selten', abbr: 'ER' },
    { index: 9, key: 'nearUnique', en: 'Near Unique', de: 'Nahezu einzigartig', abbr: 'NU' },
    { index: 10, key: 'unique', en: 'Unique', de: 'Einzigartig', abbr: 'UN' },
]);

export const byEnglish = (text) => SCALE.find((s) => s.en.toLowerCase() === String(text ?? '').trim().toLowerCase()) ?? null;
export const byIndex = (i) => SCALE[i] ?? null;

/** Market profiles in the order of the order's table */
export const PROFILES = ['primitive', 'feudal', 'agrarian', 'shrine', 'hive', 'forge'];
export const PROFILE_DE = { primitive: 'Urzeit', feudal: 'Feudal', agrarian: 'Agrar', shrine: 'Schrein', hive: 'Makropol', forge: 'Fabrik' };

/** PHASE 2 house rule of the order (chapter 10): chance in percent per stage and market profile. NOT active in the system. */
export const NEW_MATRIX = Object.freeze({
    ubiquitous: [100, 100, 100, 100, 100, 100],
    abundant: [90, 95, 100, 100, 100, 100],
    plentiful: [75, 85, 95, 100, 100, 100],
    common: [60, 75, 90, 95, 100, 100],
    average: [40, 55, 75, 85, 95, 100],
    scarce: [15, 30, 45, 60, 75, 90],
    rare: [0, 5, 15, 25, 35, 45],
    veryRare: [0, 0, 5, 10, 20, 30],
    extremelyRare: [0, 0, 0, 5, 10, 15],
    nearUnique: [0, 0, 0, 0, 1, 5],
    unique: [0, 0, 0, 0, 0, 0],
});
export const chanceOf = (index, profile) => NEW_MATRIX[SCALE[index].key][PROFILES.indexOf(profile)];

/** The four tiers the market uses today, and the stages that map onto them (house rule in src/module/rules/market/availability.mjs) */
export const TIER_OF_INDEX = ['widespread', 'widespread', 'widespread', 'widespread', 'widespread', 'scarce', 'rare', 'rare', 'exotic', 'exotic', 'exotic'];
export const TIER_DE = { widespread: 'Verbreitet', scarce: 'Knapp', rare: 'Selten', exotic: 'Exotisch' };

/** PHASE 2 (chapter 11): craftsmanship as an index modifier. For the audit only to document that base values are assessed at Common quality. */
export const CRAFT_INDEX = Object.freeze({ Poor: -1, Common: 0, Good: 2, Best: 4 });

/**
 * Ammunition proposal (chapter 6): IM p. 132 gives standard ammunition ONE Imperium Maledictum tier better availability than its weapon.
 * Translation to eleven stages: the ammunition lands in the next better tier of today's mapping (widespread = 0-4, scarce = 5, rare = 6-7, exotic = 8-10).
 * Weapons that are already widespread cannot get a better tier; they move one stage easier (floor Ubiquitous).
 */
export const AMMO_FOR_WEAPON_INDEX = Object.freeze({ 0: 0, 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 5, 8: 7, 9: 7 });
