/**
 * Which characteristic a skill test uses.
 *
 * - STANDARD: the first entry of the skill's `characteristics` list in the system data (template.json). For every skill of the
 *   data it equals the default of `skill.characteristic`.
 * - LISTED alternatives: the other entries of that list (the alternatives the skill list names).
 * - OTHER: any further characteristic, available for special rules or a decision of the GM. It is not presented as listed.
 * - GM OVERRIDE: a stored `skill.characteristic` that differs from the standard (set by the former dropdown or by the GM).
 *   It is kept as it is and counts as the default of the test, but it is marked as an override.
 * The choice for one test never changes the stored data, the skill rank, the aptitudes or the XP costs.
 */

/** The standard characteristic (short name) of a skill */
export function standardShort(skill) {
    return skill?.characteristics?.[0] ?? skill?.characteristic ?? '';
}

/** A stored value that differs from the standard is a GM override (never deleted or rewritten here) */
export function overrideShort(skill) {
    const stored = skill?.characteristic;
    return stored && stored !== standardShort(skill) ? stored : null;
}

/** The characteristic a normal test uses: the override when there is one, otherwise the standard */
export function defaultShort(skill) {
    return overrideShort(skill) ?? standardShort(skill);
}

/**
 * The choices of the roll dialog.
 * @param skill { characteristics: string[], characteristic?: string }
 * @param all [{ key, short, label, total }] every characteristic of the actor (total with fatigue and effects)
 * @returns {{ standard:string, default:string, override:string|null, options:{short,key,label,total,kind,selected}[] }}
 */
export function characteristicChoices(skill, all, talentAlternatives = {}) {
    const standard = standardShort(skill);
    const override = overrideShort(skill);
    const def = defaultShort(skill);
    const listed = new Set(skill?.characteristics ?? []);
    const options = (all ?? []).map((c) => {
        let kind = 'other';
        if (c.short === standard) kind = 'standard';
        else if (talentAlternatives[c.short]) kind = 'talent';
        else if (listed.has(c.short)) kind = 'listed';
        return { ...c, kind, talent: talentAlternatives[c.short] ?? '', override: !!override && c.short === override, selected: c.short === def };
    });
    // the standard first, then the listed alternatives in the order of the list, then the others
    const rank = (o) => (o.kind === 'standard' ? 0 : o.kind === 'talent' ? 0.5 : o.kind === 'listed' ? 1 + (skill.characteristics ?? []).indexOf(o.short) : 100);
    options.sort((a, b) => rank(a) - rank(b));
    return { standard, default: def, override, options };
}

/** Text of an option in the dialog */
export function optionText(o) {
    const tag = o.override ? ' – GM override' : o.kind === 'standard' ? ' – standard' : o.kind === 'talent' ? ` – ${o.talent}` : o.kind === 'listed' ? ' – listed alternative' : ' – GM decision';
    return `${o.label} (${o.total})${tag}`;
}

/** "Athletics (Toughness)" */
export function rollLabel(skillLabel, characteristicLabel) {
    return characteristicLabel ? `${skillLabel} (${characteristicLabel})` : skillLabel;
}

/** The base of the test: the chosen characteristic plus the training value of the skill (rank bonus unchanged) */
export function baseFor(characteristicTotal, trainingValue) {
    return (Number(characteristicTotal) || 0) + (Number(trainingValue) || 0);
}

/** The note on the chat card, only when the characteristic is not the standard one */
export function choiceNote(choice, chosenShort) {
    if (!choice || chosenShort === choice.standard) return '';
    const o = choice.options.find((x) => x.short === chosenShort);
    if (!o) return '';
    if (choice.override && chosenShort === choice.override) return `${o.label}: GM override (standard ${choice.standard})`;
    if (o.kind === 'talent') return `${o.label}: ${o.talent}, this test only`;
    return o.kind === 'listed' ? `${o.label}: listed alternative, this test only` : `${o.label}: decision of the GM, this test only`;
}
