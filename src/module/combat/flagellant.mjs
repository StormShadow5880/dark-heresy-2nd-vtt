/**
 * Flagellant (rules/flagellant.mjs): an entry of the action list (Full Action). The Fatigue is booked at once (no wounds), the effect is a flag
 * on the actor that ends after an hour of game time or with the combat it was started in.
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { flagellantActive, flagellantFatigue, flagellantRecord, flagellantStart } from '../rules/flagellant.mjs';
import { guardAction } from './action-account.mjs';
import { chat, notify } from '../tactical/texts.mjs';

export const FLAG = 'flagellant';
const esc = (t) => foundry.utils.escapeHTML(String(t ?? ''));
export const hasFlagellant = (actor) => hasTalent(talentsOf(actor?.items), 'Flagellant');

export function flagellantOn(actor) {
    const combat = game.combat;
    return flagellantActive({ record: actor?.getFlag?.(SYSTEM_ID, FLAG) ?? null, now: Number(game.time?.worldTime ?? 0), combatId: combat?.id ?? null, started: !!combat?.started });
}

export async function startFlagellant(actor) {
    const check = flagellantStart({ talents: talentsOf(actor.items), willpower: actor.characteristics?.willpower?.total, active: flagellantOn(actor) });
    if (!check.ok) return notify.warn(`Flagellant: ${check.reason}.`), false;
    if (!(await guardAction(actor, { name: 'Flagellant', cost: 2 }))) return false;
    const roll = await new Roll('1d5').evaluate();
    const fatigue = flagellantFatigue(roll.total);
    await actor.update({ 'system.fatigue.value': Number(actor.system.fatigue?.value ?? 0) + fatigue });
    const combat = game.combat?.started ? game.combat : null;
    await actor.setFlag(SYSTEM_ID, FLAG, flagellantRecord({ now: Number(game.time?.worldTime ?? 0), combatId: combat?.id ?? null }));
    await chat({ speaker: ChatMessage.getSpeaker({ actor }), rolls: [roll], content: `<div class="dh-ui dh-card"><h3>Flagellant</h3><p>${esc(`${actor.name} scourges themself: 1d5−2 = ${roll.total - 2}, so ${fatigue} level${fatigue === 1 ? '' : 's'} of Fatigue (no wounds).`)}</p><p class="dh-note">+10 on Willpower tests to resist Fear, Pinning, psychic powers and Corruption for one hour or until the end of this encounter. The character may fall into a Frenzy as a Free Action meanwhile.</p></div>` });
    return true;
}

/** The effect ends with the combat it was started in and after the hour (the flag is removed, nothing else was changed) */
export function registerFlagellant() {
    const sweep = async (combatId = null) => {
        if (!game.user.isGM) return;
        const now = Number(game.time?.worldTime ?? 0);
        for (const actor of game.actors) {
            const record = actor.getFlag(SYSTEM_ID, FLAG);
            if (!record) continue;
            if (now >= Number(record.until) || (combatId && record.combatId === combatId)) await actor.unsetFlag(SYSTEM_ID, FLAG);
        }
    };
    Hooks.on('deleteCombat', (combat) => sweep(combat.id));
    Hooks.on('updateWorldTime', () => sweep());
}
