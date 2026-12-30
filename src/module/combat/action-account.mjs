import { recordStance } from './feint.mjs';
import { noteMovementAction } from './defence-state.mjs';
import { stepAsideReactions } from '../rules/defence-offers.mjs';
import { talentsOf } from '../rules/talent-query.mjs';
import { AIM_FLAG } from '../rules/hud-handling.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { accountKey, accountView, attackUsed, canAfford, chargeAccount, cappedCost, costFromActionText, costFromTypes, costLabel, lastPaidEntry, readAccount, refundLast, shortage } from '../rules/action-account.mjs';
import { allCombatActions } from '../rules/combat-actions.mjs';
import { alreadyBooked, chargeAction, checkAction, migrateLog } from '../rules/tactical/account-rules.mjs';
import { hasWhirlwind } from './whirlwind.mjs';
import { hasThunderCharge } from './thunder-charge.mjs';
import { hasDisarm } from './disarm.mjs';
import { hasCoverUp } from './cover-up.mjs';
import { fearLevelOf } from './fear-request.mjs';
import { isProne, standUpCostOf } from './stand-up.mjs';
import { hasBanishment } from './banishment.mjs';
import { flagellantOn, hasFlagellant } from './flagellant.mjs';
import { frenzyCost } from '../rules/flagellant.mjs';
import { fearOnScene, hasAssassinStrike, hasFlashOfInsight } from './probe-actions.mjs';
import { hasNeverDie, hasProsanguine } from './talent-healing.mjs';
import { hasFrenzy } from './frenzy.mjs';
import { powersLocked } from './warp-lock.mjs';
import { L, localisedDialog } from '../tactical/texts.mjs';
import { tacticalFor, tacticalOn } from '../tactical/tactical-settings.mjs';
import { TACTICAL_ACTIONS } from '../rules/tactical/actions.mjs';
import { combatantIsActor } from '../rules/combatant-match.mjs';
import { trimTrack } from '../rules/movement-track.mjs';
import { effectiveMovement } from '../tactical/servo.mjs';

const FLAG = 'actionAccount';

export function accountEnabled() {
    return !!game.settings.get(SYSTEM_ID, 'action-account');
}

/** The combatant of the actor while it is the turn of that actor in a running combat, otherwise null */
export function activeCombatantFor(actor, combat = game.combat) {
    if (!accountEnabled() || !combat?.started) return null;
    const current = combat.combatant;
    if (!current || current.isDefeated) return null;
    return combatantIsActor(current, actor) ? current : null;
}

/** Old log entries have no subtypes: only a clear match by the name of a combat action is migrated (rules/tactical/account-rules.mjs) */
const subtypesByName = (name) => {
    if (/^Aim\b/.test(name)) return ['Concentration'];
    const hit = allCombatActions().filter((a) => a.name === name);
    return hit.length === 1 ? hit[0].subtype : null;
};

export function accountOf(combatant, combat = game.combat) {
    const account = readAccount(combatant?.getFlag(SYSTEM_ID, FLAG), accountKey(combat.round, combat.turn));
    return { ...account, log: migrateLog(account.log, subtypesByName) };
}

async function store(combatant, account) {
    await combatant.setFlag(SYSTEM_ID, FLAG, account);
}

/** Data for the sheet: null when there is no turn of this actor */
export function viewFor(actor) {
    if (!accountEnabled()) return { enabled: false, active: false, reaction: { inCombat: false } };
    const combatant = activeCombatantFor(actor);
    const reaction = reactionViewFor(actor);
    if (!combatant) return { enabled: true, active: false, reaction };
    return { enabled: true, active: true, reaction, ...accountView(accountOf(combatant)) };
}

/** Takes an action from the account without asking (sustaining powers, manual entries, …) */
export async function spendAction(actor, { name, cost, subtypes = [], id = null }) {
    const combatant = activeCombatantFor(actor);
    if (!combatant) return false;
    await store(combatant, chargeAction(accountOf(combatant), { id, name, cost, subtypes }));
    return true;
}

/**
 * Before an action is rolled: it is taken from the account. When it does not fit, the player is asked whether to do it anyway.
 * @returns {Promise<boolean>} false when the action should not be made
 */
