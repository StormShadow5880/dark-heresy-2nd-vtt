/**
 * Manufactorum: the migration of an existing world to the eleven availability stages (pure; the Foundry side is market/migration-service.mjs).
 * What changes:
 *  - local modifiers: `steps` x 2 (marker `unit: 'stage'`), `fixedTier` old tier -> stage (Verbreitet -> Ubiquitous, Knapp -> Scarce, Selten -> Rare,
 *    Exotisch -> Unique; the old key is kept in `legacyTier`). Idempotent: a migrated modifier is never converted again.
 *  - stored availability results and open sale offers: the label of the tier is brought to the stage key. NOTHING else of them changes
 *    (success, roll, chance, visit, time stay), so a result keeps its validity and the migration gives no free retry.
 * What is not touched (and is reported as such): craftsmanship (it is no modifier), releases, authorisations, blocks, notes, the carts (the client keeps
 * only keys; the executor validates the whole cart again at the order), favourites, items in inventories, manual overrides of the GM (fixed chance etc.).
 * The data is never changed in place: the functions return new objects; the caller writes them (after a backup, see backupBundle()).
 */
import { migrateModifiers } from './modifiers.mjs';
import { normalizeStage } from './stages.mjs';

export const MIGRATION_ID = 'eleven-stages-v1';
export const BACKUP_SCHEMA = 'dark-maledictum-market-backup/1';

const tierFields = ['tier', 'buyerTier'];

/** One stored object that carries a tier label (availability result, sale record) */
function migrateTierLabel(obj) {
    let changed = false;
    const out = { ...obj };
    for (const f of tierFields) {
        if (typeof obj?.[f] !== 'string') continue;
        const stage = normalizeStage(obj[f]);
        if (stage && stage !== obj[f]) {
            out[f] = stage;
            out[`legacy${f[0].toUpperCase()}${f.slice(1)}`] = obj[f];
            changed = true;
        }
    }
    return { value: changed ? out : obj, changed };
}

/**
 * @param data { state, availability, sales }  state = the market state with the whole locations (public + private part)
 * @returns {{ data, report }} report counts what was (or would be) changed; `data` is a new object
 */
export function migrateWorld({ state, availability, sales }) {
    const report = {
        id: MIGRATION_ID,
        locations: { total: 0, changed: 0 },
        modifiers: { total: 0, stepsMigrated: 0, fixedTierMigrated: 0, fixedTierByTier: {}, alreadyMigrated: 0, unknownFixedTier: [] },
        availability: { areas: 0, entries: 0, relabelled: 0, resultsKept: 0 },
        sales: { records: 0, relabelled: 0 },
        untouched: { releases: 0, authorizations: 0, blockedItems: 0, blockedCategories: 0, activeRetryWindows: 0 },
    };
    const locations = {};
    for (const [id, loc] of Object.entries(state?.locations ?? {})) {
        report.locations.total++;
        const mods = loc.modifiers ?? [];
        report.modifiers.total += mods.length;
        for (const m of mods) {
            const legacySteps = m?.mode === 'steps' && m.unit !== 'stage';
            const legacyFixed = m?.mode === 'fixedTier' && m.unit !== 'stage';
            if (legacySteps) report.modifiers.stepsMigrated++;
            else if (legacyFixed) {
                if (normalizeStage(m.tier)) {
                    report.modifiers.fixedTierMigrated++;
                    report.modifiers.fixedTierByTier[m.tier] = (report.modifiers.fixedTierByTier[m.tier] ?? 0) + 1;
                } else report.modifiers.unknownFixedTier.push({ locationId: id, modifierId: m.id ?? null, tier: m.tier ?? null });
            } else if (m?.mode === 'steps' || m?.mode === 'fixedTier') report.modifiers.alreadyMigrated++;
        }
        const { modifiers, changed } = migrateModifiers(mods);
        if (changed) report.locations.changed++;
        report.untouched.releases += (loc.releasedItems ?? []).length;
        report.untouched.authorizations += (loc.authorizations ?? []).length;
        report.untouched.blockedItems += (loc.blockedItems ?? []).length;
        report.untouched.blockedCategories += (loc.blockedCategories ?? []).length;
        locations[id] = changed ? { ...loc, modifiers } : loc;
    }

    const areas = {};
    for (const [areaId, entries] of Object.entries(availability?.areas ?? {})) {
        report.availability.areas++;
        const next = {};
        for (const [key, entry] of Object.entries(entries ?? {})) {
            report.availability.entries++;
            const r = migrateTierLabel(entry);
            if (r.changed) report.availability.relabelled++;
            if (entry?.success !== undefined) report.availability.resultsKept++;
            if (entry?.success === false) report.untouched.activeRetryWindows++;
            next[key] = r.value;
        }
        areas[areaId] = next;
    }

    const records = {};
    for (const [id, rec] of Object.entries(sales?.records ?? {})) {
        report.sales.records++;
        const r = migrateTierLabel(rec);
        if (r.changed) report.sales.relabelled++;
        records[id] = r.value;
    }

    const migrated = {
        state: state ? { ...state, version: 2, locations, migration: { id: MIGRATION_ID } } : state,
        availability: availability ? { ...availability, areas } : availability,
        sales: sales ? { ...sales, records } : sales,
    };
    return { data: migrated, report };
}

