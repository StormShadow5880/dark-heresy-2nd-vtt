/**
 * Manufactorum: availability of an item at a location (pure).
 * Keeps apart: base tier of the item, effective tier after craftsmanship and local modifiers, chance of the market profile, the stored
 * result of a roll and the right to buy. A chance of 75 % is NOT "in stock": only a roll (or 100 %, or a release) makes an item available.
 */
import { TIERS, chanceFor, shiftTier } from './profiles.mjs';
import { applyModifier } from './modifiers.mjs';

/**
 * Conversion of the Dark Heresy availability (11 stages, Table 5-1) into the four market tiers. HOUSE_RULE of Dark Maledictum, confirmed by the table.
 * The DH2 value on the item is never changed; the conversion lives only in the market logic.
 */
export const DH2_AVAILABILITY_TIER = Object.freeze({
    ubiquitous: 'widespread',
    abundant: 'widespread',
    plentiful: 'widespread',
    common: 'widespread',
    average: 'widespread',
    scarce: 'scarce',
    rare: 'rare',
    'very rare': 'rare',
    'extremely rare': 'exotic',
    'near unique': 'exotic',
    unique: 'exotic',
});

/**
 * The base tier of an item, in this order of priority:
 *  1. an explicit Manufactorum tier stored on the item (`explicit`),
 *  2. a native Imperium Maledictum tier (`native`),
 *  3. the conversion of the DH2 availability,
 *  4. unknown = null (the item cannot be bought and shows up in the report).
 */
export function baseTierOf(availabilityText, explicit = null, native = null) {
    if (TIERS.includes(explicit)) return explicit;
    if (TIERS.includes(native)) return native;
    const key = String(availabilityText ?? '').trim().toLowerCase();
    return DH2_AVAILABILITY_TIER[key] ?? null;
}

/**
 * Craftsmanship of the items (Poor / Common / Good / Best) translated into the Imperium Maledictum mechanics (core book p. 121-122).
 * HOUSE_RULE: Poor = one flaw, Good = one quality, Best = two qualities.
 *  - a flaw halves the list price (rounded up) and makes the availability one tier easier (exotic stays exotic),
 *  - a quality doubles the list price and makes the availability one tier harder.
 * `shift` < 0 = easier, > 0 = harder.
 */
export const CRAFTSMANSHIP = Object.freeze({
    poor: { halvings: 1, doublings: 0, shift: -1 },
    common: { halvings: 0, doublings: 0, shift: 0 },
    good: { halvings: 0, doublings: 1, shift: 1 },
    best: { halvings: 0, doublings: 2, shift: 2 },
});
export const craftOf = (craftsmanship) => CRAFTSMANSHIP[String(craftsmanship ?? 'common').toLowerCase()] ?? CRAFTSMANSHIP.common;

/** The part of a stack key that tells variants apart: a real difference of quality is a different variant (own availability roll) */
export const variantKey = (craftsmanship) => {
    const key = String(craftsmanship ?? 'common').toLowerCase();
    return key in CRAFTSMANSHIP && key !== 'common' ? key : 'standard';
};

/**
 * Effective availability.
 * @param baseTier tier of the item (null = item data missing)
 * @param craftsmanship 'Poor' | 'Common' | ...
 * @param profile market profile key
 * @param modifier the modifier that counts (see modifiers.mjs resolveModifier) or null
 * @returns {{ ok, reason?, baseTier, tier, chance, always, blocked, approval, authorization, exotic }}
 */
export function evaluate({ baseTier, craftsmanship = 'Common', profile, modifier = null }) {
    if (!TIERS.includes(baseTier)) return { ok: false, reason: 'no-item-data' };
    const eased = shiftTier(baseTier, craftOf(craftsmanship).shift);
    const m = applyModifier(eased, modifier);
    const chance = m.always ? 100 : (m.fixedChance ?? chanceFor(profile, m.tier));
    return {
        ok: chance !== null || m.blocked,
        reason: chance === null && !m.blocked ? 'no-profile' : undefined,
        baseTier,
        tier: m.tier,
        chance,
        always: m.always || chance === 100,
        blocked: m.blocked,
        approval: m.approval,
        authorization: m.authorization,
        exotic: m.tier === 'exotic' && m.fixedChance === null && !m.always,
    };
}

/** A d100 roll succeeds when it is not higher than the chance. Only 1..99 asks for a roll. */
export const rollSucceeds = (roll, chance) => Number(roll) <= Number(chance);
export const needsRoll = (chance) => Number.isFinite(Number(chance)) && chance >= 1 && chance <= 99;

/** Status keys, see the table of the order (chapter 11.2); the UI adds colour, text and tooltip */
export const STATUS = ['noLocation', 'tradeDisabled', 'missingData', 'always', 'unchecked', 'found', 'outOfStock', 'retryPossible', 'unavailable', 'exotic', 'approval', 'authorization'];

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
