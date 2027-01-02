/**
 * The ONE place that turns the stored tactical effects into modifiers (dialog preview and real roll use the same function, rules/tactical/effects.mjs).
 * Every contribution is returned with its source so the dialog and the chat show the same calculation.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { resolveModifier } from '../rules/tactical/effects.mjs';
import { stateOf } from './tactical-store.mjs';
import { EFFECTS } from '../rules/tactical/effects.mjs';

const combatantOfToken = (combat, tokenUuid) => (tokenUuid ? combat.combatants.find((c) => c.token?.uuid === tokenUuid) : null);
const combatantOfActor = (combat, actor) => (actor ? combat.combatants.find((c) => c.actorId === actor.id || c.actor?.uuid === actor.uuid) : null);
const ref = (c) => (c ? { combatantId: c.id, tokenUuid: c.token?.uuid ?? null } : null);

/**
 * @param kind 'attack' | 'defence' | 'penetration'
 * @param roller { actor, tokenUuid? } who makes the roll (the attacker for an attack and a hit, the defender for a defence)
 * @param opponent { actor, tokenUuid? } the other side of the roll
 * @returns {{ value, applied, candidates, needsChoice, label }} value 0 when nothing applies
 */
export function tacticalModifier(kind, roller, opponent, combat = game.combat) {
    const none = { value: 0, applied: null, candidates: [], needsChoice: false, label: '' };
    if (!combat?.started) return none;
    const state = stateOf(combat);
    if (!state.effects.length) return none;
    const a = ref(combatantOfToken(combat, roller.tokenUuid) ?? combatantOfActor(combat, roller.actor));
    const b = ref(combatantOfToken(combat, opponent.tokenUuid) ?? combatantOfActor(combat, opponent.actor));
    if (!a || (!b && !opponent.area)) return none;
    // Area fire can still be hindered, but has no single opponent for Analysis.
    if (opponent.area) {
        const r = resolveModifier(state.effects, { kind, roller: a, opponent: {} }, null);
        return { ...r, label: r.applied ? `${r.applied.effect} (level ${r.applied.tier})` : '' };
    }
    const chosen = state.choices?.[`${kind}:${a.combatantId}:${b.combatantId}`] ?? null;
    const r = resolveModifier(state.effects, { kind, roller: a, opponent: b }, chosen);
    const name = (id) => EFFECTS[id] ? id : id;
    return { ...r, label: r.applied ? `${name(r.applied.effect)} (level ${r.applied.tier})` : '' };
}

/** A line for the dialog when two effects compete and nothing applies until the GM chooses */
export const choiceNote = (m) => (m.needsChoice ? `Several tactical effects would apply (${m.candidates.map((c) => c.effect).join(', ')}): the GM chooses one, until then none applies.` : '');
export { SYSTEM_ID };
