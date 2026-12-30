/** Baneful Presence (X) on the scene: the creatures with the trait and their distance to the token of the actor (the Foundry side of rules/test-offers.mjs) */
import { traitLevel } from '../rules/tactical/daemonic.mjs';

export function banefulCreaturesNear(actor) {
    try {
        const tokens = globalThis.canvas?.tokens?.placeables ?? [];
        const own = actor?.getActiveTokens?.()[0] ?? tokens.find((t) => t.actor?.id === actor?.id);
        if (!own) return [];
        const out = [];
        for (const t of tokens) {
            if (!t.actor || t.actor.id === actor.id || t.document?.hidden) continue;
            const x = traitLevel([...t.actor.items].filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system?.level })), 'Baneful Presence');
            if (!x) continue;
            const distance = Math.floor(canvas.grid.measurePath([own.center, t.center]).distance);
            out.push({ name: t.name, x, distance });
        }
        return out;
    } catch {
        return [];
    }
}