export async function guardAction(actor, { name, cost, variable = false, attack = false, subtypes = null, id = null, tactical = false }) {
    const combatant = activeCombatantFor(actor);
    // not the turn of this actor (reaction, delayed action), a free action or something that cannot be calculated: no check
    if (!combatant || cost === null || cost === undefined) return true;
    const account = accountOf(combatant);
    // a replay of an operation that is already booked is never booked again
    if (alreadyBooked(account, id)) return false;
    // DH2 p. 218: one Attack and one Concentration action per turn (the player may insist for the soft cases; a tactical action is never combined)
    const types = subtypes ?? (attack ? ['Attack'] : []);
    const check = checkAction(account, { name, cost, subtypes: types, tactical });
    let override = null;
    if (!check.ok) {
        if (check.hard && !game.user.isGM) {
            ui.notifications.warn(L(check.problems.map((p) => p.text).join(' ')));
            return false;
        }
        if (check.hard) {
            // the GM may make an exception, with a reason that is logged on the entry
            override = await localisedDialog(foundry.applications.api.DialogV2).prompt({
                classes: ['dh-ui', 'dh-dialog'],
                window: { title: 'GM exception' },
                content: `${check.problems.map((p) => `<p>${foundry.utils.escapeHTML(p.text)}</p>`).join('')}<label>Reason <input type="text" name="reason" required></label>`,
                ok: { label: 'Allow', callback: (ev, button) => String(button.form.elements.reason.value ?? '').trim() },
                rejectClose: false,
                modal: false,
            });
            if (!override) return false;
        } else {
            const ok = await localisedDialog(foundry.applications.api.DialogV2).confirm({
                classes: ['dh-ui', 'dh-dialog'],
                window: { title: 'Not enough actions' },
                content: `${check.problems.map((p) => `<p>${foundry.utils.escapeHTML(p.text)}</p>`).join('')}<p>Do it anyway?</p>`,
                rejectClose: false,
                modal: false,
            });
            if (ok !== true) return false;
        }
    }
    const booked = chargeAction(account, { id, name, cost, subtypes: types, tactical });
    if (override) booked.log[booked.log.length - 1].override = { by: game.user.name, reason: override };
    await store(combatant, booked);
    // actions that change the Reaction of the round
    if (name === 'Defensive Stance') {
        await giveExtraReaction(actor);
        await recordStance(actor);
    }
    if (name === 'All Out Attack') await giveUpReaction(actor);
    await noteMovementAction(actor, name);
    if (variable) ui.notifications.info(`${name} takes a Half or a Full Action. A Half Action was noted; take the rest on the sheet if it needs more.`);
    return true;
}

/** An attack of a weapon: the cost follows the chosen combat action (Standard Attack = Half Action …) */
export function combatActionCost(name) {
    const info = allCombatActions().find((a) => a.name === name);
    return info ? costFromTypes(info.type) : { cost: null, variable: false };
}

export async function guardCombatAction(actor, actionName) {
    const { cost, variable } = combatActionCost(actionName);
    const info = allCombatActions().find((a) => a.name === actionName);
    return guardAction(actor, { name: actionName, cost, variable, subtypes: (info?.subtype ?? []).filter((x) => x === 'Attack' || x === 'Concentration'), tactical: !!info?.tactical, id: null });
}

export async function guardPower(actor, power) {
    // Warp Lock: until the start of the next own turn neither Focus Power nor sustaining (combat/warp-lock.mjs)
    if (powersLocked(actor)) return ui.notifications.warn(L('Warp Lock: Focus Power and sustaining are blocked until the start of your next turn.')), false;
    return guardAction(actor, { name: power.name, cost: costFromActionText(power.system?.action) });
}

export async function refundAction(actor) {
    const combatant = activeCombatantFor(actor);
    if (!combatant) return;
    const account = accountOf(combatant);
    const entry = lastPaidEntry(account);
    await store(combatant, refundLast(account));
    // a Half Action of a movement given back: the way of the open movement is cut with it (combat/movement.mjs)
    if (entry?.name === 'Movement') await trimMovement(actor, combatant, entry.cost);
}

