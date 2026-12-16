/**
 * Tactica Imperialis: the figures of the Combat Tracker row (pure). Every token counts on its own, even when several tokens use the
 * same actor. Defeated enemies are left out and counted again when they return. Wounded but able enemies count in full.
 */

/**
 * @param plan the encounter plan
 * @param combatants [{ planId, wave, entryUuid, tv: number|null, defeated: boolean, pc: boolean }]  (one per token in the combat)
 * @returns {{ groupTT, start, active, reserve, pcs, npcs, unrated }}
 */
export function trackerSummary(plan, combatants, { groupTT = null } = {}) {
    let active = 0;
    let npcs = 0;
    let pcs = 0;
    let unrated = 0;
    for (const c of combatants ?? []) {
        if (c.pc) {
            pcs += 1;
            continue;
        }
        if (c.planId !== plan.id) continue;
        if (c.defeated) continue;
        npcs += 1;
        const tv = c.tv ?? plan.entries.find((e) => e.uuid === c.entryUuid && e.wave === c.wave)?.tv ?? null;
        if (tv === null || tv === undefined) unrated += 1;
        else active += tv;
    }
    const sumOf = (w) => plan.entries.filter((e) => e.wave === w.id).reduce((s, e) => s + (e.tv ?? 0) * e.count, 0);
    const start = plan.waves.filter((w) => w.activated).reduce((s, w) => s + sumOf(w), 0);
    const reserve = plan.waves.filter((w) => !w.activated).reduce((s, w) => s + sumOf(w), 0);
    return { groupTT, start: plan.startValue ?? start, active, reserve, pcs, npcs, unrated };
}
