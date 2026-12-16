/**
 * Manufactorum: local market modifiers (pure). A modifier says what happens to the availability of the items it applies to.
 * The most specific applicable modifier wins; equal rank with different settings is a CONFLICT that the GM has to resolve (shown in the UI);
 * until then the most restrictive setting is used, so that a conflict never makes something easier by accident.
 */
import { LEGACY_TIER_STAGE, isStage, normalizeStage } from './stages.mjs';

/** The modes a GM can choose (p. 119 allows the GM to adapt availability to a world or a city; the list itself is a house rule) */
export const MODES = ['default', 'always', 'steps', 'fixedTier', 'fixedChance', 'unavailable', 'approval', 'authorization'];

/** Priority per scope level, 1 = most specific (order, chapter 8.5). Modifiers that come from a world type template always count as 8. */
export const LEVEL_PRIORITY = Object.freeze({ item: 1, character: 2, authorization: 3, faction: 3, subcategory: 4, tag: 5, category: 6, location: 7, worldType: 8 });

/** How restrictive a setting is (higher = more restrictive); used only to settle an unresolved conflict deterministically */
const RESTRICTION = { always: 0, steps: 1, fixedTier: 2, fixedChance: 3, default: 4, approval: 5, authorization: 6, unavailable: 7 };
const restriction = (m) => (m.mode === 'steps' ? 1 + Math.max(0, Number(m.steps) || 0) / 100 : (RESTRICTION[m.mode] ?? 4));

export function priorityOf(mod) {
    if (mod.source === 'worldType') return LEVEL_PRIORITY.worldType;
    return LEVEL_PRIORITY[mod.scope?.level] ?? 99;
}

/**
 * Does the modifier apply?
 * item: { uuid, category, subcategory, tags[] }   actor: { id, factions[], authorizations[] }
 * scope.level: location (everything here) | category | subcategory | tag | item | faction | character | authorization
 */
export function applies(mod, item = {}, actor = {}) {
    const { level, key } = mod.scope ?? {};
    switch (level) {
        case 'location':
        case 'worldType':
            return true;
        case 'category':
            return item.category === key;
        case 'subcategory':
            return item.subcategory === key;
        case 'tag':
            return (item.tags ?? []).includes(key);
        case 'item':
            return item.uuid === key;
        case 'faction':
            return (actor.factions ?? []).includes(key);
        case 'character':
            return actor.id === key;
        case 'authorization':
            return (actor.authorizations ?? []).includes(key);
        default:
            return false;
    }
}

const sameSetting = (a, b) => a.mode === b.mode && (a.steps ?? 0) === (b.steps ?? 0) && (a.tier ?? null) === (b.tier ?? null) && (a.chance ?? null) === (b.chance ?? null);

/**
 * The modifier that counts for an item and a character: { modifier, conflict, candidates }.
 * A modifier with mode 'default' only marks "regular" and still takes part in the ranking (it can undo a broader one).
 * Item-level and character-level exceptions are scoped by the `scope` (a character modifier may carry `scope.itemKey` to narrow it down).
 */
export function resolveModifier(modifiers = [], item = {}, actor = {}) {
    const list = modifiers.map(normalizeModifier).filter((m) => m && MODES.includes(m.mode) && applies(m, item, actor) && (!m.scope?.itemKey || m.scope.itemKey === item.uuid));
    if (!list.length) return { modifier: null, conflict: false, candidates: [] };
    const best = Math.min(...list.map(priorityOf));
    const top = list.filter((m) => priorityOf(m) === best);
    const conflict = top.some((m) => !sameSetting(m, top[0]));
    const modifier = [...top].sort((a, b) => restriction(b) - restriction(a))[0];
    return { modifier, conflict, candidates: top };
}

/** Unit marker of a modifier written in single stages of the eleven-stage scale (new modifiers carry it from the start) */
export const UNIT_STAGE = 'stage';
/** One step of the first market version (four tiers) is worth two stages (decision of the GM); every stored `steps` is multiplied by it once */
export const STEP_FACTOR = 2;
/** Limits of the "steps" mode in single stages */
export const MAX_STEPS = 10;