/** A Half Action of a movement was given back: the stored way of the open movement (flag of combat/movement.mjs) is cut with it */
async function trimMovement(actor, combatant, refundedCost) {
    const FLAG_MOVE = 'moveTrack';
    const stored = combatant.getFlag(SYSTEM_ID, FLAG_MOVE);
    if (!stored || stored.key !== accountKey(game.combat.round, game.combat.turn)) return;
    const m = effectiveMovement(actor);
    const track = m && m.full > 0 ? trimTrack({ distance: stored.distance, cost: stored.cost }, refundedCost, { half: m.half, full: m.full }) : null;
    if (track) await combatant.setFlag(SYSTEM_ID, FLAG_MOVE, { key: stored.key, ...track });
    else await combatant.unsetFlag(SYSTEM_ID, FLAG_MOVE);
}

export async function resetAccount(actor) {
    const combatant = activeCombatantFor(actor);
    if (!combatant) return;
    await store(combatant, { key: accountKey(game.combat.round, game.combat.turn), spent: 0, log: [] });
}

/** The choice of "Take an action": every combat action with its cost, plus free choices */
export function actionChoices(actor = null) {
    const rows = allCombatActions()
        .map((a) => ({ name: a.name, subtypes: (a.subtype ?? []).filter((x) => x === 'Attack' || x === 'Concentration'), tactical: !!a.tactical, ...costFromTypes(a.type) }))
        .filter((a) => !a.reaction)
        // Disarm has its own entry below (it starts the attack dialog); it is not a plain booking
        .filter((a) => a.name !== 'Disarm');
    // the tactical actions (house rules): only those the actor may take; without an actor (old callers) only the world switches count
    const tactical = (actor ? tacticalFor(actor) : TACTICAL_ACTIONS.filter((a) => a.id !== 'screech' && tacticalOn(a.id))).map((a) => ({ name: a.name, subtypes: a.subtype, tactical: true, ...costFromTypes(a.type) }));
    // talent actions with their own flow (they start a dialog and book themselves)
    if (actor && hasCoverUp(actor)) tactical.push({ name: 'Cover-Up', subtypes: [], tactical: true, cost: 0 });
    if (actor && isProne(actor)) tactical.push({ name: 'Stand Up', subtypes: [], tactical: true, cost: standUpCostOf(actor) });
    if (actor) tactical.push({ name: 'Inspire', subtypes: [], tactical: true, cost: 2 });
    if (actor && hasBanishment(actor)) tactical.push({ name: 'Rites of Banishment', subtypes: [], tactical: true, cost: 1 });
    if (actor && hasFlagellant(actor)) tactical.push({ name: 'Flagellant', subtypes: [], tactical: true, cost: 2 });
    if (actor && hasFrenzy(actor)) tactical.push({ name: 'Frenzy', subtypes: [], tactical: true, cost: frenzyCost({ flagellant: flagellantOn(actor) }) });
    if (actor && hasFlashOfInsight(actor)) tactical.push({ name: 'Flash of Insight', subtypes: [], tactical: true, cost: 0 });
    if (actor && hasAssassinStrike(actor)) tactical.push({ name: 'Assassin Strike', subtypes: [], tactical: true, cost: 0 });
    if (actor && game.user?.isGM && fearLevelOf(actor) > 0) tactical.push({ name: 'Request Fear Test', subtypes: [], tactical: true, cost: 0 });
    if (actor && fearOnScene()) tactical.push({ name: 'Fear Test', subtypes: [], tactical: true, cost: 0 });
    if (actor && hasProsanguine(actor)) tactical.push({ name: 'Prosanguine', subtypes: [], tactical: true, cost: 0 });
    if (actor && hasNeverDie(actor)) tactical.push({ name: 'Never Die', subtypes: [], tactical: true, cost: 0 });
    if (actor && hasDisarm(actor)) tactical.push({ name: 'Disarm', subtypes: ['Attack'], tactical: true, cost: 2 });
    if (actor && hasThunderCharge(actor)) tactical.push({ name: 'Thunder Charge', subtypes: [], tactical: true, cost: 0 });
    if (actor && hasWhirlwind(actor)) tactical.push({ name: 'Whirlwind of Death', subtypes: ['Attack'], tactical: true, cost: 1 });
    return [
        ...[...rows, ...tactical].map((a) => ({ value: a.name, label: `${a.name} (${costLabel(a.cost)}${a.variable ? ' or more' : ''})`, cost: a.cost, subtypes: a.subtypes, tactical: a.tactical })),
        { value: 'Other Half Action', label: 'Other Half Action', cost: 1 },
        { value: 'Other Full Action', label: 'Other Full Action', cost: 2 },
    ].sort((a, b) => a.label.localeCompare(b.label));
}

