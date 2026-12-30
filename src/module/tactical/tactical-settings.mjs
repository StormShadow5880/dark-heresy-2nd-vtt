/** World switches of the tactical actions (house rules): each one on its own, on by default for this campaign. The NPC ability does not depend on the PC switch. */
import { SYSTEM_ID } from '../system-id.mjs';
import { L } from './texts.mjs';
import { TACTICAL_ACTIONS, hasAbility } from '../rules/tactical/actions.mjs';

const KEYS = { interaction: 'tactical-interaction', analysis: 'tactical-analysis', screech: 'tactical-screech-pc', plausibility: 'tactical-plausibility' };

export function registerTacticalSettings() {
    const reg = (key, name, hint, def = true) => game.settings.register(SYSTEM_ID, key, { name: L(name), hint: L(hint), scope: 'world', config: true, type: Boolean, default: def });
    reg(KEYS.interaction, 'Tactical Actions: Interaction Attack', 'House rule: a Half Action (Attack and Concentration) that compares an influence with the target and can distract or hinder it. Turning it off blocks new uses; running effects end after a confirmation.');
    reg(KEYS.analysis, 'Tactical Actions: Analysis', 'House rule: a Half Action (Attack and Concentration), one test against a difficulty of the GM, that helps the group against one enemy.');
    reg(KEYS.screech, 'Tactical Actions: Binaric Screech for player characters (talent)', 'House rule: player characters may buy the talent Binaric Screech. An NPC with the ability always has it, whatever this switch says.');
    reg(KEYS.plausibility, 'Tactical Actions: the GM checks the plausibility of every use', 'On: every use of Interaction Attack and Analysis is sent to the GM (Allow, Adjust, Refuse) before the first roll. Off: valid defaults are used without asking.');
}

export const tacticalOn = (id) => !!game.settings.get(SYSTEM_ID, KEYS[id]);
export const plausibilityOn = () => !!game.settings.get(SYSTEM_ID, KEYS.plausibility);
const namesOf = (actor) => [...(actor?.items ?? [])].filter((i) => i.type === 'talent' || i.type === 'trait').map((i) => i.name);
const isPc = (actor) => actor?.type === 'acolyte';

/** The tactical actions this actor may take now (setting + ability), for the lists of the HUD and the sheet */
export function tacticalFor(actor) {
    return TACTICAL_ACTIONS.filter((a) => {
        if (a.id !== 'screech') return tacticalOn(a.id);
        if (!hasAbility(namesOf(actor), a.ability)) return false;
        return isPc(actor) ? tacticalOn('screech') : true;
    });
}
