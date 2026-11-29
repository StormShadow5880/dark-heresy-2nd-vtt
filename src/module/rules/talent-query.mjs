/**
 * Asking an actor for talents (pure). A talent item is called "Name" or "Name (Specialisation)", the specialisation may list several values
 * ("Two-Weapon Wielder (Melee, Ranged)"). Names are compared normalised, never by a display translation.
 */
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "Two-Weapon Wielder (Melee, Ranged)" -> { base: 'twoweaponwielder', specs: ['melee','ranged'] } */
export function parseTalent(name) {
    const m = /^(.*?)\s*\((.*)\)\s*$/.exec(String(name ?? ''));
    if (!m) return { base: norm(name), specs: [] };
    return { base: norm(m[1]), specs: m[2].split(/[,;/]/).map(norm).filter(Boolean) };
}

/** The talents of an actor, parsed once: [{ base, specs }] */
export function talentsOf(items) {
    return [...(items ?? [])].filter((i) => i.type === 'talent').map((i) => parseTalent(i.name));
}

/** Does the actor have the talent? With `spec` the specialisation has to be one of the listed ones (a talent without specialisations never matches a spec). */
export function hasTalent(talents, name, spec = null) {
    const base = norm(name);
    const wanted = spec == null ? null : norm(spec);
    return talents.some((t) => t.base === base && (wanted === null || t.specs.includes(wanted)));
}

/** The specialisations the actor has of a talent (normalised), e.g. the groups of Hatred */
export function specsOf(talents, name) {
    const base = norm(name);
    return talents.filter((t) => t.base === base).flatMap((t) => t.specs);
}

/** The traits of an actor as a normalised set */
export const traitSet = (items) => new Set([...(items ?? [])].filter((i) => i.type === 'trait').map((i) => norm(i.name)));
