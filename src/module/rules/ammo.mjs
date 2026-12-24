import { SYSTEM_ID } from '../system-id.mjs';
import { effectiveProfile, effectsOf } from './ammo-model.mjs';
import * as WM from './weapon-mod-model.mjs';
import { refundRounds, spendRounds } from './weapon-mod-state.mjs';

export function ammoText(item) {
    game.dh.log('ammoText', item);
    if (item.usesAmmo) {
        const ammo = item.items.find((i) => i.isAmmunition);
        const name = ammo ? ammo.name : 'Standard';
        game.dh.log('ammoName', name);
        return `${name} (${item.system.clip.value}/${item.system.clip.max})`;
    }
}

/** Modifications with charges per round fired (Warpleech Canister): spend (+1) or give back (-1) the rounds of this attack */
async function modRounds(actionData, direction) {
    const weapon = actionData.rollData.weapon;
    const rounds = Number(actionData.rollData.ammoUsed) || 0;
    if (!weapon || !rounds) return;
    for (const mod of [...(weapon.items ?? [])].filter((i) => i.type === 'weaponModification' && (i.system.equipped || i.system.enabled))) {
        const def = WM.chargesOf(WM.effectsOf(mod, WM.getDefaults()));
        const state = mod.flags?.[SYSTEM_ID]?.modState;
        if (!def || def.unit !== 'round' || !state) continue;
        if (direction > 0) {
            const r = spendRounds(state, def, rounds);
            if (r.spent) { actionData.modRoundsSpent = { ...(actionData.modRoundsSpent ?? {}), [mod.id]: r.spent }; await mod.setFlag(SYSTEM_ID, 'modState', r.state); }
        } else if (actionData.modRoundsSpent?.[mod.id]) {
            await mod.setFlag(SYSTEM_ID, 'modState', refundRounds(state, def, actionData.modRoundsSpent[mod.id]));
            delete actionData.modRoundsSpent[mod.id];
        }
    }
}

export async function useAmmo(actionData) {
    let actionItem = actionData.rollData.weapon ?? actionData.rollData.power;
    if (!actionItem) return;
    await modRounds(actionData, +1);
    if (actionItem.usesAmmo) {
        let newValue = actionItem.system.clip.value -= actionData.rollData.ammoUsed;
        // Reset to 0 if there was a problem
        if (newValue < 0) {
            newValue = 0;
        }

        await actionItem.update({
            system: {
                clip: {
                    value: newValue
                }
            }
        });

        if (actionItem.system.clip.value === 0) {
            ui.notifications.warn(`Click. The clip is empty.`);
        }
    }
}

export async function refundAmmo(actionData) {
    let actionItem = actionData.rollData.weapon ?? actionData.rollData.power;
    await modRounds(actionData, -1);
    if (actionItem.usesAmmo) {
        await actionItem.update({
            system: {
                clip: {
                    value: actionItem.system.clip.value += actionData.rollData.ammoUsed
                }
            }
        });
    }
}

/* ------------------------------------------------------------------------------------------------
 * Effects of the loaded ammunition: ONE source, the `effects` of the ammunition item (rules/ammo-model.mjs). Nothing here
 * looks at an ammunition name. The weapon is never changed; the profile is calculated for one attack.
 * ------------------------------------------------------------------------------------------------ */

const defaults = new Map();

/** Compendium defaults (name -> effects) for copies of ammunition that carry no effects of their own (older characters) */
export async function loadAmmoDefaults() {
    const pack = game.packs.get(`${SYSTEM_ID}.ammo`);
    if (!pack) return;
    const index = await pack.getIndex({ fields: ['system.effects'] });
    for (const entry of index) if (Array.isArray(entry.system?.effects) && entry.system.effects.length) defaults.set(entry.name, entry.system.effects);
}

export const loadedAmmo = (weapon) => weapon?.items?.find((i) => i.isAmmunition);

/**
 * The effective profile of one attack: weapon + loaded ammunition + target.
 * @param weapon the weapon item
 * @param specials the specials of the attack so far
 * @param ctx { targetActor, sourceActor }
 * @returns the profile of rules/ammo-model.mjs, or null without ammunition
 */
export function ammoProfile(weapon, specials, ctx = {}) {
    const ammo = loadedAmmo(weapon);
    if (!ammo) return null;
    return effectiveProfile({ specials }, effectsOf(ammo, defaults), { targetActor: ctx.targetActor, psyRating: ctx.sourceActor?.psy?.rating });
}

