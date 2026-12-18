/**
 * Tactica Imperialis: where the plans live. A JournalEntry with default ownership NONE (the same way the Manufactorum keeps its GM data):
 * a player's client never receives it. Every write and every read of the private data checks `game.user.isGM`.
 * One flag key per plan / override, so two GMs saving different plans do not overwrite each other.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { duplicatePlan, newPlan, normalizeGoal } from './encounter.mjs';

const FLAG = 'tactica-private';
const NS = 'tactica';
const gm = () => !!game.user?.isGM;
const randomId = () => foundry.utils.randomID(10);

const journal = () => game.journal?.find((j) => j.getFlag(SYSTEM_ID, FLAG) === true) ?? null;

async function ensureJournal() {
    if (!gm()) throw new Error('Tactica Imperialis: GM only');
    return journal() ?? (await JournalEntry.create({ name: 'Tactica Imperialis (GM)', ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.NONE }, flags: { [SYSTEM_ID]: { [FLAG]: true, [NS]: { plans: {}, overrides: {}, groups: {}, last: {}, reference: [] } } } }));
}

/** The private data (an empty object for a player: they never get it) */
function data() {
    if (!gm()) return { plans: {}, overrides: {}, groups: {}, last: {}, reference: [] };
    const d = journal()?.getFlag(SYSTEM_ID, NS) ?? {};
    return { plans: d.plans ?? {}, overrides: d.overrides ?? {}, groups: d.groups ?? {}, last: d.last ?? {}, reference: d.reference ?? [] };
}

async function put(path, value) {
    const doc = await ensureJournal();
    await doc.update({ [`flags.${SYSTEM_ID}.${NS}.${path}`]: value });
}
async function drop(path) {
    const [head, key] = path.split('.');
    const doc = await ensureJournal();
    await doc.update({ [`flags.${SYSTEM_ID}.${NS}.${head}.-=${key}`]: null });
}

/* ------------------------------- plans -------------------------------- */
export const listPlans = () => Object.values(data().plans).sort((a, b) => (b.modified ?? 0) - (a.modified ?? 0));
export function getPlan(id) {
    if (!data().plans[id]) return null;
    const plan = foundry.utils.deepClone(data().plans[id]);
    plan.goal = normalizeGoal(plan.goal);
    delete plan.circumstances;
    return plan;
}
export const blankPlan = (name = '') => newPlan(randomId(), name);

export async function savePlan(plan) {
    plan.modified = Date.now();
    if (!plan.created) plan.created = plan.modified;
    await put(`plans.${plan.id}`, plan);
    await put('last.planId', plan.id);
    return plan;
}
export async function deletePlan(id) {
    await drop(`plans.${id}`);
}
export async function copyPlan(id) {
    const src = getPlan(id);
    if (!src) return null;
    const copy = duplicatePlan(src, randomId(), `${src.name} (2)`);
    copy.created = 0;
    copy.waves.forEach((w) => delete w.prepared);
    return savePlan(copy);
}
export const lastPlanId = () => data().last.planId ?? null;

/* ----------------------- group templates, last group -------------------- */
export const listGroups = () => Object.values(data().groups);
export async function saveGroup(name, actorIds) {
    const id = randomId();
    await put(`groups.${id}`, { id, name, actorIds });
    return id;
}
export const deleteGroup = (id) => drop(`groups.${id}`);
export const lastGroup = () => data().last.group ?? [];
export const rememberGroup = (ids) => put('last.group', ids);

/* --------------- SL values (separate from the actor, per UUID) ---------- */
export const overrides = () => data().overrides;
const key = (uuid) => uuid.replaceAll('.', '_');
export const overrideOf = (uuid) => data().overrides[key(uuid)] ?? null;
export async function setOverride(uuid, value) {
    await put(`overrides.${key(uuid)}`, { ...value, uuid, at: Date.now() });
}
export const clearOverride = (uuid) => drop(`overrides.${key(uuid)}`);

/* ------------------------ reference profiles (import) ------------------- */
export const importedReference = () => data().reference;
export const saveReference = (profiles) => put('reference', profiles);

export const isGM = gm;
export const newId = randomId;
