/**
 * Small read/act interface for the add-on module "Argon - Combat HUD (DARK-HERESY-2ND)": `game.dh.hud`.
 * The module only calls these functions and never reaches into the system files. Nothing here changes a rule: taking an action goes
 * through the same check as "Take an action" on the sheet (guardAction).
 */
import { actionChoices, activeCombatantFor, guardAction, viewFor } from '../combat/action-account.mjs';
import { groupActions, movementOf } from '../rules/hud-actions.mjs';
import { moduleOn } from '../modules.mjs';
import { tr } from '../i18n.mjs';

export const hudApi = {
    version: 1,
    /** Distances in metres: { half, full, charge, run } or null */
    movement: (actor) => movementOf(actor?.system),
    /** { half: [{name, cost}], full: [...] } of the combat actions (empty when the action account is switched off) */
    actions: () => (moduleOn('combat') ? groupActions(actionChoices()) : { half: [], full: [] }),
    /** The state of the turn: { enabled, active, text, remaining, size, pips, reaction: { inCombat, left, total, text } } */
    account: (actor) => viewFor(actor),
    /** Takes an action of this turn from the account (asks when it does not fit). Returns true when it was taken. */
    async takeAction(actor, name) {
        const choice = actionChoices().find((c) => c.value === name);
        if (!choice) return false;
        if (!activeCombatantFor(actor)) {
            ui.notifications.info(tr('DH2.Hud.NotYourTurn'));
            return false;
        }
        return guardAction(actor, { name: choice.value, cost: choice.cost });
    },
};
