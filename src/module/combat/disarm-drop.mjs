/**
 * Disarm on the map (Foundry side of rules/disarm.mjs). Everything that changes documents runs on the active GM client:
 *  - 'disarm-drop': the attacker won the opposed test; the weapon of the foe moves into a container actor and, if the foe has a token, a
 *    "dropped weapon" token marks it on the map. The chat card offers "Take the weapon" from 3 degrees of success.
 *  - 'disarm-take': the player presses the button; the GM client validates (the user owns the attacker, the degrees, the free hand, the weapon
 *    is still in the container) and moves the weapon into the free hand. Each operation has one id: a repeated request does nothing.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { cloneItemData, verifyCopy } from '../rules/item-copy.mjs';
import { describeWeapon, handsOfActor, handForNewWeapon, HANDS_FLAG, assignHand } from '../rules/hands.mjs';
import { disarmedWeapon, takeProblem, TAKE_DEGREES } from '../rules/disarm.mjs';
import { isOneHanded } from '../rules/combat-talents.mjs';

const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
const FLAG = 'droppedWeapon';
const mayAct = (user, actor) => !!user && !!actor && (user.isGM || actor.testUserPermission(user, 'OWNER'));
const actorOf = async (uuid) => {
    const doc = await fromUuid(uuid);
    return doc?.actor ?? doc ?? null;
};
let queue = Promise.resolve();
const enqueue = (fn) => (queue = queue.then(fn).catch((e) => console.error('Dark Heresy 2e | disarm', e)));
const shared = (data, fn) => enqueue(() => runOnce({ id: data.opId, kind: data.type, label: data.type }, () => fn(data)));
const say = (content) => ChatMessage.create({ content: `<div class="dh-ui dh-card dh-card--ornate">${content}</div>` });

/** The attacker side: the test was won. Runs on any client; the GM client does the work. */
export function requestDisarmDrop({ attacker, target, targetTokenUuid = null, degrees = 0 }) {
    const data = { type: 'disarm-drop', attackerUuid: attacker.uuid, targetUuid: target.uuid, targetTokenUuid, degrees: Number(degrees) || 0, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(data, runDrop);
    if (!hasGM()) return ui.notifications.warn('No GM is here to move the weapon: the foe drops it, the GM moves the item.');
    return sendRequest(data);
}

export function requestDisarmTake({ containerUuid, attackerUuid }) {
    const data = { type: 'disarm-take', containerUuid, attackerUuid, userId: game.user.id, opId: foundry.utils.randomID(16) };
    if (isExecutor()) return shared(data, runTake);
    if (!hasGM()) return ui.notifications.warn('No GM is here to witness this.');
    return sendRequest(data);
}

async function runDrop({ attackerUuid, targetUuid, targetTokenUuid, degrees, userId }) {
    const attacker = await actorOf(attackerUuid);
    const target = await actorOf(targetUuid);
    const user = game.users.get(userId);
    if (!mayAct(user, attacker) || !target) return { status: 'refused' };
    const hands = handsOfActor(target, SYSTEM_ID);
    const weapon = disarmedWeapon(target.items.filter((i) => i.type === 'weapon').map((w) => ({ id: w.id, name: w.name, equipped: !!w.system?.equipped, isMelee: !!w.isMelee, implanted: !!w.getFlag?.(SYSTEM_ID, 'implanted') })), hands);
    if (!weapon) {
        await say(`<p><b>Disarm</b>: ${esc(target.name)} wields no weapon that can be dropped.</p>`);
        return { status: 'nothing' };
    }
    const item = target.items.get(weapon.id);
    const source = item.toObject();
    const { data, idMap } = cloneItemData(source, { quantity: null });
    data.system = { ...data.system, equipped: false };
    // the container: an actor that anyone may open, so the normal transfer between characters can move the weapon on
    const container = await Actor.create({ name: `Dropped: ${item.name}`, type: 'npc', img: item.img, ownership: { default: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }, flags: { [SYSTEM_ID]: { [FLAG]: { from: target.name, takerUuid: attacker.uuid, degrees } } } });
    const [copy] = await container.createEmbeddedDocuments('Item', [data]);
    const problems = verifyCopy(source, copy.toObject(), idMap);
    if (problems.length) {
        await container.delete();
        ui.notifications.error(`Disarm: the weapon could not be copied (${problems.join('; ')}).`);
        return { status: 'failed' };
    }
    // the hands of the foe no longer point at the weapon
    const stored = target.getFlag(SYSTEM_ID, HANDS_FLAG) ?? {};
    await target.setFlag(SYSTEM_ID, HANDS_FLAG, assignHand(stored, { id: item.id, oneHanded: true }, ''));
    await item.delete({ dhForce: true });
    // the marker on the map: next to the foe
    const foeToken = targetTokenUuid ? await fromUuid(targetTokenUuid) : null;
    const scene = foeToken?.parent ?? null;
    let markerUuid = null;
    if (scene && foeToken) {
        const size = scene.grid?.size ?? 100;
        const [marker] = await scene.createEmbeddedDocuments('Token', [{ name: container.name, actorId: container.id, actorLink: true, x: foeToken.x + size, y: foeToken.y, width: 1, height: 1, disposition: 0, texture: { src: item.img, scaleX: 0.6, scaleY: 0.6 } }]);
        markerUuid = marker?.uuid ?? null;
    }
    await container.setFlag(SYSTEM_ID, FLAG, { from: target.name, takerUuid: attacker.uuid, degrees, markerUuid });
    const canTake = degrees >= TAKE_DEGREES;
    await say(`<h3>Disarm</h3><p>${esc(target.name)} drops ${esc(item.name)}.${markerUuid ? ' It lies on the ground next to them.' : ''}</p>${canTake ? `<p>${esc(attacker.name)} scored ${degrees} degrees of success and may take it into a free hand.</p><p><button type="button" data-disarm-take="${esc(container.uuid)}" data-disarm-by="${esc(attacker.uuid)}">Take the weapon</button></p>` : '<p class="dh-note">Anyone may pick it up later (it waits in the marker; the item moves between characters as usual).</p>'}`);
    return { status: 'done', container: container.uuid };
}

async function runTake({ containerUuid, attackerUuid, userId }) {
    const container = await actorOf(containerUuid);
    const attacker = await actorOf(attackerUuid);
    const user = game.users.get(userId);
    if (!mayAct(user, attacker)) return { status: 'refused' };
    const info = container?.getFlag(SYSTEM_ID, FLAG);
    const item = container?.items.find((i) => i.type === 'weapon');
    const desc = item ? describeWeapon(item) : null;
    const weapon = desc ? { id: item.id, oneHanded: isOneHanded(desc) } : null;
    const stored = attacker?.getFlag(SYSTEM_ID, HANDS_FLAG) ?? {};
    const problem = !info ? 'The weapon is not here any more.' : info.takerUuid !== attacker.uuid ? 'Only the fighter who won the Disarm may take the weapon this way.'
        : takeProblem({ degrees: info.degrees, stored, resolved: handsOfActor(attacker, SYSTEM_ID), weapon, alreadyTaken: !item });
    if (problem) {
        ui.notifications.warn(problem);
        return { status: 'refused', problem };
    }
    const source = item.toObject();
    const { data, idMap } = cloneItemData(source, { quantity: null });
    data.system = { ...data.system, equipped: true };
    const [copy] = await attacker.createEmbeddedDocuments('Item', [data]);
    const problems = verifyCopy(source, copy.toObject(), idMap);
    if (problems.length) {
        await copy.delete().catch(() => {});
        ui.notifications.error(`Disarm: the weapon could not be copied (${problems.join('; ')}).`);
        return { status: 'failed' };
    }
    const next = handForNewWeapon(stored, handsOfActor(attacker, SYSTEM_ID), { id: copy.id, oneHanded: weapon.oneHanded });
    if (next) await attacker.setFlag(SYSTEM_ID, HANDS_FLAG, next);
    const markerUuid = info.markerUuid;
    await container.delete();
    if (markerUuid) await (await fromUuid(markerUuid))?.delete().catch(() => {});
    await say(`<p><b>Disarm</b>: ${esc(attacker.name)} takes ${esc(copy.name)} into a free hand.</p>`);
    return { status: 'done' };
}

/** Socket requests (on the active GM client) and the button of the card */
export function registerDisarmDrop() {
    game.socket.on(`system.${SYSTEM_ID}`, (data) => {
        if (!isExecutor()) return;
        if (data?.type === 'disarm-drop') shared(data, runDrop);
        else if (data?.type === 'disarm-take') shared(data, runTake);
    });
    Hooks.on('renderChatMessageHTML', (message, html) => {
        html.querySelectorAll('button[data-disarm-take]').forEach((b) => b.addEventListener('click', () => {
            b.disabled = true;
            requestDisarmTake({ containerUuid: b.dataset.disarmTake, attackerUuid: b.dataset.disarmBy });
        }));
    });
}
