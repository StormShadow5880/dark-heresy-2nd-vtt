/**
 * Weapon handling and aim for the HUD (pure). Rules as handed over by the project:
 *  - Aim: a Half Action gives +10, a Full Action +20 on the next attack; the bonus is gone after that attack or when a Reaction is used.
 *  - Drawing or holstering a weapon is a Half Action (Ready). With the talent Quick Draw drawing a pistol, a basic ranged weapon or a
 *    one-handed melee weapon is a Free Action. Holstering stays a Half Action.
 */
import { isOneHanded } from './combat-talents.mjs';

export const AIM_FLAG = 'aim';
export const AIM_BONUS = { half: 10, full: 20 };

export const aimBonusFor = (kind) => AIM_BONUS[kind] ?? 0;

/** The aim bonus that a stored flag gives (only 10 or 20 count) */
export function storedAim(flag) {
    const bonus = Number(flag?.bonus);
    return bonus === 10 || bonus === 20 ? bonus : 0;
}

/** A further Aim action adds to the stored bonus; never more than +20 */
export const combineAim = (stored, add) => Math.min(20, storedAim({ bonus: stored }) + add);

/** Does Quick Draw make drawing this weapon free? @param weapon { isMelee, isRanged, class, specials } */
export function quickDrawApplies(weapon) {
    if (weapon.isRanged) return ['pistol', 'basic'].includes(String(weapon.class ?? '').toLowerCase());
    if (weapon.isMelee) return isOneHanded(weapon);
    return false;
}

/** The cost of drawing (`draw` true) or holstering a weapon in Half Actions: 1, or 0 for a free draw with Quick Draw */
export function handlingCost({ draw, quickDraw, weapon }) {
    return draw && quickDraw && quickDrawApplies(weapon) ? 0 : 1;
}

/** One of the flavour variants ({ '1': text, '2': text, ... }); null when there are none */
export function pickVariant(variants, rand = Math.random) {
    const list = Object.values(variants ?? {}).filter((t) => typeof t === 'string' && t);
    return list.length ? list[Math.min(list.length - 1, Math.floor(rand() * list.length))] : null;
}

/** Fills {name}, {weapon} ... in a text */
export const fillText = (text, data = {}) => String(text ?? '').replace(/\{(\w+)\}/g, (m, k) => (k in data ? String(data[k]) : m));
