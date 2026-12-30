/**
 * Which skills may be used for Analysis and Interaction Attack (house rules, pure). Only LEARNED skills (rank 1 or more) with the concrete specialisation
 * are offered, never a free choice of lore. Infused Knowledge makes every Scholastic and Common Lore at least Known (rank 1) and gives +1 rule degree
 * on a success with those lores (not with Forbidden Lore); a derived rank counts as learned without a free upgrade.
 * Input is a plain snapshot: { skills: { key: { label, advance, current, charTotal, charBonus, unnatural, specs: { key: { label, advance, current } } } } }.
 */
export const ANALYSIS_SKILLS = Object.freeze([
    { key: 'forbiddenLore', spec: 'daemonology', context: 'Daemonic weakness' },
    { key: 'forbiddenLore', spec: 'xenos', context: 'Alien anatomy' },
    { key: 'scholasticLore', spec: 'tacticaImperialis', context: 'Tactics or pattern of attack' },
    { key: 'logic', spec: null, context: 'A recognisable pattern of behaviour' },
    { key: 'techUse', spec: null, context: 'Technical construction' },
    { key: 'medicae', spec: null, context: 'Biological weak point' },
    { key: 'trade', spec: 'armourer', context: 'Armour or material' },
]);

/** Interaction: user skill -> how the target answers. `char`: a characteristic test, `skill`: a skill test, `sl`: the GM sets the pairing */
export const INTERACTION_SKILLS = Object.freeze([
    { key: 'charm', counter: { char: 'willpower' }, context: 'Bind attention' },
    { key: 'deceive', counter: { skill: 'scrutiny' }, context: 'A false warning or order' },
    { key: 'intimidate', counter: { char: 'willpower' }, context: 'Intimidate an enemy' },
    { key: 'command', counter: { char: 'willpower' }, context: 'Exploit authority' },
    { key: 'techUse', counter: { skill: 'techUse', orSl: true }, context: 'Use existing technology to distract (no Haywire)', needsReason: true },
    { key: 'sleightOfHand', counter: { skill: 'awareness' }, context: 'A visible trick of distraction', needsReason: true },
]);

export const SCHOLASTIC_OR_COMMON = (key) => key === 'scholasticLore' || key === 'commonLore';
export const INFUSED_EXTRA = 1;

/** The effective value of a skill entry; with Infused Knowledge a Lore is at least Known (characteristic + 0) */
function valueOf(entry, infusedLore) {
    const learned = (Number(entry?.advance) || 0) >= 1;
    if (learned) return { learned: true, value: Number(entry.current) };
    if (infusedLore && entry) return { learned: true, value: Math.max(Number(entry.current) || 0, Number(entry.charTotal) || 0), derived: true };
    return { learned: false, value: Number(entry?.current) };
}

function pick(snapshot, key, spec, { infused = false } = {}) {
    const s = snapshot?.skills?.[key];
    if (!s) return null;
    const lore = infused && SCHOLASTIC_OR_COMMON(key);
    const entry = spec ? s.specs?.[spec] && { ...s.specs[spec], charTotal: s.charTotal } : s;
    if (!entry) return null;
    const v = valueOf(entry, lore);
    if (!v.learned) return null;
    return { key, spec: spec ?? null, label: spec ? `${s.label}: ${s.specs[spec].label ?? spec}` : s.label, value: v.value, derived: !!v.derived, charBonus: s.charBonus ?? 0, unnatural: s.unnatural ?? 0, extra: lore ? INFUSED_EXTRA : 0 };
}

export function analysisOptions(snapshot, { infused = false } = {}) {
    return ANALYSIS_SKILLS.map((a) => {
        const p = pick(snapshot, a.key, a.spec, { infused });
        return p ? { ...p, context: a.context } : null;
    }).filter(Boolean);
}

export function interactionOptions(snapshot) {
    return INTERACTION_SKILLS.map((a) => {
        const p = pick(snapshot, a.key, null);
        return p ? { ...p, context: a.context, counter: a.counter, needsReason: !!a.needsReason } : null;
    }).filter(Boolean);
}

/** Suggested difficulty of the GM for an Analysis (suggestions, the GM may change or refuse) */
export const SUGGESTED_DIFFICULTY = Object.freeze([
    { value: 10, label: 'Obvious weakness' },
    { value: 0, label: 'Ordinary enemy' },
    { value: -10, label: 'Complex' },
    { value: -20, label: 'Rare' },
    { value: -30, label: 'Almost unknown' },
]);