/** Is there anything to do? (a world that was migrated before, or an empty one, needs nothing) */
export function needsMigration(report) {
    return report.modifiers.stepsMigrated + report.modifiers.fixedTierMigrated + report.availability.relabelled + report.sales.relabelled > 0;
}

/** The invariants of a correct migration, checked before anything is written. @returns string[] problems (empty = fine) */
export function verifyMigration(before, after) {
    const problems = [];
    for (const [areaId, entries] of Object.entries(before.availability?.areas ?? {})) {
        for (const [key, e] of Object.entries(entries ?? {})) {
            const n = after.availability?.areas?.[areaId]?.[key];
            if (!n) problems.push(`result lost: ${areaId}/${key}`);
            else for (const f of ['success', 'roll', 'chance', 'visitId', 'attemptedAt', 'by']) if (n[f] !== e[f]) problems.push(`result changed (${f}): ${areaId}/${key}`);
        }
    }
    for (const [id, loc] of Object.entries(before.state?.locations ?? {})) {
        const n = after.state?.locations?.[id];
        if (!n) problems.push(`location lost: ${id}`);
        else for (const f of ['releasedItems', 'authorizations', 'blockedItems', 'blockedCategories', 'gmNotes', 'tradeEnabled', 'marketProfile']) if (JSON.stringify(n[f]) !== JSON.stringify(loc[f])) problems.push(`location field changed (${f}): ${id}`);
        const a = loc.modifiers ?? [];
        const b = n?.modifiers ?? [];
        if (a.length !== b.length) problems.push(`modifier count changed: ${id}`);
    }
    for (const [id, rec] of Object.entries(before.sales?.records ?? {})) {
        const n = after.sales?.records?.[id];
        if (!n) problems.push(`sale record lost: ${id}`);
        else for (const f of ['status', 'unit', 'pushes', 'attemptedAt', 'visitId']) if (n[f] !== rec[f]) problems.push(`sale record changed (${f}): ${id}`);
    }
    return problems;
}

/** A restorable backup of exactly the data the migration touches */
export function backupBundle(data, { at = null, note = '' } = {}) {
    return { schema: BACKUP_SCHEMA, migration: MIGRATION_ID, at, note, data: JSON.parse(JSON.stringify({ state: data.state ?? null, availability: data.availability ?? null, sales: data.sales ?? null })) };
}

/** The data of a backup, checked; null when the bundle is not valid */
export function restoreBundle(bundle) {
    if (!bundle || bundle.schema !== BACKUP_SCHEMA || !bundle.data) return null;
    return JSON.parse(JSON.stringify(bundle.data));
}