export async function chooseAndSpend(actor) {
    const combatant = activeCombatantFor(actor);
    if (!combatant) return ui.notifications.info('Patience: it is not this character\'s turn.');
    const choices = actionChoices(actor);
    const options = choices.map((c) => `<option value="${foundry.utils.escapeHTML(c.value)}">${foundry.utils.escapeHTML(c.label)}</option>`).join('');
    const value = await foundry.applications.api.DialogV2.prompt({
        classes: ['dh-ui', 'dh-dialog'],
        window: { title: `Take an action: ${actor.name}` },
        content: `<label>Action <select name="action">${options}</select></label><p class="notes">The cost is taken from the actions of this turn.</p>`,
        ok: { label: 'Take it', callback: (ev, button) => button.form.elements.action.value },
        rejectClose: false,
        modal: false,
    });
    const choice = choices.find((c) => c.value === value);
    if (!choice) return;
    if (choice.tactical) return (await import('../tactical/tactical-actions.mjs')).startTactical(actor, choice.value);
    if (!(await guardAction(actor, { name: choice.value, cost: choice.cost, subtypes: choice.subtypes }))) return;
}

/**
 * Open dossier sheets and the combat tracker follow the account. Only the text of the account panel is replaced (no render of a
 * sheet part: that would bind the click handlers a second time).
 */
export async function refreshAccountViews() {
    const { renderTemplate } = foundry.applications.handlebars;
    for (const app of foundry.applications.instances.values()) {
        if (!(app.actor && app.options?.classes?.includes('dossier') && app.rendered)) continue;
        // a pending second attack expires with the turn: the box follows
        const pendingBox = app.element.querySelector('[data-pending]');
        if (pendingBox) {
            const { pendingView } = await import('./two-weapon.mjs');
            const { followUpViews } = await import('./follow-up.mjs');
            const html = await renderTemplate('systems/dark-heresy-2nd/templates/actor/dossier/pending-attack.hbs', { pending: pendingView(app.actor), followUps: followUpViews(app.actor) });
            if (pendingBox.dataset.html !== html) {
                pendingBox.innerHTML = html;
                pendingBox.dataset.html = html;
            }
        }
        const box = app.element.querySelector('[data-account]');
        if (!box) continue;
        const html = await renderTemplate('systems/dark-heresy-2nd/templates/actor/dossier/action-account.hbs', { acct: viewFor(app.actor) });
        if (box.dataset.html !== html) {
            box.innerHTML = html;
            box.dataset.html = html;
        }
    }
    decorateTracker();
}

/** Small pips behind the name of the current combatant in the combat tracker (best effort: nothing breaks if the markup differs) */
export function decorateTracker(root = document) {
    try {
        const combat = game.combat;
        for (const old of root.querySelectorAll('.dh-account-pips')) old.remove();
        if (!accountEnabled() || !combat?.started || !combat.combatant) return;
        const combatant = combat.combatant;
        const row = root.querySelector(`.combatant[data-combatant-id="${combatant.id}"]`);
        const target = row?.querySelector('.token-name, .name-controls, h4');
        if (!target) return;
        const view = accountView(accountOf(combatant));
        const el = document.createElement('span');
        el.className = 'dh-account-pips';
        el.title = view.text;
        el.innerHTML = view.pips.map((p) => `<i class="pip ${p.on ? 'is-on' : ''}"></i>`).join('');
        target.appendChild(el);
    } catch (err) {
        console.debug('Dark Heresy | combat tracker pips', err);
    }
}

/* ------------------------------ Reactions ------------------------------ */

import { addExtraReaction, forceReaction, forfeitReaction, reactionView, readReaction, restoreReaction, useReaction } from '../rules/reactions.mjs';

const REACTION_FLAG = 'reactionState';

/** The combatant of the actor in the running combat (any turn), or null */
export function combatantOfActor(actor, combat = game.combat) {
    if (!accountEnabled() || !combat?.started) return null;
    return combat.combatants.find((c) => !c.isDefeated && combatantIsActor(c, actor)) ?? null;
}

