/**
 * Weapon modifications (pure): slots, compatibility, fitting and removing. Builds on rules/weapon-mod-install.mjs (the move between inventory and weapon).
 *
 * Basis and limits: the compatibility ("upgrades") and the effects are those of the compendium data of this project, they are NOT checked against the
 * book here (see docs/weapon-modification-audit.md). Rules of this module:
 *  - at most 4 modifications per weapon, at most one of them a sight, no modification twice, compatible with the weapon (table below, written from the `upgrades` text);
 *  - fitting yourself: Trade (Armourer) with the availability modifier of the modification (only its own stage, no local modifier, no craftsmanship):
 *      success = fitted; 1 degree of failure = the modification is destroyed; 2 or more = destroyed and the weapon gets Unreliable
 *      (a Reliable weapon loses Reliable instead);
 *  - removing yourself: Tech-Use with the same modifier: success = the modification goes back to the inventory, failure = it is destroyed;
 *  - fitting or removing "externally" (another character, a dealer): no test, no payment, no approval; slots and compatibility still count.
 */
import { AVAILABILITY_MODIFIER } from './market/acquisition.mjs';

export const MAX_MODS = 4;
export const MAX_SIGHTS = 1;
export const MOD_TYPE = 'weaponModification';

/** Sights (by name). Targeter is NOT counted as a sight: that is open for decision (docs/weapon-modification-audit.md) */
export const SIGHTS = Object.freeze(['red-dot laser sight', 'telescopic sight', 'preysense sight', 'photo sight', 'omni-scope']);

const norm = (t) => String(t ?? '').trim().toLowerCase();
export const isSight = (name) => SIGHTS.includes(norm(name));

/** The facts of a weapon that the compatibility needs */
export function facts(weapon = {}) {
    const cls = norm(weapon.class);
    const rof = weapon.rateOfFire ?? {};
    const sp = weapon.special ?? {};
    return {
        cls,
        type: norm(weapon.type),
        melee: cls === 'melee' || cls === 'melee/ thrown',
        ranged: ['pistol', 'basic', 'heavy'].includes(cls) || norm(weapon.type) === 'launcher',
        semi: Number(rof.burst) > 0,
        full: Number(rof.full) > 0,
        silenced: !!weapon.silenced,
        reliable: !!sp.reliable,
        unreliable: !!sp.unreliable,
    };
}

const T = (...types) => (f) => types.includes(f.type);
const C = (...classes) => (f) => classes.includes(f.cls);
const and = (...p) => (f) => p.every((x) => x(f));
const or = (...p) => (f) => p.some((x) => x(f));
const not = (p) => (f) => !p(f);
const any = () => true;
const ranged = (f) => f.ranged;
const melee = (f) => f.melee;
const basicRangedTypes = T('las', 'solid projectile', 'bolt', 'low-tech', 'plasma');

/** Compatibility written from the `upgrades` text of each modification (key = lower case name) */
export const COMPATIBILITY = Object.freeze({
    'auxiliary grenade launcher': and(C('basic'), T('las', 'solid projectile', 'bolt')),
    'backpack ammo supply': T('bolt', 'flame', 'las', 'melta', 'plasma', 'solid projectile'),
    compact: or(C('pistol'), and(C('basic'), T('las', 'solid projectile', 'flame', 'bolt', 'plasma'))),
    'custom grip': any,
    'deactivated safety features': any,
    'expanded magazine': ranged,
    exterminator: not(C('pistol', 'thrown')),
    'fire selector': and(T('bolt', 'launcher', 'solid projectile'), C('pistol', 'basic')),
    'fluid action': and(ranged, (f) => f.semi),
    'forearm weapon mounting': and(C('pistol'), T('las', 'low-tech', 'solid projectile', 'bolt', 'melta')),
    'melee attachment': and(C('basic'), ranged),
    'modified stock': any,
    mono: and(melee, T('low-tech', 'power')),
    'motion predictor': and(ranged, not(T('low-tech')), (f) => f.semi || f.full),
    'omni-scope': and(C('basic'), basicRangedTypes),
    'photo sight': and(C('basic'), basicRangedTypes),
    'pistol grip': and(C('basic'), ranged),
    'preysense sight': and(C('basic'), basicRangedTypes),
    'quick-release': ranged,
    'red-dot laser sight': and(C('basic'), basicRangedTypes),
    reinforced: any,
    'sacred inscriptions': any,
    silencer: and(T('solid projectile'), C('pistol', 'basic')),
    suspensors: C('heavy'),
    targeter: or(T('las', 'solid projectile', 'bolt'), C('heavy')),
    'telescopic sight': and(C('basic'), basicRangedTypes),
    'tox dispenser': and(melee, T('low-tech', 'chain')),
    'tripod/bipod': C('basic', 'heavy'),
    'truesilver gilding': and(melee, T('low-tech')),
    'truesilver weaving': and(ranged, T('launcher', 'low-tech', 'solid projectile')),
    'vox-operated': and(not(T('low-tech')), or(C('pistol', 'basic', 'heavy'), T('launcher'))),
    'warpleech canister': and(T('solid projectile'), not((f) => f.silenced)),
});

/** Mutual exclusion in both directions (Warpleech Canister: Enemies Beyond; also listed in the equipment reference) */
export const EXCLUDES = Object.freeze({ silencer: 'warpleech canister', 'warpleech canister': 'silencer' });

/** null = no rule known for this modification (then compatibility is the GM's decision) */
export function isCompatible(modName, weapon) {
    const rule = COMPATIBILITY[norm(modName)];
    if (!rule) return null;
    return !!rule(facts(weapon));
}

