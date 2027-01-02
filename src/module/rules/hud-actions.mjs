/**
 * Combat actions for the Argon HUD module, grouped by cost. Pure rules, no Foundry access.
 * `choices` are the rows of actionChoices() in combat/action-account.mjs: { value, label, cost }.
 */

/** Half Actions (and free ones) in one list, Full Actions in the other; each sorted by name */
export function groupActions(choices = []) {
    // `tactical`: the action opens a dialog of the system (Inspire, Frenzy, Stand Up ...), the HUD shows these
    const rows = choices.map((c) => ({ name: c.value, cost: Number(c.cost) || 0, tactical: !!c.tactical }));
    const byName = (a, b) => a.name.localeCompare(b.name);
    return {
        half: rows.filter((r) => r.cost <= 1).sort(byName),
        full: rows.filter((r) => r.cost >= 2).sort(byName),
    };
}

/** The distances of the Movement table, in metres (null when the actor has none) */
export function movementOf(system) {
    const m = system?.movement;
    if (!m) return null;
    const n = (v) => Math.max(0, Number(v) || 0);
    return { half: n(m.half), full: n(m.full), charge: n(m.charge), run: n(m.run) };
}

/**
 * The wound track for the HUD. The data model keeps the REMAINING wounds (`value`); the character sheet and the rules show DAMAGE taken,
 * counting from 0 up to the maximum (rules/wounds.mjs). The HUD shows the same: `damage / max`, then the critical damage.
 */
export function woundsForHud({ value, max, critical } = {}) {
    const m = Math.max(0, Math.floor(Number(max)) || 0);
    const v = Math.min(m, Math.max(0, Math.floor(Number(value)) || 0));
    const crit = Math.min(10, Math.max(0, Math.floor(Number(critical)) || 0));
    return { damage: m - v, max: m, remaining: v, critical: crit, dead: crit >= 10 };
}
