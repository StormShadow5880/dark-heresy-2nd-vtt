/**
 * Ammunition model (pure, no Foundry).
 *
 * ONE source of ammunition effects: the list `system.effects` of the ammunition item (authored in the compendium). The code
 * never looks at ammunition names. The weapon is never changed: the effective profile is calculated for one attack from the
 * weapon, the loaded ammunition and the situation.
 *
 * effect = one of
 *   { op: 'add',    target: 'damage' | 'penetration' | 'attack', value: number, label?, when?, perPsyRating? }   add or subtract
 *   { op: 'set',    target: 'damage' | 'penetration' | 'fireRate', value: number | string }                  replace the value
 *   { op: 'damage-type', value: 'explosive' }                                                                  change the damage type
 *   { op: 'special-add',    name: 'Tearing', level?: number }                                                  weapon special added
 *   { op: 'special-remove', name: 'Reliable' }                                                                 weapon special removed
 *   { op: 'manual', text, test? }                                                                              needs the GM (a test, a situation)
 * `when: { targetTrait: 'Machine' }` limits an effect to targets that own that trait.
 * `perPsyRating: n` multiplies the value with the Psy Rating of the attacker.
 * Every effect may carry `verified` ('derived' = taken from the compendium data, 'code' = taken from the former hard-coded
 * rule, 'text' = only the printed text, nothing else is known).
 */

export const TARGETS = ['damage', 'penetration', 'attack', 'fireRate'];

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** The effects of an ammunition item: its own list, or the compendium defaults of that name when the copy has none */
export function effectsOf(ammo, defaults = new Map()) {
    const own = ammo?.system?.effects;
    if (Array.isArray(own) && own.length) return own;
    return defaults.get(ammo?.name) ?? [];
}

const traitsOf = (actor) => new Set([...(actor?.items ?? [])].filter((i) => i.type === 'trait').map((i) => String(i.name).toLowerCase()));

const applies = (effect, ctx) => {
    if (!effect.when) return true;
    if (effect.when.targetTrait) return traitsOf(ctx.targetActor).has(String(effect.when.targetTrait).toLowerCase());
    return true;
};

/**
 * The effective profile for one attack.
 * @param base { specials: {name, level}[] } the specials of the weapon (never changed here)
 * @param effects the effects of the loaded ammunition (effectsOf)
 * @param ctx { targetActor?, psyRating? } the situation
 */
export function effectiveProfile(base, effects, ctx = {}) {
    const out = {
        damage: { set: null, add: {} },
        penetration: { set: null, add: {} },
        attack: {},
        fireRate: null,
        damageType: null,
        specials: (base?.specials ?? []).map((s) => ({ ...s })),
        notes: [], // manual effects for the GM
        applied: [],
        skipped: [],
    };
    for (const e of effects ?? []) {
        const label = e.label ?? e.name ?? e.target ?? e.op;
        if (e.op === 'manual') {
            out.notes.push({ label: e.label ?? 'Ammunition', text: e.text ?? '', test: e.test ?? '' });
            continue;
        }
        if (!applies(e, ctx)) {
            out.skipped.push({ label, reason: `target has no ${e.when.targetTrait} trait` });
            continue;
        }
        if (e.op === 'add' && ['damage', 'penetration', 'attack'].includes(e.target)) {
            const value = e.perPsyRating ? num(e.value) * num(ctx.psyRating) : num(e.value);
            if (e.target === 'attack') out.attack[label] = (out.attack[label] ?? 0) + value;
            else out[e.target].add[label] = (out[e.target].add[label] ?? 0) + value;
            out.applied.push({ label, target: e.target, value });
        } else if (e.op === 'set' && ['damage', 'penetration'].includes(e.target)) {
            out[e.target].set = e.value;
            out.applied.push({ label, target: e.target, set: e.value });
        } else if (e.op === 'set' && e.target === 'fireRate') {
            out.fireRate = num(e.value);
            out.applied.push({ label, target: 'fireRate', set: out.fireRate });
        } else if (e.op === 'damage-type') {
            out.damageType = e.value;
            out.applied.push({ label: e.label ?? 'Damage type', target: 'damageType', set: e.value });
        } else if (e.op === 'special-add') {
            // a special that is already there is not added a second time
            if (!out.specials.some((s) => s.name === e.name)) out.specials.push({ name: e.name, level: e.level ?? true });
            out.applied.push({ label: e.name, target: 'special', add: e.name });
        } else if (e.op === 'special-remove') {
            out.specials = out.specials.filter((s) => s.name !== e.name);
            out.applied.push({ label: e.name, target: 'special', remove: e.name });
        } else {
            out.skipped.push({ label, reason: `unknown effect ${e.op}/${e.target ?? ''}` });
        }
    }
    return out;
}

