/**
 * Availability audit (Phase 1b): the migration of EXISTING local market modifiers to the eleven-stage scale (decision of the GM).
 * One old market tier is worth about two to three new stages, so existing `steps` modifiers are multiplied by 2 (-1 -> -2, +2 -> +4).
 * - pure: never mutates its input; idempotent: a modifier carries the marker `unit: 'stage'` after the migration and is skipped the second time;
 * - only mode `steps` is touched. `fixedTier` modifiers name one of the four old tiers and need a decision (reported, NOT changed);
 * - the craftsmanship modifiers (Poor -1, Good +2, Best +4) are no local modifiers and are not part of this;
 * - NOT wired into the system: Phase 2 calls it from the versioned world migration. New modifiers are written in single stages with the marker.
 * The specialisation modifiers of a world type are generated on the fly (rules/market/modifiers.mjs specialisationModifiers: -1 / +1); in Phase 2 that
 * generator must use `STEP_FACTOR` as well, or it would silently halve their effect.
 */
export const STEP_FACTOR = 2;
export const UNIT_STAGE = 'stage';

/** @returns {{ modifier, changed }} */
export function migrateModifier(modifier) {
    if (!modifier || modifier.mode !== 'steps' || modifier.unit === UNIT_STAGE) return { modifier, changed: false };
    return { modifier: { ...modifier, steps: (Number(modifier.steps) || 0) * STEP_FACTOR, unit: UNIT_STAGE }, changed: true };
}

export function migrateModifiers(modifiers = []) {
    let changed = 0;
    const out = modifiers.map((m) => {
        const r = migrateModifier(m);
        if (r.changed) changed++;
        return r.modifier;
    });
    return { modifiers: out, changed };
}

/**
 * The market state { version, locations: { id: location }, ... } of rules/market/location-model.mjs.
 * @returns {{ state, report: { migrated, locations, needsDecision: [{ locationId, modifierId, mode, tier }] } }}
 */
export function migrateState(state) {
    const report = { migrated: 0, locations: 0, needsDecision: [] };
    const locations = {};
    for (const [id, location] of Object.entries(state?.locations ?? {})) {
        const { modifiers, changed } = migrateModifiers(location.modifiers ?? []);
        for (const m of location.modifiers ?? []) if (m?.mode === 'fixedTier') report.needsDecision.push({ locationId: id, modifierId: m.id ?? null, mode: m.mode, tier: m.tier ?? null });
        if (changed) { report.migrated += changed; report.locations++; }
        locations[id] = changed ? { ...location, modifiers } : location;
    }
    return { state: { ...state, locations }, report };
}
