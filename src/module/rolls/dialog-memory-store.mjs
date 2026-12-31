/** Memory of the attack dialog (rules/dialog-memory.mjs): in memory only, per character, gone with a reload; another combat empties it */
import { recall, snapshot } from '../rules/dialog-memory.mjs';

const store = new Map();
const keyOf = (actor) => actor?.uuid ?? actor?.id ?? null;
const combatId = () => game.combat?.id ?? null;

export function rememberAttack(actor, data) {
    const key = keyOf(actor);
    if (!key) return;
    store.set(key, snapshot({ visibility: data.visibility, difficulty: data.modifiers?.difficulty, modifier: data.modifiers?.modifier }, combatId()));
}

/** @returns the remembered values or null */
export const recallAttack = (actor) => recall(store.get(keyOf(actor)), combatId());

export function forgetAttack(actor) {
    store.delete(keyOf(actor));
}
