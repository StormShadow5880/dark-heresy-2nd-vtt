/**
 * Shocking (pure). Rule as given for this project:
 *   After at least 1 damage actually suffered from a Shocking weapon (after armour and Toughness Bonus) the target makes a Toughness test (+0).
 *   Success: no further effect. Failure: 1 Fatigue and Stunned for ceil(degrees of failure / 2) rounds.
 * The degrees of failure are the RULE degrees (a plain failure is 1 degree, see rules/degrees.mjs).
 *
 * Open question that is NOT decided here: does every hit of a burst / several hits on the same target call for its own test? The existing
 * damage cards list the Shocking effect on every hit, so every hit with actual damage gets its own offer (one operation id per hit).
 */
export const SHOCKING = 'shocking';

/** Does this hit call for the Shocking test? wounds + critical = what the target actually suffered */
export const shockingOffer = ({ specials = [], wounds = 0, critical = 0 } = {}) => specials.includes(SHOCKING) && (Number(wounds) || 0) + (Number(critical) || 0) >= 1;

/** @param dof the rule degrees of failure (>= 1 on a failure) @returns {{resisted, fatigue, rounds}} */
export function shockingOutcome({ success, dof }) {
    if (success) return { resisted: true, fatigue: 0, rounds: 0 };
    const d = Math.max(1, Math.floor(Number(dof) || 1));
    return { resisted: false, fatigue: 1, rounds: Math.ceil(d / 2) };
}

/**
 * The offers of a chat message (plain data of its flags): one per hit that did damage.
 * @returns {{key: string, targetUuid: string, weapon: string, label: string}[]}
 */
export function offersOf({ assign = null, attack = null } = {}) {
    const out = [];
    if (assign?.shocking && !assign.undone) out.push({ key: 'assign:0', targetUuid: assign.uuid, weapon: assign.shocking.weapon ?? '', label: assign.name ?? '' });
    for (const t of attack?.targets ?? []) {
        if (t.state !== 'done' || t.undone) continue;
        (t.result?.hits ?? []).forEach((h, i) => {
            if (shockingOffer({ specials: h.shocking ? [SHOCKING] : [], wounds: h.wounds, critical: h.critical })) out.push({ key: `${t.rowId ?? t.uuid}:${i}`, targetUuid: t.uuid, weapon: h.weaponName ?? attack.weaponName ?? '', label: t.name ?? '' });
        });
    }
    return out;
}

/** The operation id of one offer (a repeated request of the same hit is the same operation) */
export const shockingOpId = (messageId, key) => `shocking:${messageId}:${key}`;
