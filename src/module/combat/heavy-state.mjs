/**
 * Heavy (X): the actor side (rules/heavy.mjs has the rule). Everything is read when it is asked for, from the current effective Strength Bonus
 * of the actor (natural bonus, Unnatural Strength, active powers, implants ... as the actor calculates it): nothing is stored or written
 * into base values.
 */
import * as H from '../rules/heavy.mjs';
import * as B from '../rules/bracing.mjs';
import { isBracedWith } from '../rules/bracing.mjs';
import { grants, getDefaults as getItemEffectDefaults } from '../rules/item-effects.mjs';

/** The effective Strength Bonus of an actor; null when it is not known */
export function strengthBonusOf(actor) {
    const v = actor?.characteristics?.strength?.bonus ?? actor?.system?.characteristics?.strength?.bonus;
    return Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : null;
}

const toItems = (actor) => [...(actor?.items ?? [])].filter((i) => !i.isNestedItem?.());

const SCOPE = 'dark-heresy-2nd';
export const BRACE_FLAG = 'bracedWeapon';

/** Whether this actor currently has this weapon braced (the Brace Heavy Weapon action; moving ends it) */
export const isBraced = (actor, weapon) => isBracedWith(actor?.getFlag?.(SCOPE, BRACE_FLAG) ?? '', weapon);

/** Armour that is worn and counts as braced always (Auto-Stabilised: data op `braced`) */
export const autoBracedBy = (actor) => grants(toItems(actor), getItemEffectDefaults(), 'braced');

/** Support of a ranged weapon of this actor: braced (the action or a dialog choice), Auto-Stabilised armour, Bulging Biceps, active Suspensors */
export function weaponExemptionOptions(actor, weapon, { braced = false } = {}) {
    const mods = [...(weapon?.items ?? [])].filter((i) => i.type === 'weaponModification' && (i.system?.equipped || i.system?.enabled));
    return {
        braced: !!braced || isBraced(actor, weapon),
        // the trait Auto-stabilized: always counts as braced (NPCs and creatures); worn armour with the same effect is the line above
        autoBraced: autoBracedBy(actor).length > 0 || [...(actor?.items ?? [])].some((i) => i.type === 'trait' && /^auto-?stabili[sz]ed$/i.test(String(i.name ?? '').trim())),
        suspensors: mods.some((m) => m.name === 'Suspensors'),
        bulgingBiceps: !!actor?.hasTalent?.('Bulging Biceps'),
    };
}

/** The bracing of a weapon (rules/bracing.mjs): { heavyClass, supported, by } */
export function weaponSupport(actor, weapon, { braced = false } = {}) {
    return B.support(weapon, weaponExemptionOptions(actor, weapon, { braced }));
}

/**
 * The Heavy status of a weapon for its wielder: { x, sb, state, penalty, exempt, unbraced }. An unsupported Heavy-class weapon takes only the
 * -30 Ballistic Skill of the missing support (state 'unbraced'): Heavy (X) is never added to it.
 */
export function weaponStatus(actor, weapon, { braced = false } = {}) {
    const opts = weaponExemptionOptions(actor, weapon, { braced });
    const st = H.status(weapon, strengthBonusOf(actor), { exemptions: H.exemptions(weapon, opts) });
    return B.merge(st, B.support(weapon, opts));
}

/** The worn armour: { penalty, worst, list, below } */
export const armourStatus = (actor) => H.armourStatus(toItems(actor), strengthBonusOf(actor));

/** The modifier from worn armour for a test of this characteristic key ('agility', ...) */
export const armourModifier = (actor, charKey) => H.armourModifier(toItems(actor), strengthBonusOf(actor), charKey);

/** The status of any item for a buyer / owner (null actor: only the requirement) */
export const itemStatus = (actor, item) => H.status(item, actor ? strengthBonusOf(actor) : null);

const T = (key, fallback, data = {}) => {
    const full = `DH2.Heavy.${key}`;
    const text = globalThis.game?.i18n?.has?.(full) ? game.i18n.format(full, data) : null;
    return text ?? fallback.replace(/\{(\w+)\}/g, (_, k) => data[k] ?? '');
};

/** Text for sheets and tooltips (localised) */
export function statusText(st) {
    if (!st || st.state === 'none') return '';
    const head = T('Name', 'Heavy ({x})', { x: st.x });
    switch (st.state) {
        case 'unbraced': return `${T('Unbraced', 'Not braced: {p} to Ballistic Skill, no Semi-Auto or Full Auto Burst', { p: st.penalty })}${st.x ? ` (${head})` : ''}`;
        case 'unknown': return `${head}: ${T('Needs', 'needs Strength Bonus {x}', { x: st.x })}`;
        case 'met': return `${head}: ${T('Met', 'Strength Bonus {sb}/{x}, no penalty', { sb: st.sb, x: st.x })}`;
        case 'exempt': return `${head}: ${T('Exempt', 'Strength Bonus {sb}/{x}, ignored ({why})', { sb: st.sb, x: st.x, why: T(`Why.${st.exempt}`, st.exempt) })}`;
        default: return `${head}: ${T('Below', 'Strength Bonus {sb}/{x}, {p} to tests', { sb: st.sb, x: st.x, p: st.penalty })}`;
    }
}