/** The limits of the "steps" mode: -10..+10 stages */
export const clampSteps = (n) => Math.max(-MAX_STEPS, Math.min(MAX_STEPS, Math.trunc(Number(n) || 0)));

/**
 * Brings a stored modifier to the eleven-stage scale (pure, idempotent). It is applied when modifiers are read, so a world works correctly before
 * the stored data is rewritten, and again by the explicit migration (migration.mjs), which only makes the same change permanent.
 *  - `steps` without the marker `unit: 'stage'` is multiplied by 2 (-2 -> -4, -1 -> -2, +1 -> +2, +2 -> +4) and gets the marker;
 *  - `fixedTier` with an old tier key becomes its stage (Verbreitet -> ubiquitous, Knapp -> scarce, Selten -> rare, Exotisch -> unique); the old
 *    key is kept in `legacyTier`; a stage key that is already new is kept;
 *  - every other mode (and the craftsmanship, which is no modifier) is not touched.
 */
export function normalizeModifier(modifier) {
    if (!modifier || typeof modifier !== 'object') return modifier;
    if (modifier.mode === 'steps' && modifier.unit !== UNIT_STAGE) return { ...modifier, steps: (Number(modifier.steps) || 0) * STEP_FACTOR, unit: UNIT_STAGE };
    if (modifier.mode === 'fixedTier' && modifier.unit !== UNIT_STAGE) {
        const legacy = typeof modifier.tier === 'string' && modifier.tier in LEGACY_TIER_STAGE ? modifier.tier : null;
        const tier = normalizeStage(modifier.tier);
        return { ...modifier, tier: tier ?? modifier.tier, unit: UNIT_STAGE, ...(legacy ? { legacyTier: legacy } : {}) };
    }
    return modifier;
}
export const isLegacyModifier = (modifier) => !!modifier && ((modifier.mode === 'steps' || modifier.mode === 'fixedTier') && modifier.unit !== UNIT_STAGE);

export function migrateModifiers(modifiers = []) {
    let changed = 0;
    const out = (modifiers ?? []).map((m) => {
        if (!isLegacyModifier(m)) return m;
        changed++;
        return normalizeModifier(m);
    });
    return { modifiers: out, changed };
}

/**
 * What a modifier does to the availability, as data (the calculation itself is in availability.mjs evaluate()):
 * { fixedStage, steps, always, fixedChance, blocked, approval, authorization }
 */
export function applyModifier(modifier) {
    const out = { fixedStage: null, steps: 0, always: false, fixedChance: null, blocked: false, approval: false, authorization: false };
    if (!modifier) return out;
    const m = normalizeModifier(modifier);
    switch (m.mode) {
        case 'always':
            out.always = true;
            break;
        case 'steps':
            out.steps = clampSteps(m.steps);
            break;
        case 'fixedTier':
            out.fixedStage = isStage(m.tier) ? m.tier : null;
            break;
        case 'fixedChance': {
            const c = Number(m.chance);
            out.fixedChance = Number.isFinite(c) ? Math.max(0, Math.min(100, Math.round(c))) : null;
            break;
        }
        case 'unavailable':
            out.blocked = true;
            break;
        case 'approval':
            out.approval = true;
            break;
        case 'authorization':
            out.authorization = true;
            break;
        default:
            break;
    }
    return out;
}

/** A specialisation of a world type makes the goods two stages easier / harder (before the eleven-stage scale: one tier) */
export const SPEC_STEPS = 2;

/** Templates of the specialisations of a world type as modifiers (the GM may take them over per location) */
export function specialisationModifiers(spec) {
    const out = [];
    for (const key of spec?.easier ?? []) out.push({ id: `spec:easier:${key}`, source: 'worldType', scope: { level: 'tag', key }, mode: 'steps', steps: -SPEC_STEPS, unit: UNIT_STAGE });
    for (const key of spec?.harder ?? []) out.push({ id: `spec:harder:${key}`, source: 'worldType', scope: { level: 'tag', key }, mode: 'steps', steps: SPEC_STEPS, unit: UNIT_STAGE });
    return out;
}
