/**
 * Weapon modification model (pure, no Foundry): ONE source of modification effects, the list `system.effects` of the modification item,
 * authored in src/data/weapon-mod-effects.yml (the build writes it into the compendium). The code never looks at modification names.
 * The weapon is never changed: the value that counts is calculated for one situation from the weapon's base value and the effects of
 * the installed, switched-on modifications.
 *
 * effect = one of
 *   { op: 'add',  target: 'damage' | 'penetration' | 'attack' | 'dos', value: N, label?, when? }  add or subtract (dos = degrees of success)
 *   { op: 'penalty-reduce', value: N, when? }                                                   a final negative test modifier is reduced by N (never above 0)
 *   { op: 'mul',  target: 'range' | 'clip' | 'weight', value: F, round?: 'floor'|'ceil', when? } scale (rounded after each step, in install order)
 *   { op: 'flag', name: 'ignoreRangePenalty', when? }                                          a switch the rules read
 *   { op: 'special-remove', name: 'Primitive' }                                                the weapon loses this special
 *   { op: 'special-add', name: 'Toxic', level?: 2, when? }                                      the attack gets this special
 *   { op: 'charges', max: 10, unit: 'activation' | 'round' }                                   uses of the modification (state: flag modState on the installed item)
 *   { op: 'manual', text, label? }                                                             no automation: shown as a note
 * when: { actions?: [..], ranged?: bool, aim?: [10, 20], aimed?: bool, active?: bool, targetTrait?: 'Daemonic', lacksSpecial?: 'Power Field' }   all given conditions must hold
 *   active: only while the modification is switched to "active" (flag modState.active, set in the modification dialog); targetTrait: only against a target with that trait
 * Every effect may carry `verified` ('derived' = from the compendium data, 'code' = from the former hard-coded rule, 'text' = only the printed text).
 *
 * Which effects count for a modification: the compendium definition of that NAME (so a correction of the data reaches every installed copy), unless
 * the copy is marked `flags.dark-heresy-2nd.customEffects` (a GM's own item) or no definition of that name exists (then the copy's own list).
 */
export const FLAG_SCOPE = 'dark-heresy-2nd';

/** Is the modification installed and switched on? (the rule that was always used for attacks) */
export const isActive = (mod) => !!(mod?.system?.equipped || mod?.system?.enabled);

export function effectsOf(mod, defaults = new Map()) {
    const own = Array.isArray(mod?.system?.effects) ? mod.system.effects : [];
    if (mod?.flags?.[FLAG_SCOPE]?.customEffects) return own;
    return defaults.get(mod?.name) ?? own;
}

/** All effects of the active modifications, in install order, each marked with the modification it comes from */
export const stateOfMod = (mod) => ({ active: !!mod?.flags?.[FLAG_SCOPE]?.modState?.active, charges: mod?.flags?.[FLAG_SCOPE]?.modState?.charges });

export function collect(mods = [], defaults = new Map()) {
    return mods.filter(isActive).flatMap((m) => {
        const on = stateOfMod(m).active;
        // an effect that needs the modification to be active is left out while it is not
        return effectsOf(m, defaults).filter((e) => !e.when?.active || on).map((e) => ({ ...e, mod: m.name }));
    });
}

const listed = (v, x) => (Array.isArray(v) ? v.includes(x) : v === x);