/** The Reaction state of the round. Step Aside adds one Reaction on reading; it is never stored (`bonus` is taken off again by `persist`) */
const reactionOf = (combatant, combat = game.combat) => {
    const state = readReaction(combatant.getFlag(SYSTEM_ID, REACTION_FLAG), combat.round);
    const bonus = stepAsideReactions(talentsOf(combatant.actor?.items));
    return bonus ? { ...state, extra: state.extra + bonus, bonus } : state;
};
const persist = ({ bonus = 0, ...state }) => ({ ...state, extra: state.extra - bonus });

/** Data for the sheet: null outside of a combat */
export function reactionViewFor(actor) {
    const combatant = combatantOfActor(actor);
    return combatant ? { inCombat: true, ...reactionView(reactionOf(combatant)) } : { inCombat: false };
}

/**
 * Uses the Reaction of a character for an event (GM client). Outside of a combat nothing is counted. Without a Reaction left the GM
 * is asked; if he declines, false is returned and nothing is used. The same key is never counted twice.
 * @returns {Promise<boolean>} true: go on (used, repeated or not counted); false: do not make the reaction
 */
export async function useReactionFor(actor, key, label = 'a reaction') {
    const combatant = combatantOfActor(actor);
    if (!combatant) return true;
    let result = useReaction(reactionOf(combatant), key);
    if (result.status === 'none-left') {
        const ok = await localisedDialog(foundry.applications.api.DialogV2).confirm({
            classes: ['dh-ui', 'dh-dialog'],
            window: { title: 'No Reaction left' },
            content: `<p>${foundry.utils.escapeHTML(actor.name)} has no Reaction left this round. Allow ${foundry.utils.escapeHTML(label)} anyway?</p>`,
            rejectClose: false,
            modal: false,
        });
        if (ok !== true) return false;
        result = forceReaction(reactionOf(combatant), key);
    }
    if (result.used) await combatant.setFlag(SYSTEM_ID, REACTION_FLAG, persist(result.state));
    // a Reaction ends the aim of an earlier Aim action
    if (actor.getFlag?.(SYSTEM_ID, AIM_FLAG)) await actor.unsetFlag(SYSTEM_ID, AIM_FLAG);
    return true;
}

async function changeReaction(actor, fn) {
    const combatant = combatantOfActor(actor);
    if (!combatant) return false;
    await combatant.setFlag(SYSTEM_ID, REACTION_FLAG, persist(fn(reactionOf(combatant))));
    return true;
}

export const giveExtraReaction = (actor) => changeReaction(actor, (s) => addExtraReaction(s));
export const giveUpReaction = (actor) => changeReaction(actor, (s) => forfeitReaction(s));
export const giveReactionBack = (actor) => changeReaction(actor, (s) => restoreReaction(s));
export const takeReaction = async (actor) => useReactionFor(actor, `manual:${foundry.utils.randomID()}`, 'this reaction');

/** Has the character given up its Reaction this round (All Out Attack)? Then no Evasion is possible, also not a free one. Does not use anything. */
export function reactionForfeited(actor) {
    const combatant = combatantOfActor(actor);
    return !!combatant && reactionOf(combatant).forfeited;
}

/**
 * Books an action on a combatant WITHOUT any dialog (the executor of a tactical action). The check is the same as for the player; a hard conflict is refused.
 * @returns {Promise<{ ok: boolean, problems: string[] }>}
 */
export async function bookAction(combatant, { id, name, cost, subtypes, tactical = false }, combat = game.combat) {
    const account = accountOf(combatant, combat);
    if (alreadyBooked(account, id)) return { ok: true, problems: [], replay: true };
    const check = checkAction(account, { name, cost, subtypes, tactical });
    if (!check.ok && (check.hard || tactical)) return { ok: false, problems: check.problems.map((p) => p.text) };
    await store(combatant, chargeAction(account, { id, name, cost, subtypes, tactical }));
    await noteMovementAction(combatant.actor, name);
    return { ok: true, problems: [] };
}

/** The pure check for the dialog (no booking) */
export function previewAction(combatant, spec, combat = game.combat) {
    return checkAction(accountOf(combatant, combat), spec);
}
