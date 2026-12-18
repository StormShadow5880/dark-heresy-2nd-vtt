/**
 * Tactica Imperialis: points table per role (pure). A second, explainable estimate next to the comparison method.
 *
 * TV = base of the role + sum over the criteria of (points per criterion x scaled value of the creature).
 * HOUSE RULE: the core rulebook has no formula for individual TVs, so nothing here is invented: base values and points are
 * FITTED to the imported official reference profiles (non-negative least squares with a small ridge term, so more of a
 * criterion never lowers the TV). Without enough profiles there is no table and no value.
 */
import { normalizeRole } from './encounter.mjs';
import { officialProfiles, familyOf, candidateCoverage, MIN_COVERAGE } from './threat.mjs';

/** The criteria of the table (value = number or null when the data is missing) */
export const CRITERIA = Object.freeze([
    { key: 'dps', value: (f) => (isNum(f?.offense?.expectedDamage) ? Number(f.offense.expectedDamage) * Math.max(1, Number(f?.economy?.attacksPerRound) || 1) : null) },
    { key: 'wounds', value: (f) => num(f?.defense?.wounds) },
    { key: 'soak', value: (f) => (isNum(f?.defense?.armour) || isNum(f?.defense?.toughnessBonus) ? (Number(f?.defense?.armour) || 0) + (Number(f?.defense?.toughnessBonus) || 0) : null) },
    { key: 'traits', value: (f) => num(f?.special?.traitCount) },
    { key: 'psy', value: (f) => num(f?.special?.psyRating, 0) },
    { key: 'fear', value: (f) => num(f?.special?.fear, 0) },
    { key: 'actions', value: (f) => (isNum(f?.economy?.extraActions) || isNum(f?.economy?.reactions) ? (Number(f?.economy?.extraActions) || 0) + (Number(f?.economy?.reactions) || 0) : null) },
]);
export const ROLES = ['troop', 'elite', 'master'];
/** Smallest reference stock for a table, and the ridge term of the fit (technical starting values) */
export const MIN_POINT_PROFILES = 10;
export const RIDGE = 1;
const ITERATIONS = 600;

function isNum(v) { return v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)); }
function num(v, fallback = null) { return isNum(v) ? Number(v) : fallback; }

/** Fit the table: { ok, base: {role: number|null}, points: {key: number}, scale: {key}, n, perRole } or { ok: false, reason } */
export function fitPoints(profiles) {
    const pool = officialProfiles(profiles);
    if (pool.length < MIN_POINT_PROFILES) return { ok: false, reason: 'few-profiles', n: pool.length };
    const scale = {};
    for (const c of CRITERIA) scale[c.key] = Math.max(0, ...pool.map((p) => c.value(p.features) ?? 0)) || 1;
    const rows = pool.map((p) => [...ROLES.map((r) => (normalizeRole(p.role) === r ? 1 : 0)), ...CRITERIA.map((c) => (c.value(p.features) ?? 0) / scale[c.key])]);
    const y = pool.map((p) => Number(p.tv));
    const k = rows[0].length;
    const w = Array(k).fill(0);
    const col = Array.from({ length: k }, (_, j) => rows.reduce((s, r) => s + r[j] * r[j], 0) + (j >= ROLES.length ? RIDGE : 0));
    for (let it = 0; it < ITERATIONS; it++) {
        let move = 0;
        for (let j = 0; j < k; j++) {
            if (col[j] === 0) continue;
            let num_ = 0;
            rows.forEach((r, i) => {
                let res = y[i];
                for (let c = 0; c < k; c++) if (c !== j) res -= r[c] * w[c];
                num_ += r[j] * res;
            });
            let v = num_ / col[j];
            if (j >= ROLES.length && v < 0) v = 0;
            move = Math.max(move, Math.abs(v - w[j]));
            w[j] = v;
        }
        if (move < 1e-6) break;
    }
    const base = {};
    ROLES.forEach((r, i) => { base[r] = rows.some((x) => x[i] === 1) ? w[i] : null; });
    const points = {};
    CRITERIA.forEach((c, i) => { points[c.key] = w[ROLES.length + i]; });
    return { ok: true, base, points, scale, n: pool.length, perRole: Object.fromEntries(ROLES.map((r) => [r, pool.filter((p) => normalizeRole(p.role) === r).length])) };
}

/** Value of a candidate { role, features } with a fitted table; the breakdown shows every criterion */
export function estimatePoints(candidate, model) {
    if (!model?.ok) return { ok: false, reason: model?.reason ?? 'no-table' };
    const role = normalizeRole(candidate.role);
    if (!role) return { ok: false, reason: 'no-role' };
    if (model.base[role] === null || model.base[role] === undefined) return { ok: false, reason: 'no-base' };
    const coverage = candidateCoverage(candidate.features);
    if (coverage < MIN_COVERAGE) return { ok: false, reason: 'low-coverage', coverage };
    let sum = model.base[role];
    const parts = [];
    for (const c of CRITERIA) {
        const raw = c.value(candidate.features);
        const pts = raw === null ? 0 : (model.points[c.key] * raw) / model.scale[c.key];
        sum += pts;
        parts.push({ key: c.key, value: raw, points: pts });
    }
    return { ok: true, tv: Math.max(0, Math.round(sum)), exact: sum, role, base: model.base[role], parts, coverage, n: model.n };
}

/** Held-out validation: every profile is estimated by a table fitted without its whole variant family */
export function validatePoints(profiles) {
    const pool = officialProfiles(profiles);
    const rows = [];
    for (const p of pool) {
        const fam = familyOf(p);
        const model = fitPoints(pool.filter((q) => familyOf(q) !== fam));
        const r = estimatePoints(p, model);
        if (r.ok) rows.push({ id: p.id, name: p.name, role: normalizeRole(p.role), actual: Number(p.tv), estimated: r.tv, error: r.tv - Number(p.tv) });
    }
    const perRole = {};
    for (const role of ROLES) {
        const rs = rows.filter((x) => x.role === role);
        perRole[role] = { n: rs.length, mae: rs.length ? rs.reduce((s, x) => s + Math.abs(x.error), 0) / rs.length : null };
    }
    return { samples: rows.length, rows, perRole, mae: rows.length ? rows.reduce((s, x) => s + Math.abs(x.error), 0) / rows.length : null };
}
