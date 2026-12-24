/**
 * Effects of ordinary items (pure, no Foundry): ONE source, the list `system.effects` of the item, authored in src/data/item-effects.yml
 * (the build writes it into the compendium items of the listed packs). The code never looks at item names.
 *
 * effect = one of
 *   { op: 'test-bonus', value: N, skills?: [skillKey], specs?: [specialityKey], chars?: [characteristicKey], condition?, equipped?: true, quality?: ['Poor'|'Common'|'Good'|'Best'], label? }
 *        a bonus (or penalty) on a test of one of these skills / characteristics while the item is owned.
 *        Without `condition` the bonus is simply on (pre-ticked in the roll dialog); with a `condition` the player ticks it by hand, because
 *        only a human can judge it ("only against gas", "whilst connected"). It is never applied silently.
 *   { op: 'carry-bonus', value: N, equipped?: true }   raises the carrying capacity (max encumbrance) of the owner by N kg while the item is owned (and equipped, if asked)
 *   { op: 'braced', equipped?: true }   the owner counts as braced for Heavy-class ranged weapons (Auto-Stabilised), rules/bracing.mjs
 *   { op: 'manual', text }   no automation, shown as a note
 * Every effect may carry `verified` ('derived' = taken from the compendium text of the item).
 * The effects that count for an item: the compendium definition of its NAME (so a corrected value reaches every copy), unless the copy is
 * marked `flags.dark-heresy-2nd.customEffects` or no definition exists (then the copy's own list).
 */
const SCOPE = 'dark-heresy-2nd';
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function effectsOf(item, defaults = new Map()) {
    const own = Array.isArray(item?.system?.effects) ? item.system.effects : [];
    if (item?.flags?.[SCOPE]?.customEffects) return own;
    return defaults.get(item?.name) ?? own;
}

/**
 * The test bonuses that apply to this test, in the shape the roll dialog uses (rules/item-bonuses.mjs):
 * { id, item, modifier, condition, preset }
 * @param items the owned items (weapons' nested modifications are not looked at here)
 */
export function testBonuses(items = [], defaults = new Map(), { skillKey = null, specKey = null, charKey = null } = {}) {
    const out = [];
    for (const item of items) {
        effectsOf(item, defaults).forEach((e, i) => {
            if (e.op !== 'test-bonus') return;
            const bySkill = skillKey && (e.skills ?? []).includes(skillKey) && (!e.specs || (specKey && e.specs.includes(specKey)));
            const byChar = !skillKey && charKey && (e.chars ?? []).includes(charKey);
            if (!bySkill && !byChar) return;
            if (e.quality && !e.quality.includes(item.system?.craftsmanship ?? 'Common')) return; // craftsmanship-dependent (cybernetics)
            if (e.equipped && !item.system?.equipped) return; // worn armour and fields count only while worn / switched on
            out.push({ id: `fx:${item.id ?? item.name}:${i}`, item: item.name, modifier: num(e.value), condition: e.condition ?? '', preset: !e.condition, label: e.label ?? item.name });
        });
    }
    return out;
}

/** The carrying capacity the owned items add (op carry-bonus): { total, from: [{ item, value }] } */
export function carryBonus(items = [], defaults = new Map()) {
    const from = [];
    for (const item of items) {
        for (const e of effectsOf(item, defaults)) {
            if (e.op !== 'carry-bonus' || (e.equipped && !item.system?.equipped)) continue;
            from.push({ item: item.name, value: num(e.value) });
        }
    }
    return { total: from.reduce((n, f) => n + f.value, 0), from };
}

/** The names of the worn / owned items that carry this op (op `braced`: counts as braced always, only while the item is equipped) */
export function grants(items = [], defaults = new Map(), op) {
    return items.filter((item) => effectsOf(item, defaults).some((e) => e.op === op && (!e.equipped || item.system?.equipped))).map((i) => i.name);
}

export function validate(e) {
    const bad = [];
    if (e.op === 'test-bonus') {
        if (!Number.isFinite(Number(e.value))) bad.push('test-bonus: value is not a number');
        if (!(e.skills?.length || e.chars?.length)) bad.push('test-bonus: needs skills or chars');
        if (e.specs && !e.skills?.length) bad.push('test-bonus: specs need skills');
        if (e.quality && !(Array.isArray(e.quality) && e.quality.every((q) => ['Poor', 'Common', 'Good', 'Best'].includes(q)))) bad.push('test-bonus: quality must list Poor / Common / Good / Best');
    } else if (e.op === 'carry-bonus') {
        if (!Number.isFinite(Number(e.value))) bad.push('carry-bonus: value is not a number');
    } else if (e.op === 'braced') {
        // no value: the owner counts as braced for Heavy-class ranged weapons (rules/bracing.mjs)
    } else if (e.op === 'manual') {
        if (!e.text) bad.push('manual: text missing');
    } else bad.push(`unknown op ${e.op}`);
    return bad;
}

export const describe = (e) => (e.op === 'braced' ? 'counts as braced (Heavy weapons)' : e.op === 'carry-bonus' ? `+${num(e.value)} kg carrying capacity` : e.op === 'test-bonus' ? `${num(e.value) >= 0 ? '+' : ''}${num(e.value)} to ${[...(e.skills ?? []), ...(e.chars ?? [])].join(', ')}${e.condition ? ` (${e.condition})` : ''}${e.quality ? ` [${e.quality.join(' / ')} only]` : ''}` : e.text ?? '');

let defaults = new Map();
export const getDefaults = () => defaults;
export const setDefaults = (m) => { defaults = m; };
/** Packs whose items carry `system.effects` from src/data/item-effects.yml */
export const EFFECT_PACKS = Object.freeze(['cybernetics', 'tools', 'traits', 'armour']);
export async function loadItemEffectDefaults() {
    const map = new Map();
    for (const name of EFFECT_PACKS) {
        const pack = globalThis.game?.packs?.get(`${SCOPE}.${name}`);
        if (!pack) continue;
        const index = await pack.getIndex({ fields: ['system.effects'] });
        for (const entry of index) if (Array.isArray(entry.system?.effects) && entry.system.effects.length) map.set(entry.name, entry.system.effects);
    }
    defaults = map;
}
