/**
 * Rolling back an EP purchase (pure, no Foundry).
 *
 * PROJECT RULE of this software, not a rule of the rulebook: a purchase may be taken back as long as no later purchase depends on it.
 * Taking back refunds exactly the EP that were paid (stored in the log), removes the advance / the bought item and logs the operation.
 * A purchase that cannot be taken back is blocked and the purchases in the way are listed; they have to be taken back first.
 * Old log entries without a purchase record are never refunded by an estimate: the GM corrects them by hand (manualRefund).
 *
 * What "depends" means here (only what can be proven from the stored data):
 *   - a later advance of the same characteristic / skill / speciality (the advances are taken back from the top),
 *   - a later talent whose stored prerequisites were not unmet before and would be unmet without this purchase,
 *   - a later psychic power whose way through its tree would be closed without this purchase.
 * Prerequisites that cannot be read ('manual') never block.
 */
import { evaluatePrerequisites } from './prerequisites.mjs';
import { accessOf } from './psychic-tree.mjs';

export const REASONS = ['notSpend', 'refunded', 'manual', 'inconsistent', 'blocked', 'ok', 'notFound'];

/** The purchase record that purchaseAdvancement writes into its log entry */
export function purchaseRecord({ kind, key, itemId = null, prerequisites = '', name = '' }) {
    return { kind, key, itemId, prerequisites: String(prerequisites ?? ''), name: String(name ?? '') };
}

/** The data path of the advance a purchase raised (null for talents and powers) */
export function fieldOf({ kind, key }) {
    if (kind === 'char') return `system.characteristics.${key}`;
    if (kind === 'skill') return `system.skills.${key}`;
    if (kind === 'spec') return `system.skills.${key.split('.')[0]}.specialities.${key.split('.')[1]}`;
    return null;
}

const isActive = (entry) => entry.type === 'spend' && !entry.refunded;

/** The state of the character after this purchase would be gone (the view has the shape of viewOf()) */
export function viewWithout(view, purchase) {
    const next = { ...view, chars: { ...view.chars }, items: [...view.items], skills: view.skills };
    const { kind, key, itemId } = purchase;
    if (kind === 'char') {
        if (next.chars[key] !== undefined) next.chars[key] -= 5;
    } else if (kind === 'skill') {
        const skill = view.skills?.[key];
        if (skill) next.skills = { ...view.skills, [key]: { ...skill, advance: Math.max(0, Number(skill.advance) - 1) } };
    } else if (kind === 'spec') {
        const [skillKey, specKey] = key.split('.');
        const skill = view.skills?.[skillKey];
        const spec = skill?.specialities?.[specKey];
        if (spec) {
            const specialities = { ...skill.specialities, [specKey]: { ...spec, advance: Math.max(0, Number(spec.advance) - 1) } };
            next.skills = { ...view.skills, [skillKey]: { ...skill, specialities } };
        }
    } else if (kind === 'talent' || kind === 'power') {
        const index = next.items.findIndex((i) => (itemId ? i.id === itemId : i.name === purchase.name));
        if (index >= 0) next.items.splice(index, 1);
    }
    return next;
}

const ownedPowers = (view) => view.items.filter((i) => i.type === 'psychicPower').map((i) => i.name);

/** Does the later purchase `later` depend on `purchase`? Returns a short reason or null. */
function dependency(entry, later, view, without) {
    const a = entry.purchase;
    const b = later.purchase;
    if (['char', 'skill', 'spec'].includes(a.kind) && a.kind === b.kind && a.key === b.key) return 'sameAdvance';
    if (b.kind === 'talent' && b.prerequisites) {
        const before = evaluatePrerequisites(b.prerequisites, view).status;
        const after = evaluatePrerequisites(b.prerequisites, without).status;
        if (before !== 'unmet' && after === 'unmet') return 'prerequisite';
    }
    if (b.kind === 'power' && b.name) {
        const others = (v) => ownedPowers(v).filter((n) => n !== b.name);
        const before = accessOf(b.name, others(view)).status;
        const after = accessOf(b.name, others(without)).status;
        if (before === 'open' && after !== 'open') return 'prerequisite';
    }
    return null;
}

