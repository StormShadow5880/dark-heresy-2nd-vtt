/**
 * Tactica Imperialis: estimate of the Threat Value of a creature by comparison with official reference profiles (pure).
 *
 * The core rulebook (p. 382-383) gives NO formula for individual TVs. This is a HOUSE RULE method: nothing is invented, no value is
 * produced without enough comparable official profiles. All limits below are technical starting values for the calibration.
 */
import { normalizeRole } from './encounter.mjs';

/** Starting weights of the five areas (percent): a proposal for the calibration */
export const AREA_WEIGHTS = Object.freeze({ offense: 30, defense: 30, economy: 15, special: 30, mobility: 10 });
/** The features of every area (a feature that is missing on a profile is `null`, a real zero is 0) */
export const FEATURES = Object.freeze({
    offense: ['expectedDamage', 'hitChance', 'maxDamage', 'penetration'],
    defense: ['wounds', 'armour', 'toughnessBonus', 'evasion'],
    economy: ['attacksPerRound', 'reactions', 'extraActions'],
    special: ['traitCount', 'activeEffects', 'regeneration', 'fear', 'psyRating'],
    mobility: ['movement', 'control', 'flying'],
});
export const MIN_PROFILES = 3;
export const MIN_COVERAGE = 0.6;
export const MAX_REFERENCES = 5;
/** From this many Master references the estimate is a linear trend over the power score (Master TVs span 17-50; neighbours alone cannot leave their own range). Troops and Elites stay with the neighbours. */
export const MIN_TREND = 5;
/** Target accuracy of the validation: Troops +-1 TV, Elites +-2 TV, Masters +-15 % */
export const TOLERANCE = Object.freeze({ troop: { abs: 1 }, elite: { abs: 2 }, master: { rel: 0.15 } });

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

/** Only profiles that really are official: with a TV, a role and a source (manual values and estimates never count) */
export function officialProfiles(list) {
    return (list ?? []).filter((p) => p && isNum(p.tv) && Number(p.tv) >= 0 && normalizeRole(p.role) && p.source && p.origin !== 'manual' && p.origin !== 'estimate' && p.features && typeof p.features === 'object');
}

/** Variants of the same creature are one family (explicit `family`, else the name without a bracket or a trailing variant word) */
export function familyOf(p) {
    if (p.family) return String(p.family).toLowerCase();
    return String(p.name ?? '').toLowerCase().replace(/\(.*?\)/g, '').replace(/\b(alpha|beta|veteran|elite|master|troop|heavy|light|champion|leader)\b/g, '').replace(/\s+/g, ' ').trim();
}

/** Value ranges of the reference stock per feature (for scaling); a feature without spread scales to 0 */
export function rangesOf(profiles) {
    const out = {};
    for (const [area, names] of Object.entries(FEATURES)) {
        out[area] = {};
        for (const f of names) {
            const vals = profiles.map((p) => p.features?.[area]?.[f]).filter(isNum).map(Number);
            out[area][f] = vals.length ? { min: Math.min(...vals), max: Math.max(...vals) } : null;
        }
    }
    return out;
}

const scale = (v, r) => (!r || r.max === r.min ? 0 : Math.max(0, Math.min(1, (Number(v) - r.min) / (r.max - r.min))));

/** Share of the feature weight the candidate itself covers (features it has / features of the schema, weighted by area) */
export function candidateCoverage(features) {
    let covered = 0;
    let total = 0;
    for (const [area, names] of Object.entries(FEATURES)) {
        const have = names.filter((f) => isNum(features?.[area]?.[f])).length;
        covered += AREA_WEIGHTS[area] * (have / names.length);
        total += AREA_WEIGHTS[area];
    }
    return covered / total;
}

/** Distance between a candidate and one profile: weighted over the areas they share; `coverage` = weight of the shared features */
export function distance(candidate, profile, ranges) {
    let sum = 0;
    let weight = 0;
    let covered = 0;
    let total = 0;
    const deviations = [];
    const missing = [];
    for (const [area, names] of Object.entries(FEATURES)) {
        const diffs = [];
        for (const f of names) {
            const a = candidate.features?.[area]?.[f];
            const b = profile.features?.[area]?.[f];
            if (!isNum(a) || !isNum(b)) {
                missing.push(`${area}.${f}`);
                continue;
            }
            const d = Math.abs(scale(a, ranges[area][f]) - scale(b, ranges[area][f]));
            diffs.push(d);
            deviations.push({ area, feature: f, candidate: Number(a), reference: Number(b), diff: d });
        }
        total += AREA_WEIGHTS[area];
        if (!diffs.length) continue;
        covered += AREA_WEIGHTS[area] * (diffs.length / names.length);
        sum += AREA_WEIGHTS[area] * (diffs.reduce((s, x) => s + x, 0) / diffs.length);
        weight += AREA_WEIGHTS[area];
    }
    if (weight === 0) return { distance: null, coverage: 0, deviations, missing };
    return { distance: sum / weight, coverage: covered / total, deviations: deviations.sort((x, y) => y.diff - x.diff), missing };
}

