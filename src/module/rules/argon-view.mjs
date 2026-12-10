/**
 * Data for the Argon combat HUD (module Enhanced Combat HUD). Pure functions, no Foundry access, so they can be tested.
 * The HUD only shows what the actor already has; the rolls themselves stay in the actor (rollSkill, rollCharacteristic, rollItem).
 */

const num = (v) => Number(v) || 0;

/** Counter values for the portrait: Wounds, Fate, Fatigue. A counter the actor does not have is left out. */
export function portraitStats(system) {
    const stats = [];
    const add = (key, c, { hideEmptyMax = false } = {}) => {
        if (!c) return;
        if (hideEmptyMax && !num(c.max) && !num(c.value)) return;
        stats.push({ key, value: num(c.value), max: num(c.max) });
    };
    add('wounds', system?.wounds);
    add('fate', system?.fate, { hideEmptyMax: true });
    add('fatigue', system?.fatigue, { hideEmptyMax: true });
    return stats;
}

/** Characteristics for the drawer, in the order of the actor */
export function characteristicList(characteristics) {
    return Object.entries(characteristics ?? {}).map(([key, c]) => ({
        key,
        short: c.short ?? key,
        label: c.label ?? key,
        total: num(c.total),
    }));
}

/** Skills for the drawer. A specialist skill (Lore, Trade, …) is listed once per speciality; without one it is not listed. */
export function skillList(skills) {
    const list = [];
    for (const [key, skill] of Object.entries(skills ?? {})) {
        if (skill.isSpecialist) {
            for (const [specKey, spec] of Object.entries(skill.specialities ?? {})) {
                list.push({ key, spec: specKey, label: `${skill.label}: ${spec.label ?? specKey}`, target: num(spec.current) });
            }
        } else {
            list.push({ key, spec: null, label: skill.label ?? key, target: num(skill.current) });
        }
    }
    return list.sort((a, b) => a.label.localeCompare(b.label));
}

/** Drawn weapons of the actor (the roll refuses a weapon that is not drawn) */
export function weaponList(items) {
    return [...(items ?? [])].filter((i) => i.type === 'weapon' && i.system?.equipped).map(toButton);
}

export function psychicPowerList(items) {
    return [...(items ?? [])].filter((i) => i.type === 'psychicPower').map(toButton);
}

const toButton = (i) => ({ id: i.id, name: i.name, img: i.img });

/** Is this actor type shown in the HUD? */
export const SUPPORTED_ACTOR_TYPES = ['acolyte', 'npc'];

/** Reaction skills offered in the reaction panel */
export const REACTION_SKILLS = ['dodge', 'parry'];