const profileOf = (rollData) => ammoProfile(rollData.weapon, rollData.attackSpecials ?? [], { targetActor: rollData.targetActor, sourceActor: rollData.sourceActor });

/** The damage and penetration formula of the weapon for this attack (a `set` effect of the ammunition replaces it) */
export function damageFormulaFor(rollData, weaponFormula) {
    return profileOf(rollData)?.damage.set ?? weaponFormula;
}
export function penetrationFormulaFor(rollData, weaponFormula) {
    return profileOf(rollData)?.penetration.set ?? weaponFormula;
}

/**
 * @param rollData {WeaponRollData}
 */
export async function calculateAmmoAttackBonuses(rollData) {
    const profile = loadedAmmo(rollData.weapon) ? profileOf(rollData) : null;
    if (!profile) return;
    for (const [label, value] of Object.entries(profile.attack)) rollData.specialModifiers[label.toLowerCase()] = value;
}

export async function calculateAmmoAttackSpecials(rollData) {
    const profile = loadedAmmo(rollData.weapon) ? profileOf(rollData) : null;
    if (!profile) return;
    rollData.attackSpecials = profile.specials;
}

export async function calculateAmmoSpecials(actionData, hit) {
    const rollData = actionData.rollData;
    const profile = loadedAmmo(rollData.weapon) ? profileOf(rollData) : null;
    if (!profile) return;
    if (profile.damageType) hit.damageType = profile.damageType;
    // what the sheet cannot decide goes to the GM as an effect of the hit
    for (const note of profile.notes) hit.addEffect(note.label, note.test ? `${note.text} (${note.test})` : note.text);
}

/**
 * @param actionData {WeaponAttackData}
 * @param hit {Hit}
 */
export async function calculateAmmoDamageBonuses(actionData, hit) {
    const profile = loadedAmmo(actionData.rollData.weapon) ? profileOf(actionData.rollData) : null;
    if (!profile) return;
    for (const [label, value] of Object.entries(profile.damage.add)) hit.modifiers[label.toLowerCase()] = value;
}

/**
 * @param actionData {actionData}
 * @param hit {Hit}
 */
export async function calculateAmmoPenetrationBonuses(actionData, hit) {
    const profile = loadedAmmo(actionData.rollData.weapon) ? profileOf(actionData.rollData) : null;
    if (!profile) return;
    for (const [label, value] of Object.entries(profile.penetration.add)) hit.penetrationModifiers[label.toLowerCase()] = value;
}

/**
 * @param rollData {WeaponRollData}
 */
export function calculateAmmoInformation(rollData) {
    const availableAmmo = rollData.weapon.system.clip.value;

    if(!rollData.weapon.usesAmmo) {
        return;
    }

    // Calculate Ammo *PER* shot
    let ammoPerShot = 1;
    if (rollData.hasAttackSpecial('Overcharge')) {
        ammoPerShot = 2;
    } else if (rollData.hasAttackSpecial('Overload')) {
        ammoPerShot = 4;
    }

    if (rollData.hasAttackSpecial('Twin-Linked')) {
        ammoPerShot *= 2;
    }
    if (rollData.hasAttackSpecial('Maximal')) {
        ammoPerShot *= 3;
    }

    // Max hits with available ammo
    const maximumHits = Math.floor(availableAmmo / ammoPerShot);
    let fireRate = 1;

    if (rollData.action === 'Full Auto Burst' || rollData.action === 'Semi-Auto Burst') {
        if (rollData.action === 'Full Auto Burst') {
            fireRate = rollData.weapon.system.rateOfFire.full;
        } else if (rollData.action === 'Semi-Auto Burst') {
            fireRate = rollData.weapon.system.rateOfFire.burst;
        }
        if (rollData.hasAttackSpecial('Storm')) {
            fireRate *= 2;
        }
    }

    // Not enough ammo available -- lower to max hits
    if (maximumHits < fireRate) {
        fireRate = maximumHits;
    }

    // Ammunition that replaces the number of hits (effect `set fireRate`)
    const set = loadedAmmo(rollData.weapon) ? profileOf(rollData)?.fireRate : null;
    if (set !== null && set !== undefined) fireRate = set;

    rollData.ammoPerShot = ammoPerShot;
    rollData.fireRate = fireRate;
    rollData.ammoUsed = fireRate * ammoPerShot;
    rollData.ammoText = ammoText(rollData.weapon);
}