/**
 * @param log {object[]} the experience log of the character
 * @param entryId {string}
 * @param view {object} the current state (see viewOf(); items need `id`)
 * @param fields {object} the advance / cost of the changed fields by path (see fieldOf)
 * @returns {{ok: boolean, status: string, entry: object|null, refund: number, blockers: {entry: object, why: string}[]}}
 */
export function rollbackPlan({ log, entryId, view, fields = {} }) {
    const entry = (log ?? []).find((e) => e.id === entryId) ?? null;
    const none = { ok: false, entry, refund: 0, blockers: [] };
    if (!entry) return { ...none, status: 'notFound' };
    if (entry.type !== 'spend') return { ...none, status: 'notSpend' };
    if (entry.refunded) return { ...none, status: 'refunded' };
    // no purchase record: no estimate (the GM corrects it)
    if (!entry.purchase?.kind || !entry.purchase?.key) return { ...none, status: 'manual' };
    const cost = Math.floor(Number(entry.cost));
    if (!(cost > 0)) return { ...none, status: 'manual' };

    const blockers = [];
    const without = viewWithout(view, entry.purchase);
    for (const later of log) {
        if (later.id === entry.id || !isActive(later) || !later.purchase?.kind) continue;
        if (Number(later.timestamp) < Number(entry.timestamp)) continue;
        const why = dependency(entry, later, view, without);
        if (why) blockers.push({ entry: later, why });
    }
    if (blockers.length) return { ...none, status: 'blocked', refund: cost, blockers };

    // the data must still show the advance that is to be taken back
    const field = fieldOf(entry.purchase);
    if (field && !(Number(fields?.[field]?.advance) >= 1)) return { ...none, status: 'inconsistent', refund: cost };
    return { ok: true, status: 'ok', entry, refund: cost, blockers: [] };
}

/** Is a manual correction (refund by hand) allowed for this entry? Only spend entries that were not refunded yet. */
export function manualRefundCheck({ log, entryId, amount }) {
    const entry = (log ?? []).find((e) => e.id === entryId);
    if (!entry || entry.type !== 'spend') return { ok: false, reason: 'notSpend' };
    if (entry.refunded) return { ok: false, reason: 'refunded' };
    const value = Number(amount);
    if (String(amount ?? '').trim() === '' || !Number.isInteger(value) || value <= 0) return { ok: false, reason: 'amount' };
    if (value > Math.floor(Number(entry.cost))) return { ok: false, reason: 'tooMuch' };
    return { ok: true, amount: value, entry };
}

/**
 * The changes of one rollback as plain data (applied in ONE actor update by the Foundry side):
 * the new EP used, the advance / cost fields, the log with the original entry marked and the refund entry added.
 */
export function rollbackChanges({ plan, state, by, at, id, manual = null }) {
    const { entry } = plan;
    const refund = manual?.amount ?? plan.refund;
    const update = { 'system.experience.used': Math.max(0, Number(state.used) - refund) };
    if (!manual) {
        const cost = Number(entry.cost);
        const field = fieldOf(entry.purchase);
        if (field) {
            const current = state.fields?.[field] ?? { advance: 0, cost: 0 };
            update[`${field}.advance`] = Math.max(0, Number(current.advance) - 1);
            update[`${field}.cost`] = Math.max(0, Number(current.cost) - cost);
        }
    }
    const marked = { ...entry, refunded: { by, at, amount: refund, manual: !!manual } };
    const refundEntry = {
        id,
        timestamp: at,
        user: by,
        type: 'refund',
        category: 'Refund',
        label: entry.label,
        cost: refund,
        note: manual?.note ?? '',
        refundOf: entry.id,
        manual: !!manual,
    };
    const log = state.log.map((e) => (e.id === entry.id ? marked : e));
    log.push(refundEntry);
    return { update, log, refundEntry };
}