/**
 * Can the modification be fitted? `installed`: the names of the installed modifications of the weapon.
 * @returns {{ok:boolean, reason:string, unknownCompat:boolean}}
 */
export function checkFit({ weapon, mod, installed = [] }) {
    if (!weapon || !mod) return { ok: false, reason: 'Nothing to fit.', unknownCompat: false };
    if (mod.type !== MOD_TYPE) return { ok: false, reason: `${mod.name} is not a weapon modification.`, unknownCompat: false };
    if (installed.some((n) => norm(n) === norm(mod.name))) return { ok: false, reason: `${mod.name} is already fitted.`, unknownCompat: false };
    if (installed.length >= MAX_MODS) return { ok: false, reason: `A weapon takes at most ${MAX_MODS} modifications.`, unknownCompat: false };
    const rival = EXCLUDES[norm(mod.name)];
    if (rival && installed.some((n) => norm(n) === rival)) return { ok: false, reason: `${mod.name} cannot be combined with the ${rival.replace(/\b\w/g, (c) => c.toUpperCase())}.`, unknownCompat: false };
    if (isSight(mod.name) && installed.filter(isSight).length >= MAX_SIGHTS) return { ok: false, reason: `A weapon takes at most ${MAX_SIGHTS} sight.`, unknownCompat: false };
    const compat = isCompatible(mod.name, { ...weapon, silenced: installed.some((n) => norm(n) === 'silencer') });
    if (compat === false) return { ok: false, reason: `${mod.name} does not fit this weapon.`, unknownCompat: false };
    return { ok: true, reason: '', unknownCompat: compat === null };
}

/** Slots: { used, max, sights } */
export const slots = (installed = []) => ({ used: installed.length, max: MAX_MODS, sights: installed.filter(isSight).length, maxSights: MAX_SIGHTS });

/** The availability modifier of the test: only the stage of the modification itself (no market, no craftsmanship). null = unknown availability. */
export function testModifier(availability) {
    const v = AVAILABILITY_MODIFIER[norm(availability)];
    return v === undefined ? null : v;
}

/** The chance of a test: target number (clamped 1..100 like the roll) and the real chance in percent (01 always succeeds, 100 always fails) */
export function chance({ skill, modifier = 0 }) {
    const target = Math.max(0, Math.min(100, Math.trunc(Number(skill) || 0) + Math.trunc(Number(modifier) || 0)));
    const hits = Math.max(0, Math.min(100, target)) - (target >= 100 ? 1 : 0);
    // 1 always succeeds, 100 always fails
    return { target, percent: Math.max(1, Math.min(99, hits || 1)) };
}

/**
 * The result of fitting it yourself. `ruleDof` = degrees of failure by the rule (1 = failed by less than ten).
 * @returns {{fitted:boolean, destroyed:boolean, weapon: null|'unreliable'|'loseReliable', text:string}}
 */
export function selfFit({ success, ruleDof = 1, weaponSpecial = {} }) {
    if (success) return { fitted: true, destroyed: false, weapon: null, text: 'Fitted.' };
    if (!(Number(ruleDof) >= 2)) return { fitted: false, destroyed: true, weapon: null, text: 'Failed: the modification is destroyed.' };
    if (weaponSpecial.reliable) return { fitted: false, destroyed: true, weapon: 'loseReliable', text: 'Failed badly: the modification is destroyed and the weapon loses Reliable.' };
    return { fitted: false, destroyed: true, weapon: weaponSpecial.unreliable ? null : 'unreliable', text: weaponSpecial.unreliable ? 'Failed badly: the modification is destroyed (the weapon is Unreliable already).' : 'Failed badly: the modification is destroyed and the weapon becomes Unreliable.' };
}

/** The result of removing it yourself */
export const selfRemove = ({ success }) => (success ? { returned: true, destroyed: false, text: 'Removed: the parts are kept.' } : { returned: false, destroyed: true, text: 'Failed: the parts are destroyed.' });

/** The new `special` of the weapon after a bad failure (the original values stay in the flag `modDamage` for the record) */
export function applyWeaponDamage(special = {}, change) {
    const s = { ...special };
    if (change === 'unreliable') s.unreliable = true;
    if (change === 'loseReliable') { delete s.reliable; s.reliable = false; }
    return s;
}

/**
 * House rule of Dark Maledictum (table's decision): fitting, removing and repairing a weapon may be done with Trade (Armourer) at +10 or with
 * Tech-Use at +-0. The availability modifier of a modification comes on top (repairs have none). The better chance is preselected.
 * @param skills { armourer: number|null, techUse: number|null } current skill values (null = the character has no such skill)
 * @returns {Array<{id,key,spec,label,bonus,skill,modifier,target,percent,best}>} best first
 */
export const SKILL_BONUS = Object.freeze({ armourer: 10, techUse: 0 });
export function skillOptions({ skills = {}, availabilityModifier = 0 }) {
    const defs = [
        { id: 'armourer', key: 'trade', spec: 'armourer', label: 'Trade (Armourer)' },
        { id: 'techUse', key: 'techUse', spec: undefined, label: 'Tech-Use' },
    ];
    const list = defs.filter((d) => skills[d.id] !== null && skills[d.id] !== undefined).map((d) => {
        const bonus = SKILL_BONUS[d.id];
        const modifier = bonus + (Number(availabilityModifier) || 0);
        return { ...d, bonus, skill: skills[d.id], modifier, ...chance({ skill: skills[d.id], modifier }) };
    });
    list.sort((a, b) => b.percent - a.percent || b.bonus - a.bonus);
    return list.map((o, i) => ({ ...o, best: i === 0 }));
}
