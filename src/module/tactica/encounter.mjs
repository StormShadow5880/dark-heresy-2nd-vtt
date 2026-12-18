/**
 * Tactica Imperialis: the encounter plan (pure, no Foundry): entries, quantities, totals, warnings, waves, export / import.
 * A missing TV is never counted as zero: it stays open (`unrated`) and the total is then marked incomplete.
 */
import { DM_TARGETS, DM_TARGET_KEYS } from './tt.mjs';
export const PLAN_VERSION = 1;
export const ROLES = Object.freeze(['troop', 'elite', 'master']);
export const ORIGINS = Object.freeze(['rulebook', 'campaign', 'manual', 'estimate']);
export const TRIGGERS = Object.freeze(['start', 'round', 'manual']);
export const DEFAULT_WAVE = 'w1';

const isNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
const clone = (o) => JSON.parse(JSON.stringify(o));

/** A positive whole number, otherwise null */
export function positiveInt(v) {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

/** TV as stored: a number >= 0 (an explicit 0 stays), anything else = unrated (null) */
export function normalizeTv(v) {
    return isNum(v) && Number(v) >= 0 ? Number(v) : null;
}

export function normalizeRole(role) {
    const r = String(role ?? '').toLowerCase();
    return ROLES.includes(r) ? r : null;
}

/** One method: a goal level. Older plans (percent, table level, circumstances) map to the matching fixed level, otherwise 'balanced'. */
export function normalizeGoal(g) {
    const byPercent = DM_TARGET_KEYS.find((k) => DM_TARGETS[k] === Number(g?.percent));
    return { key: DM_TARGET_KEYS.includes(g?.key) ? g.key : g?.mode !== 'dh2' && byPercent ? byPercent : 'balanced' };
}

export function newPlan(id, name = '') {
    return {
        version: PLAN_VERSION, id, name, sceneUuid: '', groupUuids: [], manualXp: {}, xpSnapshot: {},
        goal: { key: 'balanced' }, notes: '',
        waves: [{ id: DEFAULT_WAVE, name: '', trigger: { type: 'start', round: 1 }, activated: true }],
        entries: [], unresolved: [], created: 0, modified: 0,
    };
}

/** Adds exactly one copy; the same UUID in the same wave is merged into one line */
export function addEntry(plan, ref, waveId = DEFAULT_WAVE) {
    const wave = plan.waves.some((w) => w.id === waveId) ? waveId : plan.waves[0]?.id ?? DEFAULT_WAVE;
    const found = plan.entries.find((e) => e.uuid === ref.uuid && e.wave === wave);
    if (found) {
        found.count += 1;
        return found;
    }
    const entry = { uuid: ref.uuid, name: ref.name ?? '', role: normalizeRole(ref.role), tv: normalizeTv(ref.tv), origin: ORIGINS.includes(ref.origin) ? ref.origin : null, count: 1, wave };
    plan.entries.push(entry);
    return entry;
}

/** Sets the quantity; only positive whole numbers are accepted (returns false otherwise and changes nothing) */
export function setCount(plan, uuid, waveId, count) {
    const n = positiveInt(count);
    const e = plan.entries.find((x) => x.uuid === uuid && x.wave === waveId);
    if (!e || n === null) return false;
    e.count = n;
    return true;
}

export function removeEntry(plan, uuid, waveId) {
    const before = plan.entries.length;
    plan.entries = plan.entries.filter((e) => !(e.uuid === uuid && e.wave === waveId));
    return plan.entries.length !== before;
}

/** Sum over entries: known points, unrated enemies, count per role. `waveIds` limits it to some waves. */
export function totalsOf(entries, waveIds = null) {
    const out = { known: 0, unrated: 0, unratedLines: 0, enemies: 0, byRole: { troop: { count: 0, sum: 0 }, elite: { count: 0, sum: 0 }, master: { count: 0, sum: 0 }, unknown: { count: 0, sum: 0 } }, estimated: 0, noSource: 0, largestUnit: 0 };
    for (const e of entries ?? []) {
        if (waveIds && !waveIds.includes(e.wave)) continue;
        const n = positiveInt(e.count) ?? 0;
        const role = normalizeRole(e.role) ?? 'unknown';
        out.enemies += n;
        out.byRole[role].count += n;
        if (e.tv === null || e.tv === undefined) {
            out.unrated += n;
            out.unratedLines += 1;
            continue;
        }
        out.known += e.tv * n;
        out.byRole[role].sum += e.tv * n;
        out.largestUnit = Math.max(out.largestUnit, e.tv);
        if (e.origin === 'estimate') out.estimated += n;
        if (!e.origin) out.noSource += n;
    }
    out.complete = out.unrated === 0;
    return out;
}

/** "38 known points + 2 unrated enemies" */
export function describeTotal(t, words) {
    return t.unrated > 0 ? `${t.known} ${words.known} + ${t.unrated} ${words.unrated}` : `${t.known}`;
}

/**
 * Warnings with a short reason (they never block a selection). `target` is the goal in points (or null), `pcs` the number of PCs.
 * Codes: many-enemies, single-heavy, only-elite, estimated, no-source, elite-guide, unrated
 */
export function warningsOf(plan, { pcs = 0, target = null } = {}) {
    const active = plan.waves.filter((w) => w.activated).map((w) => w.id);
    const t = totalsOf(plan.entries, active.length ? active : null);
    const out = [];
    if (pcs > 0 && t.enemies > 2 * pcs) out.push({ code: 'many-enemies', data: { enemies: t.enemies, pcs } });
    if (target > 0 && t.largestUnit > 0.5 * target) out.push({ code: 'single-heavy', data: { tv: t.largestUnit, target } });
    const leaders = t.byRole.elite.count + t.byRole.master.count;
    if (t.enemies > 0 && leaders === t.enemies) out.push({ code: 'only-elite', data: {} });
    if (t.estimated > 0) out.push({ code: 'estimated', data: { n: t.estimated } });
    if (t.noSource > 0) out.push({ code: 'no-source', data: { n: t.noSource } });
    if (t.unrated > 0) out.push({ code: 'unrated', data: { n: t.unrated } });
    // DH2 guide value (a hint): one to three Elites / Masters, completed by Troops
    if (leaders > 3) out.push({ code: 'elite-guide', data: { n: leaders } });
    return out;
}

/* ---------------------------- waves ------------------------------------ */

/** HOUSE RULE: planned total, currently active threat (activated waves minus defeated value) and the reserve (not yet activated waves) */
export function waveTotals(plan, defeatedTv = 0) {
    const sum = (w) => totalsOf(plan.entries, [w.id]);
    const planned = plan.waves.reduce((s, w) => s + sum(w).known, 0);
    const activated = plan.waves.filter((w) => w.activated).reduce((s, w) => s + sum(w).known, 0);
    const defeated = Math.max(0, Math.min(Number(defeatedTv) || 0, activated));
    return {
        planned,
        active: activated - defeated,
        reserve: planned - activated,
        defeated,
        perWave: plan.waves.map((w) => ({ id: w.id, name: w.name, known: sum(w).known, unrated: sum(w).unrated, activated: !!w.activated, trigger: w.trigger })),
    };
}

let waveSeq = 0;
export function addWave(plan, name = '', trigger = { type: 'manual' }) {
    const ids = new Set(plan.waves.map((w) => w.id));
    let id;
    do id = `w${plan.waves.length + 1 + waveSeq++}`; while (ids.has(id));
    const t = TRIGGERS.includes(trigger.type) ? trigger : { type: 'manual' };
    const wave = { id, name, trigger: t.type === 'round' ? { type: 'round', round: positiveInt(t.round) ?? 2 } : { type: t.type }, activated: false };
    plan.waves.push(wave);
    return wave;
}

/** Waves that a round trigger reaches (only a notice for the GM; the GM confirms before anything is activated) */
export function wavesDueAtRound(plan, round) {
    return plan.waves.filter((w) => !w.activated && w.trigger?.type === 'round' && Number(w.trigger.round) <= Number(round));
}

export function removeWave(plan, waveId) {
    if (plan.waves.length <= 1) return false;
    const rest = plan.waves.filter((w) => w.id !== waveId);
    if (rest.length === plan.waves.length) return false;
    plan.waves = rest;
    plan.entries = plan.entries.filter((e) => e.wave !== waveId);
    return true;
}

/* ---------------------- save, duplicate, export, import ----------------- */

export function duplicatePlan(plan, id, name) {
    const copy = clone(plan);
    copy.id = id;
    copy.name = name ?? plan.name;
    return copy;
}

export function exportPlan(plan) {
    return JSON.stringify({ format: 'tactica-imperialis', ...clone(plan) }, null, 2);
}

/**
 * Checks an imported text. No rights are carried over, numbers are checked, UUIDs are reported when `resolve` cannot find them.
 * The plan always gets the given new id (an existing plan of the same name is never overwritten).
 * @returns {{ok: boolean, errors: string[], warnings: string[], plan?: object, missing?: string[]}}
 */
export function importPlan(text, newId, resolve = () => true) {
    let data;
    try {
        data = JSON.parse(text);
    } catch {
        return { ok: false, errors: ['json'], warnings: [] };
    }
    const errors = [];
    const warnings = [];
    if (!data || typeof data !== 'object' || data.format !== 'tactica-imperialis') errors.push('format');
    else if (!Number.isInteger(data.version) || data.version > PLAN_VERSION || data.version < 1) errors.push('version');
    if (errors.length) return { ok: false, errors, warnings };
    const plan = newPlan(newId, String(data.name ?? '').slice(0, 120));
    plan.sceneUuid = String(data.sceneUuid ?? '');
    plan.groupUuids = (Array.isArray(data.groupUuids) ? data.groupUuids : []).map(String);
    plan.notes = String(data.notes ?? '');
    for (const key of ['manualXp', 'xpSnapshot']) {
        for (const [k, v] of Object.entries(data[key] ?? {})) {
            if (isNum(v) && Number(v) >= 0) plan[key][String(k)] = Number(v);
            else warnings.push(`number:${key}.${k}`);
        }
    }
    const g = data.goal ?? {};
    plan.goal = normalizeGoal(g);
    const waves = (Array.isArray(data.waves) ? data.waves : []).filter((w) => w && typeof w.id === 'string');
    plan.waves = waves.length ? waves.map((w) => ({ id: w.id, name: String(w.name ?? ''), trigger: TRIGGERS.includes(w.trigger?.type) ? { type: w.trigger.type, ...(w.trigger.type === 'round' ? { round: positiveInt(w.trigger.round) ?? 2 } : {}) } : { type: 'manual' }, activated: false })) : plan.waves;
    plan.waves[0].activated = true;
    const missing = [];
    for (const e of Array.isArray(data.entries) ? data.entries : []) {
        const count = positiveInt(e?.count);
        if (!e || typeof e.uuid !== 'string' || count === null) {
            warnings.push('entry');
            continue;
        }
        if (isNum(e.tv) && Number(e.tv) < 0) warnings.push(`number:tv.${e.uuid}`);
        const wave = plan.waves.some((w) => w.id === e.wave) ? e.wave : plan.waves[0].id;
        plan.entries.push({ uuid: e.uuid, name: String(e.name ?? ''), role: normalizeRole(e.role), tv: normalizeTv(e.tv), origin: ORIGINS.includes(e.origin) ? e.origin : null, count, wave });
        if (!resolve(e.uuid)) missing.push(e.uuid);
    }
    plan.unresolved = missing;
    return { ok: true, errors, warnings, plan, missing };
}

/** What changed since the plan was saved: current XP / TV against the stored ones */
export function changesSince(plan, current) {
    const out = [];
    for (const [uuid, xp] of Object.entries(plan.xpSnapshot ?? {})) {
        if (current.xp?.[uuid] !== undefined && current.xp[uuid] !== xp) out.push({ kind: 'xp', uuid, was: xp, now: current.xp[uuid] });
    }
    for (const e of plan.entries) {
        const now = current.tv?.[e.uuid];
        if (now === undefined) {
            if (current.tv && !(e.uuid in current.tv)) out.push({ kind: 'missing', uuid: e.uuid, name: e.name });
            continue;
        }
        if (now.tv !== e.tv) out.push({ kind: 'tv', uuid: e.uuid, name: e.name, was: e.tv, now: now.tv });
    }
    return out;
}

/** Recalculates the entries with the current values (only on purpose; missing actors stay as they are) */
export function refreshEntries(plan, currentTv) {
    for (const e of plan.entries) {
        const now = currentTv[e.uuid];
        if (!now) continue;
        e.tv = normalizeTv(now.tv);
        e.origin = now.origin ?? e.origin;
        e.role = normalizeRole(now.role) ?? e.role;
        e.name = now.name ?? e.name;
    }
}
