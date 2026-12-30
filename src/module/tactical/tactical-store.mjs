/**
 * The persistent record of the tactical actions: ONE flag on the Combat document (so it vanishes with the combat, no sticky effect after the fight).
 * { v, effects: [record], ops: { id: op }, fields: [haywire field], cooldowns: { actorId: { round, roll, readyRound } }, fatigue: ["actor:round"], choices: { pair: effectId } }
 * Everybody reads (flags are replicated); ONLY the executor writes (never a player client). No actors or items are copied into it.
 */
import { SYSTEM_ID } from '../system-id.mjs';

const FLAG = 'tactical';
const EMPTY = () => ({ v: 1, effects: [], ops: {}, fields: [], cooldowns: {}, fatigue: [], choices: {} });

export const stateOf = (combat = game.combat) => ({ ...EMPTY(), ...(foundry.utils.deepClone(combat?.getFlag(SYSTEM_ID, FLAG) ?? {})) });

/** Reads fresh, lets `mutate(state)` change the copy, writes it (executor only). Returns the new state or null when nothing could be written. */
export async function change(mutate, combat = game.combat) {
    if (!combat) return null;
    const state = stateOf(combat);
    const next = (await mutate(state)) ?? state;
    await combat.setFlag(SYSTEM_ID, FLAG, next);
    return next;
}

export const opOf = (id, combat = game.combat) => stateOf(combat).ops[id] ?? null;
export const effectsOn = (combat = game.combat) => stateOf(combat).effects;
