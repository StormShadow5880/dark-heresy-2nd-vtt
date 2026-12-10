/**
 * Combat actions for the Argon HUD module, grouped by cost. Pure rules, no Foundry access.
 * `choices` are the rows of actionChoices() in combat/action-account.mjs: { value, label, cost }.
 */

/** Half Actions (and free ones) in one list, Full Actions in the other; each sorted by name */
export function groupActions(choices = []) {
    const rows = choices.map((c) => ({ name: c.value, cost: Number(c.cost) || 0 }));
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
