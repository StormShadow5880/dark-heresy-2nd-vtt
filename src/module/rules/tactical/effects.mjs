/**
 * The five effects of Interaction Attack and Analysis (house rules of the project), pure.
 * Interaction (the marked enemy is burdened): distract (-10/-15/-20 on the Dodge and Parry of the marked enemy), hinder (-10/-15/-20 on its WS/BS attacks).
 * Analysis (the recipients profit against the marked enemy): weakness (+10/+15/+20 on their WS/BS attacks), predict (+10/+15/+20 on their Dodge and Parry
 * against the attacks of that enemy), armour (+1/+2/+3 flat penetration of every hit of a recipient against that enemy).
 * One enemy carries at most ONE of the five effects; as long as it exists both actions against that enemy are locked. The five never add up or replace
 * each other. Level by rule degrees: 1-2, 3-4, 5+ (rules/tactical/degrees.mjs).
 */
export const EFFECTS = Object.freeze({
    distract: { action: 'interaction', kind: 'defence', sign: -1, values: [10, 15, 20] },
    hinder: { action: 'interaction', kind: 'attack', sign: -1, values: [10, 15, 20] },
    weakness: { action: 'analysis', kind: 'attack', sign: 1, values: [10, 15, 20] },
    predict: { action: 'analysis', kind: 'defence', sign: 1, values: [10, 15, 20] },
    armour: { action: 'analysis', kind: 'penetration', sign: 1, values: [1, 2, 3] },
});
export const EFFECT_IDS = Object.freeze(Object.keys(EFFECTS));
export const effectsOfAction = (action) => EFFECT_IDS.filter((id) => EFFECTS[id].action === action);
export const SCHEMA = 1;

/** The signed value of an effect at a level (0 for an unknown effect or level) */
export function valueOf(effect, tier) {
    const def = EFFECTS[effect];
    const v = def?.values?.[Number(tier) - 1];
    return v === undefined ? 0 : def.sign * v;
}

/**
 * The stored record of an applied effect (only what is needed, no actor data).
 * @param p { id, opId, combatUuid, effect, tier, source: { combatantId, tokenUuid }, target: { combatantId, tokenUuid }, recipients: [{ combatantId, tokenUuid }], round, turn, chat }
 */
export function newEffectRecord(p) {
    const def = EFFECTS[p.effect];
    if (!def) throw new Error(`unknown effect ${p.effect}`);
    const tier = Math.min(3, Math.max(1, Math.floor(Number(p.tier) || 0)));
    return {
        v: SCHEMA,
        id: p.id,
        opId: p.opId ?? p.id,
        combatUuid: p.combatUuid,
        action: def.action,
        effect: p.effect,
        tier,
        value: valueOf(p.effect, tier),
        sourceCombatantId: p.source.combatantId,
        sourceTokenUuid: p.source.tokenUuid ?? null,
        targetCombatantId: p.target.combatantId,
        targetTokenUuid: p.target.tokenUuid ?? null,
        recipients: def.action === 'analysis' ? [...(p.recipients ?? [])].map((r) => ({ combatantId: r.combatantId, tokenUuid: r.tokenUuid ?? null })) : [],
        startRound: p.round ?? 0,
        startTurn: p.turn ?? 0,
        chat: p.chat ?? null,
    };
}

const sameTarget = (e, ref) => (ref.combatantId && e.targetCombatantId === ref.combatantId) || (ref.tokenUuid && e.targetTokenUuid === ref.tokenUuid);

/** Is the target free for a new effect? Returns { ok, blockedBy } (the first effect that sits on it) */
export function targetFree(effects, target) {
    const hit = (effects ?? []).find((e) => sameTarget(e, target));
    return hit ? { ok: false, blockedBy: hit } : { ok: true, blockedBy: null };
}

/**
 * The effects that could change this roll (all candidates, each at most once). `ctx`:
 *   kind 'attack' | 'defence' | 'penetration'
 *   roller: { combatantId, tokenUuid }   who rolls the attack / the defence / who owns the hit
 *   opponent: { combatantId, tokenUuid } the defender of an attack, the attacker of a defence, the target of a hit
 */
export function candidatesFor(effects, ctx) {
    const mine = (ref, other) => (other.combatantId && ref.combatantId === other.combatantId) || (other.tokenUuid && ref.tokenUuid === other.tokenUuid);
    const out = [];
    for (const e of effects ?? []) {
        const def = EFFECTS[e.effect];
        if (!def || def.kind !== ctx.kind) continue;
        if (def.action === 'interaction') {
            // the marked enemy itself is the roller (hinder: its attack; distract: its defence)
            if (sameTarget(e, ctx.roller)) out.push(e);
        } else {
            // analysis: the roller is a recipient and the opponent is the marked enemy
            if (sameTarget(e, ctx.opponent) && (e.recipients ?? []).some((r) => mine(r, ctx.roller))) out.push(e);
        }
    }
    const seen = new Set();
    return out.filter((e) => (seen.has(e.id) ? false : seen.add(e.id)));
}

/**
 * The modifier of a roll. More than one candidate (two marked tokens) is never added up: the GM chooses one (`chosenId`), until then nothing applies and
 * `needsChoice` is true. Each entry has { id, effect, value, source } so the dialog and the chat can show the same calculation.
 */
export function resolveModifier(effects, ctx, chosenId = null) {
    const cands = candidatesFor(effects, ctx);
    const view = (e) => ({ id: e.id, effect: e.effect, tier: e.tier, value: e.value, sourceCombatantId: e.sourceCombatantId, sourceTokenUuid: e.sourceTokenUuid });
    if (cands.length === 0) return { applied: null, candidates: [], needsChoice: false, value: 0 };
    if (cands.length === 1) return { applied: view(cands[0]), candidates: cands.map(view), needsChoice: false, value: cands[0].value };
    const chosen = cands.find((e) => e.id === chosenId);
    return { applied: chosen ? view(chosen) : null, candidates: cands.map(view), needsChoice: !chosen, value: chosen ? chosen.value : 0 };
}

/**
 * Does the effect end now? At the start of the next turn of its SOURCE combatant (not in the turn it was applied), or when source or target left the
 * combat. `turn` is the turn that just started: { combatantId, round, turn }. Pure and idempotent: it only decides.
 */
export function endsAt(effect, started, present = null) {
    if (present && (!present.has(effect.sourceCombatantId) || !present.has(effect.targetCombatantId))) return 'removed';
    if (!started) return null;
    if (started.combatantId !== effect.sourceCombatantId) return null;
    if (started.round === effect.startRound && started.turn === effect.startTurn) return null;
    const later = started.round > effect.startRound || (started.round === effect.startRound && started.turn > effect.startTurn);
    return later ? 'expired' : null;
}

/** The effects that stay after a turn start / a roster change, and the ended ones with the reason */
export function sweep(effects, started, present = null) {
    const keep = [];
    const ended = [];
    for (const e of effects ?? []) {
        const why = endsAt(e, started, present);
        if (why) ended.push({ effect: e, reason: why });
        else keep.push(e);
    }
    return { keep, ended };
}
