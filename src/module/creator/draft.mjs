/**
 * Operations on the creation draft. The draft only stores the player's decisions (ids, dice, choices); everything
 * else is computed from it (character.mjs). Changing an early decision therefore cannot leave values behind:
 * decisions that no longer exist are removed here, the rest is recalculated.
 */
import { CHARACTERISTIC_KEYS, HOMEWORLDS, RULE_LEGACY, RULE_TWO_D10, byId } from './data.mjs';
import { characteristicKind, resolveAssignment } from './rules.mjs';
import { computeCharacter, replayAdvances } from './character.mjs';

/** Choices that are free text and therefore not listed with fixed options */
const TEXT_CHOICES = ['role-talent-spec', 'div-talent'];

export function logEvent(draft, text, extra = {}) {
    draft.log.push({ time: Date.now(), text, ...extra });
}

export function markStepDone(draft, step) {
    if (!draft.completedSteps.includes(step)) draft.completedSteps.push(step);
}

/** The rule of the characteristic dice of a draft: 'two-d10' (house rule) or 'legacy' (begun with the old 3d10 method) */
export function characteristicsRule(draft) {
    return draft?.characteristics?.rule === RULE_LEGACY ? RULE_LEGACY : RULE_TWO_D10;
}

/**
 * Brings a stored draft up to date without touching a single die. A draft with the old fields and dice already rolled keeps the old
 * method ('legacy': its dice are 3d10 for positive/negative characteristics and must not change silently); a draft without dice
 * starts under the house rule.
 */
export function upgradeDraft(draft) {
    const c = draft.characteristics ?? (draft.characteristics = { method: 'roll', veteran: false, rolls: {}, rerollUsed: null, points: {} });
    c.rolls ??= {};
    c.points ??= {};
    c.rerollUsed ??= null;
    if (c.rule !== RULE_LEGACY && c.rule !== RULE_TWO_D10) c.rule = Object.keys(c.rolls).length ? RULE_LEGACY : RULE_TWO_D10;
    c.assign ??= {};
    return draft;
}

/**
 * Changes the home world. House rule: the dice stay exactly as they are (the home world only changes the +5 / -5 of the totals, nothing is
 * rolled again and nothing is removed). A 'legacy' draft keeps the old behaviour: dice of characteristics whose kind changes are removed.
 * The wounds / fate / divination rolls stay (their values are still valid, the totals are recalculated).
 */
export function setHomeWorld(draft, id) {
    const before = byId(HOMEWORLDS, draft.homeWorldId);
    const after = byId(HOMEWORLDS, id);
    draft.homeWorldId = after?.id ?? null;
    if (characteristicsRule(draft) === RULE_LEGACY) {
        for (const key of CHARACTERISTIC_KEYS) {
            if (characteristicKind(before, key) !== characteristicKind(after, key)) {
                delete draft.characteristics.rolls[key];
                if (draft.characteristics.rerollUsed === key) draft.characteristics.rerollUsed = null;
            }
        }
    }
    draft.characteristics.points = {};
    logEvent(draft, `Home World: ${after?.name ?? 'none'}`);
}

export function setBackground(draft, id) {
    draft.backgroundId = id || null;
    logEvent(draft, `Background: ${id ?? 'none'}`);
}

export function setRole(draft, id) {
    draft.roleId = id || null;
    logEvent(draft, `Role: ${id ?? 'none'}`);
}

/** Stores the dice of one characteristic. The first roll of a characteristic cannot be overwritten. */
export function setCharacteristicRoll(draft, key, dice) {
    if (draft.characteristics.rolls[key]) return false;
    draft.characteristics.rolls[key] = { dice: dice.map(Number) };
    logEvent(draft, `${key}: rolled ${dice.join(', ')}`);
    return true;
}

/** The one allowed re-roll: the second result is final. Returns false if it was used already. */
export function rerollCharacteristic(draft, key, dice) {
    const c = draft.characteristics;
    // the result that the characteristic uses right now (after a swap it is not necessarily the one that was rolled for it)
    const id = currentResultId(draft, key);
    if (c.rerollUsed || !id || !c.rolls[id]) return false;
    c.rerollUsed = id;
    c.rolls[id] = { dice: dice.map(Number), previous: c.rolls[id].dice };
    logEvent(draft, `${key}: re-rolled (${c.rolls[id].previous.join(', ')} -> ${dice.join(', ')}), the second result counts`);
    return true;
}

/** The id of the dice result that a characteristic uses now (null = not rolled yet) */
export function currentResultId(draft, key) {
    return resolveAssignment(draft.characteristics.rolls, draft.characteristics.assign).map[key] ?? null;
}

