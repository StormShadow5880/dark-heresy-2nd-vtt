/**
 * Manufactorum: availability of an item at a location (pure).
 * Keeps apart: base tier of the item, effective tier after craftsmanship and local modifiers, chance of the market profile, the stored
 * result of a roll and the right to buy. A chance of 75 % is NOT "in stock": only a roll (or 100 %, or a release) makes an item available.
 */
import { chanceFor } from './profiles.mjs';
import { applyModifier } from './modifiers.mjs';
import { UNIQUE_INDEX, clampIndex, indexOfStage, normalizeStage, stageAt, stageOfDh2 } from './stages.mjs';

/**
 * The base stage of an item, in this order of priority:
 *  1. an explicit Manufactorum stage stored on the item (`explicit`; a stage key, an old tier key or an index),
 *  2. a native stage (`native`),
 *  3. the DH2 availability of the item (eleven stages, used 1:1; the value on the item is never changed),
 *  4. unknown = null (the item cannot be bought and shows up in the report).
 */
export function baseTierOf(availabilityText, explicit = null, native = null) {
    return normalizeStage(explicit) ?? normalizeStage(native) ?? stageOfDh2(availabilityText) ?? null;
}

/**
 * Craftsmanship of the items (Poor / Common / Good / Best), house rule of the table (binding):
 *  - price: Poor x 0.5 (rounded up), Common x 1, Good x 2, Best x 4;
 *  - availability index: Poor -1, Common +-0, Good +2, Best +4 (positive = harder). These are no local modifiers and are never doubled by a migration.
 */
export const CRAFTSMANSHIP = Object.freeze({
    poor: { halvings: 1, doublings: 0, shift: -1 },
    common: { halvings: 0, doublings: 0, shift: 0 },
    good: { halvings: 0, doublings: 1, shift: 2 },
    best: { halvings: 0, doublings: 2, shift: 4 },
});
export const craftOf = (craftsmanship) => CRAFTSMANSHIP[String(craftsmanship ?? 'common').toLowerCase()] ?? CRAFTSMANSHIP.common;

/** The part of a stack key that tells variants apart: a real difference of quality is a different variant (own availability roll) */
export const variantKey = (craftsmanship) => {
    const key = String(craftsmanship ?? 'common').toLowerCase();
    return key in CRAFTSMANSHIP && key !== 'common' ? key : 'standard';
};

/** Who may trade an item: 'regular' = the normal market, 'gm' = additionally needs a release of the GM, 'none' = no trade item at all */
export const ACCESS = Object.freeze(['regular', 'gm', 'none']);

/**
 * Effective availability. Order of the calculation (binding):
 *  1. the base stage of the item, 2. a valid local FIXED stage replaces it, 3. craftsmanship, 4. the local modifier (single stages), 5. everything is added
 *  up BEFORE the result is limited to 0..10, 6. access rules (no trade, release of the GM), 7. the chance of the profile from the matrix.
 * A stage "Unique" (originally, or fixed by the GM) stays Unique whatever the craftsmanship or the modifiers: it is only found by a release of the GM.
 * @param baseTier stage of the item (null = item data missing)
 * @param craftsmanship 'Poor' | 'Common' | ...
 * @param profile market profile key
 * @param modifier the modifier that counts (see modifiers.mjs resolveModifier) or null
 * @param access 'regular' | 'gm' | 'none' (see ACCESS); `accessGranted`: the GM released a 'gm' item for this buyer
 * @returns {{ ok, reason?, baseTier, tier, index, calc, chance, always, blocked, notTradable, approval, authorization, exotic }}
 */
export function evaluate({ baseTier, craftsmanship = 'Common', profile, modifier = null, access = 'regular', accessGranted = false }) {
    const baseKey = normalizeStage(baseTier);
    if (!baseKey) return { ok: false, reason: 'no-item-data' };
    const m = applyModifier(modifier);
    const baseIndex = indexOfStage(baseKey);
    const originalUnique = baseIndex === UNIQUE_INDEX;
    const fixedIndex = !originalUnique && m.fixedStage ? indexOfStage(m.fixedStage) : null;
    const start = fixedIndex ?? baseIndex;
    const craftShift = craftOf(craftsmanship).shift;
    const lockedUnique = start === UNIQUE_INDEX;
    const raw = lockedUnique ? UNIQUE_INDEX : start + craftShift + m.steps;
    const index = clampIndex(raw);
    const tier = stageAt(index);
    const notTradable = access === 'none';
    const chance = m.always ? 100 : (m.fixedChance ?? chanceFor(profile, tier));
    const blocked = m.blocked || notTradable;
    return {
        ok: chance !== null || blocked,
        reason: chance === null && !blocked ? 'no-profile' : undefined,
        baseTier: baseKey,
        tier,
        index,
        calc: { baseIndex, fixedIndex, craftShift, steps: m.steps, raw, clamped: raw !== index, lockedUnique },
        chance,
        always: m.always || chance === 100,
        blocked,
        notTradable,
        gmAccess: access === 'gm' && !accessGranted,
        approval: m.approval || (access === 'gm' && !accessGranted),
        authorization: m.authorization,
        exotic: index === UNIQUE_INDEX && m.fixedChance === null && !m.always,
    };
}

/** A d100 roll succeeds when it is not higher than the chance. Only 1..99 asks for a roll. */
export const rollSucceeds = (roll, chance) => Number(roll) <= Number(chance);
export const needsRoll = (chance) => Number.isFinite(Number(chance)) && chance >= 1 && chance <= 99;

/** Status keys, see the table of the order (chapter 11.2); the UI adds colour, text and tooltip */
export const STATUS = ['noLocation', 'tradeDisabled', 'notTradable', 'missingData', 'always', 'unchecked', 'found', 'outOfStock', 'retryPossible', 'unavailable', 'exotic', 'approval', 'authorization'];

/**
 * The market status of one item for one character.
 * @param trade result of tradeStatus() of the location
 * @param evaluation result of evaluate() (or null when the item has no data)
 * @param entry the stored availability result in the scope that counts ({ success }), or null
 * @param retry canRetry() result for a failed entry, or null
 * @param released true when a valid GM release / authorisation covers this purchase
 */
export function marketStatus({ trade, evaluation, entry = null, retry = null, released = false, authorised = false }) {
    if (!trade?.ok) return trade?.reason === 'no-location' || !trade ? 'noLocation' : 'tradeDisabled';
    if (!evaluation || evaluation.ok === false) return 'missingData';
    if (evaluation.notTradable) return 'notTradable';
    if (evaluation.blocked) return 'unavailable';
    if (evaluation.authorization && !authorised && !released) return 'authorization';
    if (evaluation.approval && !released) return 'approval';
    if (released) return 'found';
    if (evaluation.exotic) return 'exotic';
    if (evaluation.always) return 'always';
    if (evaluation.chance === 0) return 'unavailable';
    if (entry?.success) return 'found';
    if (entry && entry.success === false) return retry?.allowed ? 'retryPossible' : 'outOfStock';
    return 'unchecked';
}

/** May the item go into the cart / be bought now? */
export const canBuyStatus = (status) => status === 'always' || status === 'found';