/** Power score 0..1 of a profile: the weighted mean of the area means of the scaled features (only features the profile has) */
export function powerScore(features, ranges) {
    let sum = 0;
    let weight = 0;
    for (const [area, names] of Object.entries(FEATURES)) {
        const vals = names.map((f) => {
            const v = features?.[area]?.[f];
            const r = ranges[area][f];
            return isNum(v) && r && r.max !== r.min ? scale(v, r) : null;
        }).filter((x) => x !== null);
        if (!vals.length) continue;
        sum += AREA_WEIGHTS[area] * (vals.reduce((s, x) => s + x, 0) / vals.length);
        weight += AREA_WEIGHTS[area];
    }
    return weight ? sum / weight : null;
}

/** Least squares line y = a + b x; null with fewer than 2 points */
export function linearFit(xs, ys) {
    const n = xs.length;
    if (n < 2) return null;
    const mx = xs.reduce((s, x) => s + x, 0) / n;
    const my = ys.reduce((s, y) => s + y, 0) / n;
    const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
    if (sxx === 0) return { a: my, b: 0, residual: Math.sqrt(ys.reduce((s, y) => s + (y - my) ** 2, 0) / n) };
    const b = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0) / sxx;
    const a = my - b * mx;
    return { a, b, residual: Math.sqrt(xs.reduce((s, x, i) => s + (ys[i] - (a + b * x)) ** 2, 0) / n) };
}

/** Median of the TVs weighted by similarity */
export function weightedMedian(items) {
    const list = items.filter((i) => isNum(i.value) && i.weight > 0).sort((a, b) => a.value - b.value);
    if (!list.length) return null;
    const total = list.reduce((s, i) => s + i.weight, 0);
    let acc = 0;
    for (const i of list) {
        acc += i.weight;
        if (acc >= total / 2) return i.value;
    }
    return list[list.length - 1].value;
}

/**
 * Estimate for a candidate { features, role } from the official profiles.
 * `exclude(profile)` removes profiles (e.g. the whole variant family of the candidate itself).
 * @returns {{ok: boolean, reason?: string, tv?: number, low?: number, high?: number, references?: object[], coverage: number, used: number, available: number}}
 */
export function estimate(candidate, profiles, { exclude = () => false } = {}) {
    const pool = officialProfiles(profiles).filter((p) => !exclude(p));
    const own = candidateCoverage(candidate.features);
    if (pool.length < MIN_PROFILES) return { ok: false, reason: 'no-references', coverage: own, used: 0, available: pool.length };
    const ranges = rangesOf(pool);
    const role = normalizeRole(candidate.role);
    const scored = pool.map((p) => ({ p, ...distance(candidate, p, ranges) })).filter((s) => s.distance !== null && s.coverage >= MIN_COVERAGE);
    // one profile per family (independent profiles), the most similar of each
    const byFamily = new Map();
    for (const s of scored) {
        const f = familyOf(s.p);
        if (!byFamily.has(f) || byFamily.get(f).distance > s.distance) byFamily.set(f, s);
    }
    let list = [...byFamily.values()];
    // similar roles first: the same role when at least the minimum is there, otherwise all roles
    const same = role ? list.filter((s) => normalizeRole(s.p.role) === role) : [];
    const sameRole = same.length >= MIN_PROFILES;
    if (sameRole) list = same;
    list.sort((a, b) => a.distance - b.distance);
    list = list.slice(0, MAX_REFERENCES);
    if (list.length < MIN_PROFILES) return { ok: false, reason: scored.length ? 'too-few-comparable' : 'low-coverage', coverage: own, used: list.length, available: pool.length };
    const coverage = list.reduce((s, x) => s + x.coverage, 0) / list.length;
    if (coverage < MIN_COVERAGE) return { ok: false, reason: 'low-coverage', coverage, used: list.length, available: pool.length };
    let tv = weightedMedian(list.map((s) => ({ value: Number(s.p.tv), weight: Math.max(0.0001, 1 - s.distance) })));
    let tvs = list.map((s) => Number(s.p.tv));
    // trend: with enough profiles of the same role the TV follows the power score (nearest neighbours alone can never leave their own range)
    let trend = false;
    const peers = role === 'master' ? [...byFamily.values()].filter((s) => normalizeRole(s.p.role) === role) : [];
    if (peers.length >= MIN_TREND) {
        const x = powerScore(candidate.features, ranges);
        const fit = linearFit(peers.map((s) => powerScore(s.p.features, ranges)), peers.map((s) => Number(s.p.tv)));
        if (x !== null && fit && fit.b > 0) {
            tv = Math.max(0, Math.round(fit.a + fit.b * x));
            tvs = [Math.max(0, Math.round(tv - fit.residual)), Math.round(tv + fit.residual)];
            trend = true;
        }
    }
    const references = list.map((s) => ({ id: s.p.id, name: s.p.name, role: normalizeRole(s.p.role), tv: Number(s.p.tv), source: s.p.source, similarity: 1 - s.distance, coverage: s.coverage, deviations: s.deviations.slice(0, 3), missing: s.missing }));
    return { ok: true, tv, low: Math.min(...tvs), high: Math.max(...tvs), spread: Math.max(...tvs) - Math.min(...tvs), references, coverage, used: list.length, available: pool.length, sameRole, trend };
}

