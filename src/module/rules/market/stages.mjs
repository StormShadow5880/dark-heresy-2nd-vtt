/**
 * Manufactorum: the eleven availability stages of Dark Maledictum (pure data + helpers, no Foundry).
 * The stages are the stages of the Dark Heresy 2nd ed. availability (Table 5-1) and are used 1:1 by the market; the earlier conversion to four
 * market tiers is gone. Keys are language independent; the texts live in the language files (DH2.Market.Tier.<key>).
 * The chance matrix is the binding table of the GM (Phase 2 order): one place, data driven, tested field by field.
 */

/** The stages from easy (index 0) to hard (index 10) */
export const STAGES = Object.freeze(['ubiquitous', 'abundant', 'plentiful', 'common', 'average', 'scarce', 'rare', 'veryRare', 'extremelyRare', 'nearUnique', 'unique']);
export const MAX_INDEX = STAGES.length - 1;
export const UNIQUE_INDEX = MAX_INDEX;

/** The english DH2 texts of the item field `system.availability` (lower case) */
export const DH2_TEXT = Object.freeze({
    ubiquitous: 'ubiquitous',
    abundant: 'abundant',
    plentiful: 'plentiful',
    common: 'common',
    average: 'average',
    scarce: 'scarce',
    rare: 'rare',
    veryRare: 'very rare',
    extremelyRare: 'extremely rare',
    nearUnique: 'near unique',
    unique: 'unique',
});

/** Colour of the rarity label (dim, used for the name of the stage only; the market status keeps its own colour) */
export const STAGE_COLOURS = Object.freeze({
    ubiquitous: '#B8B8B8',
    abundant: '#D0D0D0',
    plentiful: '#A4C58A',
    common: '#77B978',
    average: '#65B7AB',
    scarce: '#6FA7DF',
    rare: '#AC85DA',
    veryRare: '#CE79C8',
    extremelyRare: '#E6A052',
    nearUnique: '#E8CA72',
    unique: '#E56B6B',
});

/** The six profiles in the order of the matrix columns */
export const PROFILE_ORDER = Object.freeze(['primitive', 'feudal', 'agrarian', 'shrine', 'hive', 'forge']);

/** Chance in percent: STAGE_MATRIX[stage] = [primitive, feudal, agrarian, shrine, hive, forge] */
export const STAGE_MATRIX = Object.freeze({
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

/** The four tiers of the first market version, and where they stand now (fixed decision of the GM, used only to migrate stored data) */
export const LEGACY_TIER_STAGE = Object.freeze({ widespread: 'ubiquitous', scarce: 'scarce', rare: 'rare', exotic: 'unique' });

export const isStage = (key) => STAGES.includes(key);
export const indexOfStage = (key) => STAGES.indexOf(key);
export const stageAt = (index) => STAGES[Math.min(MAX_INDEX, Math.max(0, Math.trunc(Number(index) || 0)))];
export const clampIndex = (n) => Math.min(MAX_INDEX, Math.max(0, Math.trunc(Number(n) || 0)));

/** A stored stage in any known spelling (new key, old tier key, DH2 text, index) as a new key; null when unknown */
export function normalizeStage(value) {
    if (typeof value === 'number' && Number.isInteger(value)) return value >= 0 && value <= MAX_INDEX ? STAGES[value] : null;
    const s = String(value ?? '').trim();
    if (!s) return null;
    if (isStage(s)) return s;
    if (s in LEGACY_TIER_STAGE) return LEGACY_TIER_STAGE[s];
    const lower = s.toLowerCase();
    return STAGES.find((k) => DH2_TEXT[k] === lower) ?? null;
}

/** The stage of the DH2 availability text of an item, or null */
export const stageOfDh2 = (text) => {
    const lower = String(text ?? '').trim().toLowerCase();
    return STAGES.find((k) => DH2_TEXT[k] === lower) ?? null;
};

/** Chance (0..100) of a stage in a profile; null for an unknown stage or profile */
export function chanceOfStage(profileKey, stage) {
    const col = PROFILE_ORDER.indexOf(profileKey);
    const key = normalizeStage(stage);
    if (col < 0 || !key) return null;
    return STAGE_MATRIX[key][col];
}

/** Moves a stage by whole stages (positive = harder). The result stays between 0 and 10. */
export function moveStage(stage, steps) {
    const key = normalizeStage(stage);
    if (!key) return null;
    return stageAt(indexOfStage(key) + Math.trunc(Number(steps) || 0));
}
