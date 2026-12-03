/**
 * The opposed test of a psychic power that the TARGET rolls itself (pure rules; the Foundry side is actions/opposed-request.mjs).
 * A player who owns the target gets a roll button on a chat card (the feeling of a real roll); targets without such a player roll automatically as before.
 */
export const REQUEST_STATES = Object.freeze({ open: 'open', rolling: 'rolling', done: 'done' });
export const ASK_TIMEOUT_MS = 90000;
export const ROLLING_GRACE_MS = 15000;

/** Does the target get a button? Only when the option is on and an active player (not a GM) owns the target; otherwise the roll is made at once. */
export function needsPlayerRoll({ enabled = true, owners = [] } = {}) {
    return !!enabled && owners.some((u) => u && u.active && !u.isGM);
}

/** May this user roll the opposed test of the target? The GM always may (for absent players); a player only for an owned target. */
export const canRollOpposed = ({ user, ownerIds = [] } = {}) => !!user && (!!user.isGM || ownerIds.includes(user.id));

/** The claim: only an open request can be rolled; the claim makes it 'rolling' so a second click or a second client cannot roll again */
export function claimRequest(flag) {
    if (!flag || flag.state !== REQUEST_STATES.open) return null;
    return { ...flag, state: REQUEST_STATES.rolling };
}

/** The roll as stored on the card (a Roll is stored as JSON) */
export function resultOf(check) {
    return { roll: check.roll.toJSON(), total: check.roll.total, success: !!check.success, dos: check.dos, dof: check.dof, ruleDos: check.ruleDos, ruleDof: check.ruleDof };
}

/** What the card shows */
export function requestView(flag) {
    const r = flag.result;
    return {
        ...flag,
        open: flag.state === REQUEST_STATES.open,
        rolling: flag.state === REQUEST_STATES.rolling,
        done: flag.state === REQUEST_STATES.done,
        resultText: r ? `${flag.label} ${r.total} vs ${flag.targetNumber} – ${r.success ? `${r.ruleDos} degree${r.ruleDos === 1 ? '' : 's'} of success` : 'failed'}` : '',
    };
}

/** After the wait: what to do when nobody rolled (the attacker's client rolls for the target) or when a roll is in progress */
export function timeoutAction(flag) {
    if (!flag || flag.state === REQUEST_STATES.done) return 'none';
    return flag.state === REQUEST_STATES.rolling ? 'wait' : 'autoroll';
}

/** The attacker's test as one line (shown on the attack card and in the resolution) */
export function sideText({ label, roll, target, success, degrees }) {
    return `${label} ${roll} vs ${target} – ${success ? `${degrees} degree${degrees === 1 ? '' : 's'} of success` : `failed${degrees ? ` by ${degrees} degree${degrees === 1 ? '' : 's'}` : ''}`}`;
}
