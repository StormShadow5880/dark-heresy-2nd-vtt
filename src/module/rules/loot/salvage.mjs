/**
 * Salvaging defeated enemies onto the treasure board (pure): the overview rows, the three import modes and the decision per enemy.
 * Modes: 'auto' (damage by the house table), 'manual' (the GM sets the state per item, nothing is rolled), 'none' (take over as it is, nothing is repaired).
 */
import { HARMLESS, isCause } from './damage-table.mjs';
import { zoneOfLocation, ZONES } from './zones.mjs';

export const MODES = Object.freeze(['auto', 'manual', 'none']);
export const DEFAULT_MODE = 'auto';

/**
 * Status of one overview row
 *  'auto'    cause known and (zone known or area): one click processes it
 *  'harmless' poison / mental: no damage at all
 *  'review'  cause or zone unknown: the GM decides in the overview
 *  'skip'    the GM chose "take over without damage"
 */
export function rowStatus({ cause = null, zone = null, area = false, skip = false } = {}) {
    if (skip) return 'skip';
    if (!isCause(cause)) return 'review';
    if (HARMLESS.includes(cause)) return 'harmless';
    return area || ZONES.includes(zone) ? 'auto' : 'review';
}

/** The overview row of one enemy from its public record (or nothing: a defeated enemy of the time before the system) */
export function overviewRow({ tokenName, record = null, processed = false } = {}) {
    const zone = zoneOfLocation(record?.hitLocation);
    const area = record?.areaOfEffect === true;
    const cause = isCause(record?.lootCause) ? record.lootCause : null;
    return {
        tokenName, hasRecord: !!record, cause, zone, area, skip: false,
        weaponName: record?.weaponName ?? null, hitLocation: record?.hitLocation ?? null,
        processed: !!processed,
        status: rowStatus({ cause, zone, area }),
    };
}

/** The GM's edit of a row (cause, zone, area, skip): the status follows */
export function editRow(row, patch = {}) {
    const next = { ...row, ...patch };
    if (patch.zone !== undefined && patch.zone !== null && !ZONES.includes(patch.zone)) next.zone = null;
    if (patch.cause !== undefined && !isCause(patch.cause)) next.cause = null;
    next.status = rowStatus(next);
    return next;
}

/** Everything can go through with one click when no row needs a review */
export const oneClick = (rows) => rows.length > 0 && rows.every((r) => r.status !== 'review');

/** Keys of lines that are NOT added again: already on the board, or already distributed earlier */
export function alreadyTaken(lines, boardKeys = new Set(), doneKeys = new Set()) {
    return lines.filter((l) => l.originKey && (boardKeys.has(l.originKey) || doneKeys.has(l.originKey))).map((l) => l.originKey);
}

export function withoutTaken(lines, boardKeys, doneKeys) {
    const skip = new Set(alreadyTaken(lines, boardKeys, doneKeys));
    return lines.filter((l) => !skip.has(l.originKey));
}