/** Does the estimate hit the tolerance of the role? */
export function withinTolerance(role, estimated, actual) {
    const t = TOLERANCE[normalizeRole(role)];
    if (!t || !isNum(estimated) || !isNum(actual)) return false;
    const diff = Math.abs(Number(estimated) - Number(actual));
    return t.abs !== undefined ? diff <= t.abs : diff <= t.rel * Number(actual);
}

/**
 * Held-out validation: every official profile is estimated without its WHOLE variant family.
 * @returns {{samples: number, perRole: Record<string, {n, mae, hits, hitShare}>, rows: object[], skipped: number}}
 */
export function validate(profiles) {
    const pool = officialProfiles(profiles);
    const rows = [];
    let skipped = 0;
    for (const p of pool) {
        const fam = familyOf(p);
        const r = estimate(p, pool, { exclude: (q) => familyOf(q) === fam });
        if (!r.ok) {
            skipped += 1;
            continue;
        }
        rows.push({ id: p.id, name: p.name, role: normalizeRole(p.role), actual: Number(p.tv), estimated: r.tv, error: r.tv - Number(p.tv), hit: withinTolerance(p.role, r.tv, p.tv) });
    }
    const perRole = {};
    for (const role of ['troop', 'elite', 'master']) {
        const rs = rows.filter((x) => x.role === role);
        perRole[role] = { n: rs.length, mae: rs.length ? rs.reduce((s, x) => s + Math.abs(x.error), 0) / rs.length : null, hits: rs.filter((x) => x.hit).length, hitShare: rs.length ? rs.filter((x) => x.hit).length / rs.length : null };
    }
    return { samples: rows.length, perRole, rows, skipped, officialProfiles: pool.length, families: new Set(pool.map(familyOf)).size };
}

/** Import template for reference profiles (an empty example the GM can fill; never filled with invented values) */
export function importTemplate() {
    const empty = {};
    for (const [area, names] of Object.entries(FEATURES)) empty[area] = Object.fromEntries(names.map((f) => [f, null]));
    return { format: 'tactica-reference', version: 1, profiles: [{ id: 'example', name: '', family: '', role: 'troop', tv: null, source: 'Dark Heresy 2, core rulebook, p. ', features: empty }] };
}

/** Check an imported reference file; only complete profiles are taken over */
export function parseReferenceImport(text) {
    let data;
    try { data = JSON.parse(text); } catch { return { ok: false, errors: ['json'], profiles: [], rejected: [] }; }
    if (data?.format !== 'tactica-reference' || data.version !== 1 || !Array.isArray(data.profiles)) return { ok: false, errors: ['format'], profiles: [], rejected: [] };
    const profiles = [];
    const rejected = [];
    for (const p of data.profiles) {
        if (officialProfiles([{ ...p, origin: undefined }]).length) profiles.push({ id: String(p.id), name: String(p.name ?? ''), family: p.family ? String(p.family) : undefined, role: normalizeRole(p.role), tv: Number(p.tv), source: String(p.source), page: p.page, features: p.features });
        else rejected.push(String(p?.name ?? p?.id ?? '?'));
    }
    return { ok: true, errors: [], profiles, rejected };
}
