/**
 * Heavy (X): the actor side (rules/heavy.mjs has the rule). Everything is read when it is asked for, from the current effective Strength Bonus
 * of the actor (natural bonus, Unnatural Strength, active powers, implants ... as the actor calculates it): nothing is stored or written
 * into base values.
 */
import * as H from '../rules/heavy.mjs';

/** The effective Strength Bonus of an actor; null when it is not known */
export function strengthBonusOf(actor) {
    const v = actor?.characteristics?.strength?.bonus ?? actor?.system?.characteristics?.strength?.bonus;
    return Number.isFinite(Number(v)) && v !== null && v !== undefined ? Number(v) : null;
}

const toItems = (actor) => [...(actor?.items ?? [])].filter((i) => !i.isNestedItem?.());

/** Exceptions of a ranged weapon of this actor: active Suspensors (installed and switched on), Bulging Biceps; braced is a choice */
export function weaponExemptionOptions(actor, weapon, { braced = false } = {}) {
    const mods = [...(weapon?.items ?? [])].filter((i) => i.type === 'weaponModification' && (i.system?.equipped || i.system?.enabled));
    return {
        braced: !!braced,
        suspensors: mods.some((m) => m.name === 'Suspensors'),
        bulgingBiceps: !!actor?.hasTalent?.('Bulging Biceps'),
    };
}

/** The Heavy status of a weapon for its wielder: { x, sb, state, penalty, exempt } (state 'none' without a rule) */
export function weaponStatus(actor, weapon, { braced = false } = {}) {
    const opts = weaponExemptionOptions(actor, weapon, { braced });
    return H.status(weapon, strengthBonusOf(actor), { exemptions: H.exemptions(weapon, opts) });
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
        case 'unknown': return `${head}: ${T('Needs', 'needs Strength Bonus {x}', { x: st.x })}`;
        case 'met': return `${head}: ${T('Met', 'Strength Bonus {sb}/{x}, no penalty', { sb: st.sb, x: st.x })}`;
        case 'exempt': return `${head}: ${T('Exempt', 'Strength Bonus {sb}/{x}, ignored ({why})', { sb: st.sb, x: st.x, why: T(`Why.${st.exempt}`, st.exempt) })}`;
        default: return `${head}: ${T('Below', 'Strength Bonus {sb}/{x}, {p} to tests', { sb: st.sb, x: st.x, p: st.penalty })}`;
    }
}
