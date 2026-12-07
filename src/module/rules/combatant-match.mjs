/**
 * Which combatant belongs to a character (pure, duck-typed). A copy of an enemy on the map (an unlinked token) has its own values: its
 * actions and Reactions belong to ITS combatant, never to the first combatant that shares the original actor.
 *   - the actor of the combatant itself (or the same actor by uuid, the uuid of a token actor names the token)
 *   - the actor of a token: only the combatant of that token
 *   - the original actor (not a token actor): only the combatants whose token is linked to it
 */
export function combatantIsActor(combatant, actor) {
    if (!combatant || !actor) return false;
    if (combatant.actor === actor) return true;
    if (actor.uuid && combatant.actor?.uuid === actor.uuid) return true;
    if (actor.isToken) return !!actor.token?.id && combatant.tokenId === actor.token.id;
    return combatant.actorId === actor.id && combatant.token?.actorLink !== false;
}