/**
 * Swaps the dice results of two characteristics (house rule: as often as you like, between any two). Only the dice move; the home world
 * modifiers, advances and every other modifier stay with the characteristic. Nothing is rolled, lost or created.
 * @returns {boolean} false if the swap is not possible (a legacy draft, the same or an unknown characteristic, a result that is not rolled yet)
 */
export function swapCharacteristics(draft, a, b) {
    if (characteristicsRule(draft) !== RULE_TWO_D10 || a === b || !CHARACTERISTIC_KEYS.includes(a) || !CHARACTERISTIC_KEYS.includes(b)) return false;
    if (a === 'influence' || b === 'influence') return false;
    const c = draft.characteristics;
    const { map, problems } = resolveAssignment(c.rolls, c.assign);
    if (problems.length || !map[a] || !map[b]) return false;
    c.assign = { ...c.assign, [a]: map[b], [b]: map[a] };
    logEvent(draft, `${a} <-> ${b}: dice swapped`);
    return true;
}

/** Back to the original assignment (every result with the characteristic it was rolled for). Accepted re-rolls and the used re-roll stay. */
export function resetAssignment(draft) {
    const c = draft.characteristics;
    if (!c.assign || !Object.keys(c.assign).length) return false;
    c.assign = {};
    logEvent(draft, 'Dice: original distribution restored');
    return true;
}

/**
 * A draft of the old method adopts the house rule: its old dice (3d10 for positive/negative characteristics) are discarded, they would not
 * mean the same under the new rule. A used re-roll stays used. Only ever called by an explicit decision of the player.
 */
export function adoptHouseRule(draft) {
    const c = draft.characteristics;
    if (characteristicsRule(draft) !== RULE_LEGACY) return false;
    const hadReroll = !!c.rerollUsed;
    c.rule = RULE_TWO_D10;
    c.rolls = {};
    c.assign = {};
    c.rerollUsed = hadReroll ? 'used' : null;
    logEvent(draft, 'Characteristics: house rule adopted, the old dice were discarded');
    return true;
}

/** Removes decisions that do not exist (any more) in the computed character */
export function pruneChoices(draft, env) {
    for (let pass = 0; pass < 3; pass++) {
        const state = computeCharacter(draft, env);
        const valid = new Map(state.choices.map((c) => [c.id, c]));
        let changed = false;
        for (const id of Object.keys(draft.choices)) {
            const choice = valid.get(id);
            const stale = !choice || (!choice.text && !TEXT_CHOICES.includes(id) && !choice.options.some((o) => o.value === String(draft.choices[id])));
            if (stale) {
                delete draft.choices[id];
                changed = true;
            }
        }
        if (!changed) break;
    }
}

/** Drops the XP purchases that are no longer possible after an earlier decision changed */
export async function revalidateAdvances(draft, env) {
    const state = computeCharacter(draft, env);
    const { applied, failed } = await replayAdvances(state, draft, env);
    if (failed.length) {
        draft.advances = applied.map((x) => x.adv);
        for (const f of failed) logEvent(draft, `Purchase removed: ${f.adv.key} (${f.errors.join(' ')})`);
    }
    return failed;
}

/** Turns { a: { b: 1 } } into { 'a.b': 1 } (FormDataExtended#object is flat, expanded data is accepted too) */
function flatten(obj, prefix = '', out = {}) {
    for (const [k, v] of Object.entries(obj ?? {})) {
        const key = prefix ? `${prefix}.${k}` : k;
        if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
        else out[key] = v;
    }
    return out;
}

/**
 * Writes the fields of the wizard form into the draft.
 * Field names: mode, method, veteranMode, c.<choiceId>, bio.<field>, ov.characteristics.<key> (GM override).
 * @param form {object} form data (flat names, or expanded)
 * @param opts {{isGM: boolean, veteranAllowed: boolean, expert: boolean}}
 */
export function applyFormData(draft, form, { isGM = false, veteranAllowed = false, expert = false } = {}) {
    const flat = flatten(form);
    for (const [name, value] of Object.entries(flat)) {
        if (name === 'mode') draft.mode = value === 'expert' && isGM ? 'expert' : 'guided';
        else if (name === 'method') draft.characteristics.method = value;
        else if (name === 'veteranMode') draft.characteristics.veteran = value === 'yes' && veteranAllowed;
        else if (name.startsWith('c.')) {
            const id = name.slice(2);
            if (value === '' || value === null || value === undefined) delete draft.choices[id];
            else draft.choices[id] = String(value);
        } else if (name.startsWith('bio.')) draft.biography[name.slice(4)] = value;
        else if (name.startsWith('ov.characteristics.') && expert && value !== '') {
            const key = name.slice('ov.characteristics.'.length);
            draft.characteristics.rolls[key] = { manual: true, dice: draft.characteristics.rolls[key]?.dice ?? [], value: Number(value) };
            draft.overrides.push({ what: `${key} set to ${value}`, time: Date.now() });
        }
    }
}
