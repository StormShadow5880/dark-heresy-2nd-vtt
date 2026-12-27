/**
 * Manufactorum: GM releases, blocks and authorisations (pure). House rules (the core book only says the GM decides, p. 119):
 * - BLOCK: an item key or a whole category cannot be bought or sold at this location.
 * - RELEASE: the GM lets one item be bought here although it is blocked, needs approval or an authorisation, or is exotic. A release is for the whole
 *   location (everybody) or for one character, permanent or once (it is used up by the next purchase). A release beats a block. An item with `access: 'gm'` (SL exclusive) is the exception: its release only opens the access, the roll stays.
 * - AUTHORISATION: a modifier of mode 'authorization' needs a key the character holds (GM sets them per character). The key is
 *   `modifier.authKey`, or the key of the modifier's scope when it has none.
 * Stored in the private part of the location: blockedItems [key], blockedCategories [type], releasedItems [{ id, key, actorId|null, once }].
 */
const asList = (x) => (Array.isArray(x) ? x : []);

/** Releases in the stored form; a plain string (key) counts as a permanent release for everybody */
export const normalizeReleases = (list) => asList(list).map((r, i) => (typeof r === 'string' ? { id: `r${i}:${r}`, key: r, actorId: null, once: false } : r)).filter((r) => r?.key);

export function isBlocked(location, desc) {
    return asList(location?.blockedItems).includes(desc.uuid) || asList(location?.blockedCategories).includes(desc.category);
}

/** The release that covers this purchase, or null (a release for the character is preferred and used up first) */
export function findRelease(location, desc, actorId) {
    // a release of a requisition is bound to the character, the item, the quality, the quantity and the market visit (a plain GM release has none of these)
    const list = normalizeReleases(location?.releasedItems).filter((r) => r.key === desc.uuid && (!r.actorId || r.actorId === actorId)
        && (!r.quality || r.quality === (desc.quality ?? 'common')) && (!r.qty || desc.qty === undefined || desc.qty <= r.qty) && (!r.visitId || r.visitId === desc.visitId));
    return list.find((r) => r.actorId && r.once) ?? list.find((r) => r.actorId) ?? list.find((r) => r.once) ?? list[0] ?? null;
}

export const requiredAuthorization = (modifier) => (modifier?.mode === 'authorization' ? (modifier.authKey ?? modifier.scope?.key ?? null) : null);
export const isAuthorised = (modifier, held = []) => {
    const need = requiredAuthorization(modifier);
    return need === null || asList(held).includes(need);
};

/**
 * What counts for one item and one character.
 * @returns {{ modifier, released, release, blocked, authorised, needs }} `modifier` is what evaluate() should get: a block turns into
 *   an 'unavailable' modifier, unless released (then nothing restricts)
 */
export function gate({ location, desc, modifier, actorId, held = [] }) {
    const release = findRelease(location, desc, actorId);
    const blocked = isBlocked(location, desc);
    // an item that needs the GM's release IN ADDITION to its rarity: the release opens the access, the availability roll still has to succeed
    // (a release of the GM alone makes it a normal item of the market; a roll alone never opens it)
    if (release && desc.access === 'gm') {
        const restricting = ['approval', 'authorization', 'unavailable'].includes(modifier?.mode);
        return { modifier: restricting ? null : modifier, released: true, accessGranted: true, rollRequired: true, release, blocked, authorised: true, needs: requiredAuthorization(modifier) };
    }
    if (release) return { modifier: null, released: true, release, blocked, authorised: true, needs: requiredAuthorization(modifier) };
    if (blocked) return { modifier: { mode: 'unavailable', id: 'block' }, released: false, release: null, blocked: true, authorised: false, needs: null };
    return { modifier, released: false, release: null, blocked: false, authorised: isAuthorised(modifier, held), needs: requiredAuthorization(modifier) };
}

/* ---- list changes (new location data; the old one is untouched) ---- */
const uniq = (list, x) => (list.includes(x) ? list : [...list, x]);
export const block = (location, key) => ({ ...location, blockedItems: uniq(asList(location.blockedItems), key) });
export const unblock = (location, key) => ({ ...location, blockedItems: asList(location.blockedItems).filter((k) => k !== key) });
export const blockCategory = (location, type) => ({ ...location, blockedCategories: uniq(asList(location.blockedCategories), type) });
export const unblockCategory = (location, type) => ({ ...location, blockedCategories: asList(location.blockedCategories).filter((k) => k !== type) });
export function release(location, { key, actorId = null, once = false, id, quality = null, qty = null, visitId = null }) {
    const list = normalizeReleases(location.releasedItems).filter((r) => !(r.key === key && (r.actorId ?? null) === actorId && !!r.once === once && (r.quality ?? null) === quality));
    return { ...location, releasedItems: [...list, { id, key, actorId, once, ...(quality ? { quality } : {}), ...(qty ? { qty } : {}), ...(visitId ? { visitId } : {}) }] };
}
export const revoke = (location, id) => ({ ...location, releasedItems: normalizeReleases(location.releasedItems).filter((r) => r.id !== id) });
/** Uses up a once-release after the purchase */
export const consume = (location, releaseRecord) => (releaseRecord?.once ? revoke(location, releaseRecord.id) : location);
