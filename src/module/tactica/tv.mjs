/**
 * Tactica Imperialis: where a Threat Value comes from (pure).
 * Order: SL value (separate, stored per UUID in the private GM journal) > campaign entry on the actor (system.threatLevel > 0)
 * > nothing. A rulebook origin exists only for entries of the official reference list (src/data/tactica-reference.json); a number
 * alone never proves an official source. An unrated actor stays unrated (null), it is never counted as 0.
 */
import { normalizeRole, normalizeTv } from './encounter.mjs';

export const ORIGIN_KEYS = Object.freeze(['rulebook', 'campaign', 'manual', 'estimate']);

/**
 * @param d.override { tv, role, source: 'manual'|'estimate' } | undefined  the separate SL value
 * @param d.systemTv number|null|undefined   system.threatLevel of the actor (0 = nothing entered)
 * @param d.systemRole string                system.type of the actor ('troop' | 'elite' | 'master' | free text)
 * @param d.reference { tv, role, source, page } | undefined  official reference profile for this actor
 * @param d.validated { tv, origin } | undefined  the value validated on the actor (matches system.threatLevel): it beats the separate SL value
 *        so the sheet, the plan and the database always show the same number
 */
export function resolveTv({ override, systemTv, systemRole, reference, validated } = {}) {
    const original = Number(systemTv) > 0 ? Number(systemTv) : null;
    const role = normalizeRole(override?.role) ?? normalizeRole(systemRole);
    if (validated && original !== null && Number(validated.tv) === original) {
        return { tv: original, role, origin: validated.origin === 'manual' ? 'manual' : validated.origin === 'estimate' ? 'estimate' : 'rulebook', original, overridden: false, validated: true, source: '' };
    }
    if (override && override.tv !== undefined && override.tv !== null && normalizeTv(override.tv) !== null) {
        return { tv: normalizeTv(override.tv), role, origin: override.source === 'estimate' ? 'estimate' : 'manual', original, overridden: true, source: '' };
    }
    if (reference && normalizeTv(reference.tv) !== null && original === normalizeTv(reference.tv)) {
        return { tv: original, role: normalizeRole(reference.role) ?? role, origin: 'rulebook', original, overridden: false, source: `${reference.source ?? ''}${reference.page ? ` p. ${reference.page}` : ''}`.trim() };
    }
    if (original !== null) return { tv: original, role, origin: 'campaign', original, overridden: false, source: '' };
    return { tv: null, role, origin: null, original: null, overridden: false, source: '' };
}

/** Role override separate from the TV: an actor can have a role without a TV */
export function resolveRoleOnly(override, systemRole) {
    return normalizeRole(override?.role) ?? normalizeRole(systemRole);
}