export function matches(when, ctx = {}) {
    if (!when) return true;
    if (when.actions && !when.actions.includes(ctx.action)) return false;
    if (when.ranged !== undefined && !!ctx.ranged !== !!when.ranged) return false;
    if (when.aim !== undefined && !listed(when.aim, Number(ctx.aim) || 0)) return false;
    if (when.targetTrait !== undefined && !(ctx.targetTraits ?? []).map((t) => String(t).toLowerCase()).includes(String(when.targetTrait).toLowerCase())) return false;
    if (when.aimed !== undefined && (Number(ctx.aim) > 0) !== !!when.aimed) return false;
    // lacksSpecial: only while the attack does NOT have this special (Mono: nothing while a Power Field is on)
    if (when.lacksSpecial !== undefined && typeof ctx.hasSpecial === 'function' && ctx.hasSpecial(when.lacksSpecial)) return false;
    return true;
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const ROUND = { floor: Math.floor, ceil: Math.ceil };

/** Added values by label: { label: value } for attack, damage or penetration */
export function bonuses(effects, target, ctx = {}) {
    const out = {};
    for (const e of effects) {
        if (e.op !== 'add' || e.target !== target || !matches(e.when, ctx)) continue;
        const label = e.label ?? e.mod ?? target;
        out[label] = (out[label] ?? 0) + num(e.value);
    }
    return out;
}

/** The scaled value of range, clip or weight */
export function scaled(effects, target, base, ctx = {}) {
    let v = num(base);
    for (const e of effects) {
        if (e.target !== target || !matches(e.when, ctx)) continue;
        if (e.op === 'mul') {
            v *= num(e.value);
            if (ROUND[e.round]) v = ROUND[e.round](v);
        } else if (e.op === 'add' && target === 'weight') {
            v += num(e.value); // a fixed weight (Auxiliary Grenade Launcher: +2.5 kg)
        }
    }
    return v;
}

/** A final negative modifier reduced by the effects (Targeter): -30 with a reduction of 10 gives -20, -5 gives 0, +10 stays +10 */
export function penaltyBreakdown(total, effects, ctx = {}) {
    const lines = [];
    for (const effect of effects) {
        if (total >= 0) break;
        if (effect.op !== 'penalty-reduce' || !matches(effect.when, ctx)) continue;
        const value = Math.min(-total, num(effect.value));
        if (value <= 0) continue;
        lines.push({ label: effect.mod || effect.label || 'Penalty reduction', value });
        total += value;
    }
    return { total, lines };
}

export function reducePenalty(total, effects, ctx = {}) {
    return penaltyBreakdown(total, effects, ctx).total;
}

export const hasFlag = (effects, name, ctx = {}) => effects.some((e) => e.op === 'flag' && e.name === name && matches(e.when, ctx));
/** Specials the attack gets (op special-add) in this situation: [{ name, level }] */
export const addedSpecials = (effects, ctx = {}) => effects.filter((e) => e.op === 'special-add' && matches(e.when, ctx)).map((e) => ({ name: e.name, level: e.level ?? true }));
/** The charges definition of an effect list, or null */
export const chargesOf = (effects) => { const c = effects.find((e) => e.op === 'charges'); return c ? { max: num(c.max), unit: c.unit === 'round' ? 'round' : 'activation' } : null; };

export const removedSpecials = (effects, ctx = {}) => effects.filter((e) => e.op === 'special-remove' && matches(e.when, ctx)).map((e) => e.name);
export const notesOf = (effects) => effects.filter((e) => e.op === 'manual').map((e) => ({ mod: e.mod, label: e.label ?? e.mod, text: e.text ?? '' }));

/** One effect as a short text for the dialog (what the sheet does, or the note) */
export function describe(e) {
    const sign = (v) => (num(v) >= 0 ? '+' : '') + num(v);
    if (e.op === 'penalty-reduce') return `a final penalty is reduced by ${num(e.value)}`;
    if (e.op === 'add') return `${e.target} ${sign(e.value)}${e.when ? ' (conditional)' : ''}`;
    if (e.op === 'mul') return `${e.target} x${num(e.value)}${e.round ? `, rounded ${e.round === 'ceil' ? 'up' : 'down'}` : ''}`;
    if (e.op === 'flag') return e.name === 'ignoreRangePenalty' ? 'no range penalty while aiming' : e.name;
    if (e.op === 'charges') return `${num(e.max)} ${e.unit === 'round' ? 'rounds' : 'uses'}`;
    if (e.op === 'special-add') return `gains ${e.name}${e.level && e.level !== true ? ` (${e.level})` : ''}${e.when?.targetTrait ? ` against ${e.when.targetTrait}` : ''}${e.when?.active ? ' while active' : ''}`;
    if (e.op === 'special-remove') return `loses ${e.name}`;
    return e.text ?? '';
}

/** Checks one effect of the data file: returns a list of problems (empty = valid) */
export function validate(e) {
    const bad = [];
    const t = { add: ['damage', 'penetration', 'attack', 'dos', 'weight'], mul: ['range', 'clip', 'weight'] };
    if (e.op === 'add' || e.op === 'mul') {
        if (!t[e.op].includes(e.target)) bad.push(`${e.op}: unknown target ${e.target}`);
        if (!Number.isFinite(Number(e.value))) bad.push(`${e.op}: value is not a number`);
        if (e.round && !ROUND[e.round]) bad.push(`unknown rounding ${e.round}`);
    } else if (e.op === 'penalty-reduce') {
        if (!Number.isFinite(Number(e.value))) bad.push('penalty-reduce: value is not a number');
    } else if (e.op === 'charges') {
        if (!(num(e.max) > 0)) bad.push('charges: max must be above 0');
        if (e.unit && !['activation', 'round'].includes(e.unit)) bad.push(`charges: unknown unit ${e.unit}`);
    } else if (e.op === 'flag' || e.op === 'special-remove' || e.op === 'special-add') {
        if (!e.name) bad.push(`${e.op}: name missing`);
    } else if (e.op === 'manual') {
        if (!e.text) bad.push('manual: text missing');
    } else bad.push(`unknown op ${e.op}`);
    return bad;
}

/** The active effects of the modifications installed in a weapon item (nested items) */
export const effectsOfWeapon = (weapon) => collect([...(weapon?.items ?? [])].filter((i) => i.type === 'weaponModification'), defaults);

/** Compendium definitions (name -> effects) */
export async function loadWeaponModDefaults() {
    const pack = globalThis.game?.packs?.get(`${FLAG_SCOPE}.weapon-mods`);
    if (!pack) return;
    const index = await pack.getIndex({ fields: ['system.effects'] });
    const map = new Map();
    for (const entry of index) if (Array.isArray(entry.system?.effects)) map.set(entry.name, entry.system.effects);
    defaults = map;
}

let defaults = new Map();
export const setDefaults = (map) => { defaults = map; };
export const getDefaults = () => defaults;
