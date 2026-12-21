/**
 * Repair by another character (e.g. a tech-priest): the owner of the item (or the GM) offers the repair to ONE helper character,
 * the helper's player accepts and rolls. The executor keeps the grant for a short time; the result of the roll counts only with a valid grant,
 * and a grant is used up by the first applied result (pure, tested; the executor holds the instance).
 */
export const GRANT_TTL = 30 * 60 * 1000;

export function createGrants({ now = () => Date.now(), ttl = GRANT_TTL } = {}) {
    const map = new Map();
    const key = (itemUuid, helperActorId) => `${itemUuid}|${helperActorId}`;
    const live = (g) => !!g && g.until > now();
    return {
        offer(itemUuid, helperActorId, by) {
            if (!itemUuid || !helperActorId) return false;
            map.set(key(itemUuid, helperActorId), { by, until: now() + ttl });
            return true;
        },
        valid: (itemUuid, helperActorId) => live(map.get(key(itemUuid, helperActorId))),
        consume(itemUuid, helperActorId) {
            const k = key(itemUuid, helperActorId);
            const ok = live(map.get(k));
            map.delete(k);
            return ok;
        },
        size: () => [...map.values()].filter(live).length,
    };
}

/** Which characters can be asked: player characters other than the item's holder, with an active non-GM owner */
export function helperCandidates(actors, holderId) {
    return actors.filter((a) => a.id !== holderId && a.type !== 'npc' && (a.owners?.length ?? 0) > 0).map((a) => ({ id: a.id, name: a.name, owners: a.owners }));
}
