/**
 * The pending second attack of a Two-Weapon Attack (pure). After the first attack the second weapon's attack is stored as a
 * pending attack of the actor: it is rolled separately, costs no further action and expires at the end of the turn it belongs to.
 */
export const FREE_KEY = 'free';

/** The turn key a pending attack belongs to: the combat turn while a combat runs, otherwise "free" (it never expires by itself) */
export const turnKeyOf = (combat) => (combat?.started ? `${combat.round}:${combat.turn}` : FREE_KEY);

let counter = 0;
const newId = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

/** The data stored for the second attack */
export function makePending({ firstWeaponId, weaponId, action, penalty, penaltyFrom, key }) {
    return { id: newId(), firstWeaponId, weaponId, action, penalty: Number(penalty) || 0, penaltyFrom: penaltyFrom ?? '', key: key ?? FREE_KEY };
}

/** The stored attack as long as it is valid: null when none exists or when its turn is over */
export function readPending(stored, currentKey) {
    if (!stored || !stored.id || !stored.weaponId) return null;
    if (stored.key !== FREE_KEY && stored.key !== currentKey) return null;
    return stored;
}

/** Same pending attack (the claim of a stale or already used one must fail) */
export const samePending = (stored, id, currentKey) => {
    const p = readPending(stored, currentKey);
    return !!p && p.id === id;
};
