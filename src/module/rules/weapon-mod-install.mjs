/**
 * Installing weapon modifications (pure): a modification of the inventory moves INTO the weapon (as a nested item that is switched on), and back out again.
 * Every modification exists once: moving it never copies it (tested). The weapon's `containerTypes` say what it accepts.
 */
export const MOD_TYPE = 'weaponModification';

/** The sights (Core p. 163-165): a weapon carries ONE of them, the Omni-Scope included (it combines three and takes the single slot) */
export const SIGHTS = Object.freeze(['Omni-Scope', 'Photo Sight', 'Preysense Sight', 'Red-Dot Laser Sight', 'Telescopic Sight']);
const isSight = (name) => SIGHTS.some((n) => n.toLowerCase() === String(name).toLowerCase());

/** Can this item be installed in this weapon? (a sight that is already installed stays where it is: only NEW installs are refused) */
export function canInstall({ weapon, mod, installedNames = [] } = {}) {
    if (!weapon || !mod) return { ok: false, reason: 'Nothing to install.' };
    if (mod.type !== MOD_TYPE) return { ok: false, reason: `${mod.name} is not a weapon modification.` };
    if (!(weapon.containerTypes ?? []).includes(MOD_TYPE)) return { ok: false, reason: `The ${weapon.name} takes no modifications.` };
    if (installedNames.some((n) => String(n).toLowerCase() === String(mod.name).toLowerCase())) return { ok: false, reason: `${mod.name} is already installed in the ${weapon.name}.` };
    if (isSight(mod.name)) {
        const have = installedNames.find(isSight);
        if (have) return { ok: false, reason: `The ${weapon.name} carries one sight already (${have}): only one sight may be installed.` };
    }
    return { ok: true, reason: '' };
}

/** The data of the nested copy: one piece, switched on */
export function nestedData(data) {
    const d = JSON.parse(JSON.stringify(data));
    delete d._id;
    d.system = { ...(d.system ?? {}), quantity: 1, equipped: true, inBackpack: false };
    return d;
}

/** The data of the item that goes back to the inventory: one piece, switched off */
export function returnedData(data) {
    const d = JSON.parse(JSON.stringify(data));
    delete d._id;
    d.system = { ...(d.system ?? {}), quantity: 1, equipped: false };
    // a mode (Tox Dispenser, Warpleech Canister) ends when it comes out; the charges that are left stay with the part
    const st = d.flags?.['dark-heresy-2nd']?.modState;
    if (st) st.active = false;
    return d;
}

/** Of a stack of N pieces one is used: the quantity left (0 = the item goes away) */
export const quantityAfter = (quantity) => Math.max(0, (Math.trunc(Number(quantity)) || 1) - 1);

/** When a modification comes back: an inventory stack of the same modification takes it (quantity + 1) instead of a second entry; null = a new entry */
export function stackFor(inventory = [], returned) {
    const name = String(returned?.name ?? '').trim().toLowerCase();
    return inventory.find((i) => i.type === MOD_TYPE && String(i.name ?? '').trim().toLowerCase() === name) ?? null;
}
