/**
 * Rites of Banishment (rules/banishment.mjs): a Half Action of the action list. The effect is a flag on the character; it ends at the beginning of
 * his next turn (GM client) or with the combat. Daemons within twice the Willpower Bonus get -10 on Willpower tests (a ticked offer in the test dialog).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { banishmentPenalty, banishmentRadius, banishmentRecord, banishmentStart, isDaemon } from '../rules/banishment.mjs';
import { guardAction } from './action-account.mjs';
import { chat, notify } from '../tactical/texts.mjs';

export const FLAG = 'banishment';
export const hasBanishment = (actor) => hasTalent(talentsOf(actor?.items), 'Rites of Banishment');

export async function startBanishment(actor) {
    const check = banishmentStart({ talents: talentsOf(actor.items), active: !!actor.getFlag(SYSTEM_ID, FLAG) });
    if (!check.ok) return notify.warn(`Rites of Banishment: ${check.reason}.`), false;
    if (!(await guardAction(actor, { name: 'Rites of Banishment', cost: 1 }))) return false;
    const radius = banishmentRadius(actor.characteristics?.willpower?.bonus);
    await actor.setFlag(SYSTEM_ID, FLAG, banishmentRecord({ radius, combatId: game.combat?.started ? game.combat.id : null, by: actor.name }));
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card"><h3>Rites of Banishment</h3><p>${foundry.utils.escapeHTML(`${actor.name} speaks the litanies: until the beginning of the next turn Daemons within ${radius} m suffer −10 on Willpower tests.`)}</p></div>` });
    return true;
}

/** The penalty of this creature now: the records of all characters on the scene, the distance measured between the tokens */
export function banishmentFor(actor, charKey) {
    const token = actor?.getActiveTokens?.()[0];
    if (!token || !canvas?.tokens) return 0;
    const daemon = isDaemon([...actor.items].filter((i) => i.type === 'trait').map((i) => i.name));
    if (!daemon) return 0;
    const records = [];
    for (const t of canvas.tokens.placeables) {
        const rec = t.actor?.getFlag?.(SYSTEM_ID, FLAG);
        if (rec) records.push({ radius: rec.radius, distance: canvas.grid.measurePath([token.center, t.center]).distance });
    }
    return banishmentPenalty({ daemon, charKey, records });
}

/** The effect ends at the beginning of the next turn of the speaker and with the combat */
export function registerBanishment() {
    Hooks.on('updateCombat', async (combat, changed) => {
        if (!game.user.isGM || (changed.turn === undefined && changed.round === undefined)) return;
        const actor = combat.combatant?.actor;
        if (actor?.getFlag(SYSTEM_ID, FLAG)) await actor.unsetFlag(SYSTEM_ID, FLAG);
    });
    Hooks.on('deleteCombat', async (combat) => {
        if (!game.user.isGM) return;
        for (const actor of game.actors) if (actor.getFlag(SYSTEM_ID, FLAG)?.combatId === combat.id) await actor.unsetFlag(SYSTEM_ID, FLAG);
    });
}
