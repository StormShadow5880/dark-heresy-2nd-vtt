/**
 * Taking back damage that was assigned by hand (card "Assign Damage" / the damage tool). The card carries the change as a flag; the GM client
 * marks it first and then gives the wounds, critical damage and Fatigue back relative to the character as it is now (rules/damage-undo.mjs).
 * The hits of an attack card are taken back in combat-resolution-manager.mjs (same rules, same permissions).
 */
import { shockingOffer } from '../rules/shocking.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { deltaOf, hasDelta, mayUndo, undoPatch, undoText } from '../rules/damage-undo.mjs';

export const ASSIGN = 'assignDamage';
const SOCKET = `system.${SYSTEM_ID}`;

/** The flag of a new assign-damage card: who was hit (uuid, also of an unlinked token) and what was taken */
export const assignFlag = (actor, data) => ({
    [SYSTEM_ID]: {
        [ASSIGN]: {
            uuid: actor.uuid, name: actor.name, wounds: data.damageTaken, critical: data.criticalDamageTaken, fatigue: data.fatigueTaken, criticalId: data.criticalId ?? null,
            // a killing hit: the death record of this token is void when the hit is taken back
            death: data.deathEvent ?? null,
            // a Shocking hit that did damage offers the Shocking test on the card (actions/shocking.mjs)
            shocking: shockingOffer({ specials: data.hit?.specials ?? [], wounds: data.damageTaken, critical: data.criticalDamageTaken }) ? { weapon: data.hit?.weaponName ?? '' } : null,
        },
    },
});

/** GM client: the claim and the change */
export async function undoAssigned(messageId, userId) {
    const message = game.messages.get(messageId);
    const flag = message?.getFlag(SYSTEM_ID, ASSIGN);
    if (!flag || flag.undone) return;
    const delta = deltaOf(flag);
    if (!hasDelta(delta)) return;
    const doc = await fromUuid(flag.uuid);
    const actor = doc?.actor ?? doc;
    const user = game.users.get(userId);
    if (!actor || !mayUndo({ isGM: !!user?.isGM, isOwner: !!user && actor.testUserPermission(user, 'OWNER') })) {
        if (userId === game.user.id) ui.notifications.warn(`${user?.name ?? 'This user'} may not take this hit back.`);
        return;
    }
    await message.setFlag(SYSTEM_ID, ASSIGN, { ...flag, undone: { by: userId, at: Date.now() } });
    try {
        await actor.update(undoPatch(actor.system, delta));
        if (flag.death?.eventId) (await import('../combat/death-service.mjs')).revokeDeath(flag.death);
    } catch (error) {
        await message.setFlag(SYSTEM_ID, ASSIGN, flag);
        throw error;
    }
}

/** Called for every rendered chat message: the Undo button of an assign-damage card */
export function bindUndoMessage(message, html) {
    const flag = message.getFlag?.(SYSTEM_ID, ASSIGN);
    const card = html.querySelector('.dh-card');
    if (!flag || !card) return;
    const delta = deltaOf(flag);
    if (!hasDelta(delta)) return;
    const foot = document.createElement('p');
    foot.className = 'dh-card__foot dh-card__foot--center';
    if (flag.undone) {
        foot.innerHTML = '<span class="dh-note dh-note--alert">Taken back: the wounds of this hit were given back.</span>';
        return card.append(foot);
    }
    const actor = (() => {
        try {
            const doc = fromUuidSync(flag.uuid);
            return doc?.actor ?? doc;
        } catch {
            return null;
        }
    })();
    if (!game.user.isGM && !actor?.isOwner) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'dh-btn dh-target__undo';
    button.dataset.tooltip = 'Give back the wounds, critical damage and Fatigue of this hit. Later changes of the character stay.';
    button.innerHTML = '<i class="fa-solid fa-rotate-left" aria-hidden="true"></i><span>Undo</span>';
    button.addEventListener('click', async (ev) => {
        ev.preventDefault();
        const { confirmDialog } = await import('../prompts/dialog-helpers.mjs');
        const ok = await confirmDialog({ title: 'Take the hit back?', content: `<p>Give back ${undoText(delta)} to ${foundry.utils.escapeHTML(flag.name ?? 'the target')}? Later changes of the character stay.</p>` });
        if (!ok) return;
        button.disabled = true;
        if (game.user.isGM) return undoAssigned(message.id, game.user.id);
        if (!game.users.activeGM) {
            button.disabled = false;
            return ui.notifications.warn('No GM is here to put this right.');
        }
        game.socket.emit(SOCKET, { type: 'undo-assign', messageId: message.id, userId: game.user.id });
    });
    foot.append(button);
    card.append(foot);
}
