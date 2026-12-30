/** Where is a Haywire field? (no Foundry globals at import time: the rolls import this) */
import { circleTouchesRect } from '../rules/tactical/screech.mjs';
import { currentLevel, isOver, strongest } from '../rules/tactical/haywire.mjs';
import { stateOf } from './tactical-store.mjs';

/** The current level of the strongest field that touches a token (null = none). Offered to the rules of tests and movement; the GM buttons correct it. */
export function fieldAt(token, combat = game.combat) {
    if (!token || !combat) return null;
    const px = token.parent.grid.size / token.parent.grid.distance;
    const rect = { x: token.x, y: token.y, w: token.width * token.parent.grid.size, h: token.height * token.parent.grid.size };
    const levels = stateOf(combat).fields.filter((f) => f.sceneId === token.parent.id && !isOver(f) && circleTouchesRect(f.center, f.radiusM * px, rect)).map(currentLevel);
    return strongest(levels);
}

/** The Haywire level at the (active) token of an actor, for the rolls: null = none. */
export function haywireLevelFor(actor, tokenUuid = null) {
    const doc = (tokenUuid ? fromUuidSync(tokenUuid) : null) ?? actor?.getActiveTokens?.()[0]?.document;
    return fieldAt(doc);
}
