/**
 * Explosive Collar and Remote Detonator (Imperium Maledictum pp. 143-144, 134) (pure).
 * The collar item holds the state (worn by whom, which detonator, the fitted time), the detonator holds the link back and the single use.
 * Exactly one detonator belongs to a collar. A failed removal test is NOT a death: it only asks the GM. The trigger is confirmed by the GM and
 * written as a death record (combat/death-service.mjs) that can be taken back; the detonator is used up once and a second click does nothing.
 */
export const COLLAR_FLAG = 'collar';
export const DETONATOR_FLAG = 'detonator';
export const REMOVE_MODIFIER = -30;
export const MIN_UNCONSCIOUS_SECONDS = 60;

export const isCollar = (name) => String(name ?? '').trim().toLowerCase() === 'explosive collar';
export const isDetonator = (name) => String(name ?? '').trim().toLowerCase() === 'remote detonator';

/** Fit the collar: it is free, the detonator is free, the target is helpless for at least a minute (the binder confirms it) */
export function canFit({ collar = null, detonator = null, targetUuid = null, helplessMinute = false } = {}) {
    if (collar?.wornByUuid) return { ok: false, reason: 'The collar is already fitted.' };
    if (!targetUuid) return { ok: false, reason: 'No target.' };
    if (!detonator) return { ok: false, reason: 'No free Remote Detonator for this collar.' };
    if (detonator.collarUuid || detonator.used) return { ok: false, reason: 'This detonator is already linked or used.' };
    if (!helplessMinute) return { ok: false, reason: 'The target must be unconscious or incapacitated for at least one minute.' };
    return { ok: true, reason: '' };
}

export const fitted = ({ targetUuid, targetName = '', detonatorUuid, at = 0, by = '' }) => ({ wornByUuid: targetUuid, wornByName: targetName, detonatorUuid, at, by });

/** A removal test: success takes the collar off; failure only warns (GM decides); no result is never a death */
export function removalResult({ success }) {
    return success ? { removed: true, askGM: false } : { removed: false, askGM: true };
}

/** The GM confirms the trigger: only a fitted collar with an unused detonator, once */
export function planDetonation({ collar, detonator, confirmed = false } = {}) {
    if (!collar?.wornByUuid) return { ok: false, reason: 'The collar is not worn by anyone.' };
    if (!detonator || detonator.used) return { ok: false, reason: 'The detonator is already used.' };
    if (detonator.collarUuid !== collar.uuid) return { ok: false, reason: 'This detonator does not belong to the collar.' };
    if (!confirmed) return { ok: false, reason: 'The GM has not confirmed.' };
    return { ok: true, reason: '' };
}

export const usedDetonator = (detonator, { eventId, at = 0 }) => ({ ...detonator, used: true, eventId, usedAt: at });
/** Taking the trigger back (GM): the detonator can be used again */
export const restoredDetonator = (detonator) => ({ ...detonator, used: false, eventId: null, usedAt: null });
