/**
 * Primary Hand and Off Hand of a character (pure). A weapon in a hand is one of the equipped weapons; a two-handed weapon (see
 * combat-talents isOneHanded) occupies both hands, so the Off Hand cannot hold a weapon next to it.
 */
import { isOneHanded } from './combat-talents.mjs';

export const HANDS_FLAG = 'hands';

/** A weapon item as the rules read it */
export const describeWeapon = (w) => ({
    id: w.id,
    name: w.name,
    isMelee: !!w.isMelee,
    isRanged: !!w.isRanged,
    class: w.system?.class,
    specials: [...(w.items ?? [])].filter((n) => n.type === 'attackSpecial' && (n.system?.enabled || n.system?.equipped)).map((n) => n.name),
});

/** The hands of an actor resolved against its equipped weapons (flag `hands`: { primary, off }) */
export function handsOfActor(actor, flagScope) {
    const stored = actor.getFlag?.(flagScope, HANDS_FLAG) ?? {};
    const weapons = actor.items.filter((i) => i.type === 'weapon').map((w) => ({ id: w.id, name: w.name, equipped: !!w.system?.equipped, oneHanded: isOneHanded(describeWeapon(w)) }));
    return { stored, weapons, ...resolveHands(stored, weapons) };
}

/**
 * @param hands { primary: id, off: id } as stored
 * @param weapons [{ id, name, equipped, oneHanded }]
 * @returns { primary, off, notes: string[] } the usable weapons (ids) and why a choice does not count
 */
export function resolveHands(hands, weapons) {
    const notes = [];
    const byId = new Map(weapons.map((w) => [w.id, w]));
    const pick = (id, label) => {
        if (!id) return null;
        const w = byId.get(id);
        if (!w || !w.equipped) {
            notes.push(`${label}: the weapon is not equipped any more`);
            return null;
        }
        return w;
    };
    const primary = pick(hands?.primary, 'Primary Hand');
    let off = pick(hands?.off, 'Off Hand');
    if (primary && off && primary.id === off.id) {
        notes.push('Off Hand: the same weapon cannot be in both hands');
        off = null;
    }
    if (primary && !primary.oneHanded && off) {
        notes.push(`${primary.name} is two-handed and occupies both hands: no weapon in the Off Hand`);
        off = null;
    }
    if (off && !off.oneHanded) {
        notes.push(`${off.name} is two-handed and cannot be held in the Off Hand`);
        off = null;
    }
    return { primary: primary?.id ?? null, off: off?.id ?? null, notes };
}

/** The weapon that goes with `weaponId` as the second one of a two-weapon attack: the other hand, or null when the weapon is in no hand */
export function otherHand(resolved, weaponId) {
    if (!weaponId) return null;
    if (resolved.primary === weaponId) return resolved.off;
    if (resolved.off === weaponId) return resolved.primary;
    return null;
}
