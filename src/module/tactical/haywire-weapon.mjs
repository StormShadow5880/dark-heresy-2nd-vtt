/**
 * Weapons and grenades with Haywire (X): a SUCCESSFUL attack makes a field of X metres around the target (or the chosen point of a grenade). The same resolver as
 * Binaric Screech rolls the strength (1d10) and the decay; a second field in the same place does not add, only the strongest level counts (fieldAt). If the shot
 * misses or the unit of the scene is not metres, nothing is placed: the GM places the field by hand (a note says so).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { isExecutor, runOnce, sendRequest, hasGM } from '../actions/gm-executor.mjs';
import { chat } from './texts.mjs';

const SOCKET = `system.${SYSTEM_ID}`;
const unitIsMetres = (scene) => /^(m|meter|metre|metres|meters)$/i.test(String(scene?.grid?.units ?? '').trim());

/** The attack was made (called by ActionData after the card): only a hit with Haywire (X) places a field */
export async function haywireOfAttack(rd) {
    const special = rd?.attackSpecials?.find((s) => s.name === 'Haywire');
    if (!special || !game.combat?.started || !rd.sourceActor) return;
    const x = Number(special.level) || 0;
    const scene = canvas?.scene;
    const note = (text) => chat({ content: `<div class="dh-ui dh-card"><h3>Haywire (${x})</h3><p>${foundry.utils.escapeHTML(text)}</p></div>` });
    if (!rd.success) return note('The attack missed: no Haywire field is placed. If the weapon strays (a thrown grenade), the GM places the field by hand.');
    if (x < 1) return note('Haywire without a radius: the GM places the field by hand.');
    if (!unitIsMetres(scene)) return note(`The scene unit "${scene?.grid?.units ?? ''}" is not metres: the GM places the field by hand.`);
    const token = rd.targetTokenUuid ? await fromUuid(rd.targetTokenUuid) : null;
    const point = rd.targetPoint && !rd.targetActor ? rd.targetPoint : token ? { x: token.x + (token.width * scene.grid.size) / 2, y: token.y + (token.height * scene.grid.size) / 2 } : null;
    if (!point) return note('No target point: the GM places the field by hand.');
    const combat = game.combat;
    const combatant = combat.combatants.find((c) => c.actorId === rd.sourceActor.id && c.id === combat.combatant?.id) ?? combat.combatants.find((c) => c.actorId === rd.sourceActor.id);
    const payload = { type: 'tactical-haywire', opId: foundry.utils.randomID(16), userId: game.user.id, sceneId: scene.id, point: { x: point.x, y: point.y }, radiusM: x, anchorCombatantId: combatant?.id ?? null, sourceTokenUuid: rd.sourceTokenUuid ?? null, weapon: rd.weapon?.name ?? rd.name ?? 'Haywire weapon' };
    if (isExecutor()) return runOnce({ id: payload.opId, kind: payload.type, label: 'haywire' }, async () => (await import('./binaric-screech.mjs')).applyHaywireWeapon(payload));
    if (hasGM()) await sendRequest(payload);
}
export { SOCKET };
