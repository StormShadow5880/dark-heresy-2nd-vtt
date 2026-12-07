/**
 * Structured consequences of critical damage entries (pure).
 *
 * The critical table (rules/critical-damage.mjs) is free text. This module adds data ONLY for consequences that the entry names itself and
 * that always happen: "suffers 2 levels of Fatigue", "is Stunned for 1 round", "suffers Blood Loss". The data is keyed by the id of the table
 * entry (`energy.arm.5`, see criticalEntryId), never found by searching the description. What is not here stays text: consequences that depend
 * on a test ("must make a Toughness test or ..."), that only apply if the target survives, that need a roll of their own, and everything
 * that is not one of the conditions of this system (Prone, Blinded, Useless limb, lost limbs, characteristic damage, movement ...).
 *
 * Tokens: F<n> Fatigue levels, S<n> Stunned rounds, with `d` for a die written in the entry (F1d5 = [[1d5]] levels of Fatigue), B Bleeding.
 * A die is NOT rolled for the user: the amount has to be entered by hand (the entry names only the die).
 * The test tests/critical-effects.test.mjs compares every token with the text of its entry.
 */
const SPEC = {
    'energy.arm.2': 'F1', 'energy.arm.3': 'F1d5', 'energy.arm.4': 'S1', 'energy.arm.5': 'S1', 'energy.arm.6': 'F1d5', 'energy.arm.7': 'F1d5 S1', 'energy.arm.8': 'F1d10',
    'energy.body.3': 'F2', 'energy.body.4': 'F1d10', 'energy.body.6': 'F1d5 S1d10', 'energy.body.7': 'S2d10', 'energy.body.8': 'S2d10',
    'energy.head.4': 'F2', 'energy.head.5': 'S1', 'energy.head.6': 'F1d5', 'energy.head.7': 'F1d10',
    'energy.leg.3': 'F1', 'energy.leg.5': 'F1', 'energy.leg.6': 'F2', 'energy.leg.7': 'F1d5', 'energy.leg.8': 'F1d10 B',
    'explosive.arm.1': 'F1', 'explosive.arm.4': 'S1', 'explosive.arm.6': 'B F1d5',
    'explosive.body.3': 'S1', 'explosive.body.5': 'F1d5', 'explosive.body.6': 'S1 B', 'explosive.body.7': 'S1d10 B',
    'explosive.head.3': 'F2', 'explosive.head.5': 'S1d10', 'explosive.leg.6': 'F1d10',
    'impact.arm.2': 'F1', 'impact.arm.3': 'S1', 'impact.arm.6': 'F1', 'impact.arm.7': 'B',
    'impact.body.2': 'F1', 'impact.body.3': 'S1', 'impact.body.5': 'S2', 'impact.body.6': 'F1d5 S2', 'impact.body.8': 'B',
    'impact.head.5': 'F1 S1', 'impact.head.6': 'S1d5', 'impact.head.7': 'S1d10',
    'impact.leg.1': 'F1', 'impact.leg.5': 'S1', 'impact.leg.6': 'F2', 'impact.leg.7': 'S2',
    'rending.arm.2': 'F1', 'rending.arm.4': 'F2', 'rending.arm.5': 'B', 'rending.arm.6': 'S1', 'rending.arm.7': 'B',
    'rending.body.4': 'S1 B', 'rending.body.5': 'B', 'rending.body.6': 'B', 'rending.body.7': 'B',
    'rending.head.3': 'S1 B', 'rending.head.5': 'S1d5', 'rending.head.6': 'F1d5 B', 'rending.head.7': 'S1 B',
    'rending.leg.1': 'F1', 'rending.leg.3': 'B', 'rending.leg.5': 'B', 'rending.leg.6': 'B', 'rending.leg.7': 'S1 B',
};

const KIND = { F: 'fatigue', S: 'stunned', B: 'bleeding' };

function parse(spec) {
    return spec.split(' ').map((token) => {
        const kind = KIND[token[0]];
        const rest = token.slice(1);
        if (!rest) return { kind };
        const dice = /^\d+d\d+$/.test(rest) ? rest : null;
        return { kind, ...(dice ? { dice } : { amount: Number(rest) }) };
    });
}

/** All structured entries: id → [{ kind: 'fatigue'|'stunned'|'bleeding', amount?, dice? }] */
export const CRITICAL_EFFECTS = Object.freeze(Object.fromEntries(Object.entries(SPEC).map(([id, s]) => [id, Object.freeze(parse(s))])));

/** The structured consequences of an entry (empty when the entry has none: it stays text) */
export const effectsOf = (entryId) => CRITICAL_EFFECTS[entryId] ?? [];

/** The key of one consequence inside its entry (the markers of applied consequences use it) */
export const effectKey = (effect, index) => `${index}:${effect.kind}`;

/** The operation id of one hit's effects (a repeated request of the same hit is the same operation) */
export const criticalOpId = (messageId, key) => `critical:${messageId}:${key}`;

/**
 * The offers of a chat message (plain data of its flags): one per hit whose critical entry has structured consequences.
 * A hit that was taken back is no offer.
 * @returns {{key, targetUuid, entryId, label}[]}
 */
export function criticalOffersOf({ assign = null, attack = null } = {}) {
    const out = [];
    if (assign && !assign.undone && assign.criticalId && effectsOf(assign.criticalId).length) out.push({ key: 'assign:0', targetUuid: assign.uuid, entryId: assign.criticalId, label: assign.name ?? '' });
    for (const t of attack?.targets ?? []) {
        if (t.state !== 'done' || t.undone) continue;
        (t.result?.hits ?? []).forEach((h, i) => {
            if (h.criticalId && effectsOf(h.criticalId).length) out.push({ key: `${t.rowId ?? t.uuid}:${i}`, targetUuid: t.uuid, entryId: h.criticalId, label: t.name ?? '' });
        });
    }
    return out;
}

/**
 * The plan of one entry for the preview and the application.
 * @param entryId
 * @param {object} state  what is stored for the operation: { amounts: {[effectKey]: number}, applied: {[effectKey]: true} }
 * @returns {{key, kind, amount, dice, applied, needsInput}[]}  needsInput: the entry names only a die, so the amount has to be entered
 */
export function planOf(entryId, { amounts = {}, applied = {} } = {}) {
    return effectsOf(entryId).map((e, i) => {
        const key = effectKey(e, i);
        const amount = e.amount ?? (Number.isInteger(Number(amounts[key])) && Number(amounts[key]) >= 1 ? Number(amounts[key]) : null);
        return { key, kind: e.kind, amount: e.kind === 'bleeding' ? null : amount, dice: e.dice ?? null, applied: !!applied[key], needsInput: e.kind !== 'bleeding' && amount === null };
    });
}

/** Are all open amounts known? (otherwise the application is refused: no amount is made up) */
export const missingInput = (plan) => plan.filter((p) => !p.applied && p.needsInput);

/** The entered amounts of the dialog, checked: whole numbers from 1 to 99 for the open dice only */
export function readAmounts(entryId, raw = {}) {
    const amounts = {};
    for (const [i, e] of effectsOf(entryId).entries()) {
        if (!e.dice) continue;
        const key = effectKey(e, i);
        const n = Number(raw[key]);
        if (!Number.isInteger(n) || n < 1 || n > 99) return { ok: false, key };
        amounts[key] = n;
    }
    return { ok: true, amounts };
}
