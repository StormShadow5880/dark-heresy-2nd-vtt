/**
 * Condition of an item (HOUSE RULE, independent of the craftsmanship): intact / damaged / destroyed. ONE model for inventory, loot board,
 * repair and Manufactorum (pure, no Foundry). Stored as the item flag `flags.dark-heresy-2nd.condition`:
 *   { version: 1, state: 'intact'|'damaged'|'destroyed', cause: string|null, repairable: boolean }
 * An item without the flag is intact. Craftsmanship, jam, ammunition count and condition are four independent properties.
 */
export const CONDITION_FLAG = 'condition';
export const CONDITION_VERSION = 1;
export const STATES = Object.freeze(['intact', 'damaged', 'destroyed']);

/** Sale factor per state as a whole percent (the Manufactorum multiplies the regular sale price ONCE, then rounds like every Solar amount) */
export const SALE_PERCENT = Object.freeze({ intact: 100, damaged: 30, destroyed: 5 });

const RANK = Object.freeze({ intact: 0, damaged: 1, destroyed: 2 });

export const isState = (s) => STATES.includes(s);

/** A stored / foreign value as a complete condition (anything unknown is intact) */
export function normalizeCondition(raw) {
    const state = isState(raw?.state) ? raw.state : 'intact';
    return { version: CONDITION_VERSION, state, cause: typeof raw?.cause === 'string' && state !== 'intact' ? raw.cause : null, repairable: state === 'damaged' };
}

/** The condition of item data (toObject()) or of an Item document */
export function conditionOf(item) {
    const flags = item?.flags ?? null;
    const raw = flags?.['dark-heresy-2nd']?.[CONDITION_FLAG] ?? item?.getFlag?.('dark-heresy-2nd', CONDITION_FLAG);
    return normalizeCondition(raw);
}

export const stateOf = (item) => conditionOf(item).state;
/** Usable = intact. A damaged or destroyed item does nothing (weapon, armour, equipment bonus, ability, modification, ammunition). */
export const isUsable = (item) => stateOf(item) === 'intact';
export const isRepairable = (item) => stateOf(item) === 'damaged';
export const isScrap = (item) => stateOf(item) === 'destroyed';

/** A roll can only make an item worse: the worse of the two states wins */
export function worsen(before, rolled) {
    const a = isState(before) ? before : 'intact';
    const b = isState(rolled) ? rolled : 'intact';
    return RANK[b] > RANK[a] ? b : a;
}

/** Writes a condition into item data (a plain object); intact removes the flag, so unchanged items stay clean */
export function writeCondition(data, state, cause = null) {
    data.flags = { ...(data.flags ?? {}) };
    const scope = { ...(data.flags['dark-heresy-2nd'] ?? {}) };
    if (state === 'intact') delete scope[CONDITION_FLAG];
    else scope[CONDITION_FLAG] = normalizeCondition({ state, cause });
    data.flags['dark-heresy-2nd'] = scope;
    return data;
}

/** Stack key part: items of different condition never stack (used by transfer and loot stacking) */
export const stackKey = (item) => stateOf(item);
export const sameCondition = (a, b) => stateOf(a) === stateOf(b);

/** Price of a piece after the condition (ONE multiplication, rounded up like the Manufactorum sale price) */
export function conditionPrice(regular, state) {
    const pct = SALE_PERCENT[isState(state) ? state : 'intact'];
    const r = Math.floor(Number(regular));
    if (!Number.isFinite(r) || r < 0) return 0;
    return Math.floor((r * pct + 99) / 100);
}

/* ------------------------------------- repair ------------------------------------- */

/** Tech-Use modifier by craftsmanship (core book p. 141-142): Poor +10, Common 0, Good -20, Best -30 */
export const REPAIR_MODIFIER = Object.freeze({ poor: 10, common: 0, good: -20, best: -30 });

export function repairModifier(craftsmanship) {
    const key = String(craftsmanship ?? 'common').toLowerCase();
    return Object.prototype.hasOwnProperty.call(REPAIR_MODIFIER, key) ? REPAIR_MODIFIER[key] : 0;
}

/** Can this item be repaired now (only damaged ones; scrap never) */
export function repairCheck(item) {
    const s = stateOf(item);
    if (s === 'destroyed') return { ok: false, reason: 'destroyed' };
    if (s !== 'damaged') return { ok: false, reason: 'intact' };
    return { ok: true, modifier: repairModifier(item?.system?.craftsmanship) };
}

/**
 * Result of the Tech-Use test: success -> intact; failed by 1-3 degrees -> stays damaged; by 4 or more -> destroyed.
 * `degreesOfFailure` is 0 on a success.
 */
export function repairOutcome({ success, degreesOfFailure = 0 }) {
    if (success) return 'intact';
    return Math.max(0, Math.trunc(Number(degreesOfFailure) || 0)) >= 4 ? 'destroyed' : 'damaged';
}

/**
 * The GM side of a repair request: everything is recomputed from the dice total and the target number printed on the roll card, never taken
 * from a "success" flag. A natural result of 01-05 is not special here: success = total <= target (the system's own rule is used for the
 * degrees, passed in as `degrees` so this file stays free of imports).
 * @returns {{ok, outcome?, reason?}} outcome: intact | damaged | destroyed
 */
export function evaluateRepair({ item, total, target, degreesOfFailure }) {
    const check = repairCheck(item);
    if (!check.ok) return { ok: false, reason: check.reason };
    const t = Number(total);
    const tg = Number(target);
    if (!Number.isFinite(t) || !Number.isFinite(tg) || t < 1 || t > 100) return { ok: false, reason: 'roll' };
    const success = t <= tg;
    const dof = success ? 0 : degreesOfFailure(t, tg);
    return { ok: true, outcome: repairOutcome({ success, degreesOfFailure: dof }), success, dof };
}