/** What an ammunition type does automatically and what the GM has to resolve: 'auto' | 'partial' | 'manual' | 'none' */
export function automationOf(effects) {
    const list = effects ?? [];
    const manual = list.filter((e) => e.op === 'manual').length;
    const auto = list.length - manual;
    if (!list.length) return 'none';
    if (manual && auto) return 'partial';
    return manual ? 'manual' : 'auto';
}

/* ----------------------------------------------------------------------------------------------------------------
 * Compatibility and magazines
 * ------------------------------------------------------------------------------------------------------------- */

/**
 * Can this ammunition be used in this weapon? `compat` = { types: [], names: [], nameIncludes: [] } (empty = no restriction is stated).
 * A magazine with a fixed capacity only fits a weapon with the same magazine size, so a family does not pretend free exchange.
 * @returns {{ ok: boolean, reason: string }}
 */
export function compatibility(weapon, ammo) {
    const c = ammo?.compat ?? {};
    const types = (c.types ?? []).map((t) => String(t).toLowerCase());
    const names = (c.names ?? []).map((t) => String(t).toLowerCase());
    const parts = (c.nameIncludes ?? []).map((t) => String(t).toLowerCase());
    const stated = types.length + names.length + parts.length > 0;
    const name = String(weapon?.name ?? '').toLowerCase();
    const type = String(weapon?.type ?? '').toLowerCase();
    if (stated && !(names.includes(name) || types.includes(type) || parts.some((p) => name.includes(p)))) {
        return { ok: false, reason: `${ammo.name} is not for the ${weapon?.name ?? 'weapon'}` };
    }
    const cap = num(ammo?.capacity);
    if (cap > 0 && cap !== num(weapon?.clipMax)) return { ok: false, reason: `magazine size ${cap} does not fit (${weapon?.clipMax})` };
    return { ok: true, reason: '' };
}

/** Rounds of a magazine: -1 means a full magazine of the weapon it is loaded into */
export const FULL = -1;
export const roundsOf = (mag, clipMax) => (num(mag?.rounds) === FULL || mag?.rounds === undefined || mag?.rounds === null ? num(clipMax) : Math.max(0, num(mag.rounds)));

/**
 * Plans the loading of a magazine into a weapon. The magazine moves INTO the weapon and the magazine that was loaded moves back
 * into the inventory with the rounds that are left: every magazine exists exactly once, rounds are neither lost nor doubled.
 * @param weapon { name, type, clipValue, clipMax, loaded: { name, id? } | null }
 * @param mag { id, name, rounds, capacity, compat }
 * @returns {{ ok, error?, weaponClip?, loadRounds?, returned?: { name, rounds, capacity } | null, notes: string[] }}
 */
export function planLoad(weapon, mag) {
    const notes = [];
    if (!weapon || !(num(weapon.clipMax) > 0)) return { ok: false, error: 'This weapon does not use magazines.', notes };
    const fit = compatibility(weapon, mag);
    if (!fit.ok) return { ok: false, error: fit.reason, notes };
    const rounds = roundsOf(mag, weapon.clipMax);
    if (rounds > num(weapon.clipMax)) return { ok: false, error: `${mag.name} has ${rounds} rounds, the weapon takes ${weapon.clipMax}`, notes };
    let returned = null;
    const current = Math.max(0, num(weapon.clipValue));
    if (weapon.loaded?.name || current > 0) {
        // the loaded magazine goes back (also an empty one: nothing disappears unseen)
        returned = { name: weapon.loaded?.name ?? 'Standard', rounds: current, capacity: num(weapon.clipMax) };
        notes.push(`${returned.name} (${current} rounds) goes back to the inventory`);
    }
    notes.push(`${mag.name} (${rounds} rounds) is loaded`);
    return { ok: true, weaponClip: rounds, loadRounds: rounds, returned, notes };
}

/** Plans unloading: the loaded magazine goes back with its rounds */
export function planUnload(weapon) {
    if (!weapon?.loaded?.name && !(num(weapon?.clipValue) > 0)) return { ok: false, error: 'Nothing is loaded.', returned: null };
    return { ok: true, weaponClip: 0, returned: { name: weapon.loaded?.name ?? 'Standard', rounds: Math.max(0, num(weapon.clipValue)), capacity: num(weapon.clipMax) } };
}

/** The reserve for a weapon: the compatible magazines of the inventory */
export function reserveFor(weapon, mags) {
    const fits = (mags ?? []).filter((m) => compatibility(weapon, m).ok);
    return { count: fits.length, rounds: fits.reduce((a, m) => a + roundsOf(m, weapon.clipMax), 0), mags: fits };
}
