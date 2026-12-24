/**
 * Heavy (X) (house rule for Dark Maledictum, pure, no Foundry).
 *
 * Data (never derived from class, name, weight or source text): `system.heavy` = the Strength Bonus needed, `system.heavyUnpowered` = the
 * Strength Bonus needed by armour whose power supply is explicitly off or empty. Missing, 0 or not a number = no requirement.
 *
 * Rule: compare the CURRENT effective Strength Bonus (natural bonus, Unnatural Strength, active powers, implants, ... as the actor calculates
 * it, counted once) with X. At SB >= X nothing happens. Below:
 *  - worn armour: -20 once to every Agility based test (Dodge included); only the highest requirement counts, it is not stacked
 *  - melee weapon: -20 to Weapon Skill tests with this weapon (a Parry with it included)
 *  - ranged weapon: -20 to Ballistic Skill tests with this weapon; braced, active Suspensors or Bulging Biceps ignore it
 * Nothing is written into base values: the result is calculated before every test.
 */
export const HEAVY_PENALTY = -20;

const whole = (v) => {
    const n = Math.trunc(Number(v));
    return Number.isFinite(n) && n > 0 ? n : 0;
};

/**
 * The power state of an armour: true = on, false = off, null = unknown. `powered` is the persistent switch of the item (system.powered),
 * `charge` an optional charge value (0 = empty).
 */
export function powerState(item) {
    const s = item?.system ?? {};
    if (s.powered === false) return false;
    if (Number.isFinite(Number(s.charge)) && s.charge !== null && s.charge !== '' && Number(s.charge) <= 0 && s.powered !== true && s.chargeTracked) return false;
    if (s.powered === true) return true;
    return null;
}

/** The Strength Bonus that this item needs now (0 = none). The unpowered value replaces the base only when the power supply is explicitly off */
export function requirement(item) {
    const s = item?.system ?? {};
    const base = whole(s.heavy);
    if (item?.type === 'armour') {
        const un = whole(s.heavyUnpowered);
        if (un && powerState(item) === false) return un;
    }
    return base;
}

/** An item has a Heavy rule (shown as "Heavy (X)" even when the owner is not known) */
export const hasRequirement = (item) => requirement(item) > 0 || (item?.type === 'armour' && whole(item?.system?.heavyUnpowered) > 0);

/**
 * The status of one item for a Strength Bonus (null = unknown, e.g. no buyer chosen).
 * { x, sb, met, penalty, exempt?, state: 'none'|'unknown'|'met'|'below'|'exempt' }
 */
export function status(item, sb, { exemptions = [] } = {}) {
    const x = requirement(item);
    if (!x) return { x: 0, sb: sb ?? null, met: true, penalty: 0, state: 'none' };
    if (sb === null || sb === undefined || !Number.isFinite(Number(sb))) return { x, sb: null, met: null, penalty: 0, state: 'unknown' };
    if (Number(sb) >= x) return { x, sb: Number(sb), met: true, penalty: 0, state: 'met' };
    if (item?.type === 'weapon' && exemptions.length) return { x, sb: Number(sb), met: false, penalty: 0, state: 'exempt', exempt: exemptions[0] };
    return { x, sb: Number(sb), met: false, penalty: HEAVY_PENALTY, state: 'below' };
}

/** Exemptions of a ranged weapon: braced (a choice), active Suspensors, Bulging Biceps. [] = none (melee has none). */
export function exemptions(weapon, { braced = false, autoBraced = false, suspensors = false, bulgingBiceps = false } = {}) {
    if (!weapon || weapon.isRanged === false || String(weapon.system?.class ?? '') === 'Melee') return [];
    const out = [];
    if (braced) out.push('braced');
    if (autoBraced) out.push('autoBraced');
    if (suspensors) out.push('suspensors');
    if (bulgingBiceps) out.push('bulgingBiceps');
    return out;
}

/** Worn armour: the single penalty (the highest requirement counts) and the pieces below it */
export function armourStatus(items = [], sb) {
    const worn = items.filter((i) => i?.type === 'armour' && i.system?.equipped);
    const list = worn.map((item) => ({ item, ...status(item, sb) })).filter((s) => s.state !== 'none');
    const below = list.filter((s) => s.state === 'below');
    const worst = list.reduce((w, s) => (!w || s.x > w.x ? s : w), null);
    return { penalty: below.length ? HEAVY_PENALTY : 0, worst, list, below };
}

/** Characteristic and skill keys that count as "Agility based" */
export const isAgilityBased = (charKey) => String(charKey ?? '').toLowerCase() === 'agility';

/** The modifier of a test of this characteristic, from the worn armour (0 when none) */
export const armourModifier = (items, sb, charKey) => (isAgilityBased(charKey) ? armourStatus(items, sb).penalty : 0);

/** The modifier of an attack test with this weapon (melee: Weapon Skill, ranged: Ballistic Skill; the parry of a melee weapon uses the same) */
export function weaponModifier(weapon, sb, opts = {}) {
    return status(weapon, sb, { exemptions: exemptions(weapon, opts) }).penalty;
}

/** Short text for tooltips and sheets: "Heavy (4): Strength Bonus 3/4, -20 ..." (texts come from the language files through `t`) */
export function describe(item, sb, t = (k, d) => d.fallback) {
    const st = status(item, sb);
    if (st.state === 'none') return '';
    const head = `${t('Heavy.Name', { fallback: 'Heavy' })} (${st.x})`;
    if (st.state === 'unknown') return `${head}: ${t('Heavy.Needs', { fallback: 'needs Strength Bonus {x}', x: st.x }).replace('{x}', st.x)}`;
    if (st.state === 'met') return `${head}: SB ${st.sb}/${st.x}`;
    return `${head}: SB ${st.sb}/${st.x}, ${HEAVY_PENALTY}`;
}
