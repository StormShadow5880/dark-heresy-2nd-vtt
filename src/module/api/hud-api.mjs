/**
 * Small read/act interface for the add-on module "Argon - Combat HUD (DARK-HERESY-2ND)": `game.dh.hud`.
 * The module only calls these functions and never reaches into the system files. Nothing here changes a rule: taking an action goes
 * through the same check as "Take an action" on the sheet (guardAction).
 */
import { warnIfBlocked } from '../combat/item-condition.mjs';
import { conditionOf } from '../rules/loot/condition.mjs';
import { actionChoices, activeCombatantFor, guardAction, viewFor } from '../combat/action-account.mjs';
import { startFirstAid } from '../actions/healing-manager.mjs';
import { reloadWeapon } from '../actions/ammo-manager.mjs';
import { clearJam, troubleView } from '../combat/weapon-state.mjs';
import { addCondition } from '../combat/conditions.mjs';
import { conditionsOf } from '../combat/condition-list.mjs';
import { AIM_FLAG, aimBonusFor, combineAim, fillText, handlingCost, pickVariant, storedAim } from '../rules/hud-handling.mjs';
import { assignHand, describeWeapon, HANDS_FLAG, handForNewWeapon, handsOfActor } from '../rules/hands.mjs';
import { isOneHanded } from '../rules/combat-talents.mjs';
import { hasTalent, talentsOf } from '../rules/talent-query.mjs';
import { costFromActionText } from '../rules/action-account.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { groupActions, movementOf } from '../rules/hud-actions.mjs';
import { moduleOn } from '../modules.mjs';
import { tr } from '../i18n.mjs';
import { isStowedItem } from '../combat/container-state.mjs';
import { armourStatus, isBraced, statusText, weaponStatus, weaponSupport } from '../combat/heavy-state.mjs';
import { blocksAction, UNBRACED_PENALTY } from '../rules/bracing.mjs';
import { braceWeapon } from '../actions/brace.mjs';
import { retrieveItem } from '../actions/container-manager.mjs';
import * as C from '../rules/containers.mjs';
import { buildContainers } from '../sheets/actor/dossier-context.mjs';

const heavyOf = (actor, weapon) => {
    const st = weaponStatus(actor, weapon);
    return { x: st.x, sb: st.sb, state: st.state, penalty: st.penalty, text: statusText(st) };
};

/** Bracing of a weapon, since version 5: { heavyClass, supported, braced, by, blocksAuto, canBrace, penalty } */
const braceOf = (actor, weapon) => {
    const sup = weaponSupport(actor, weapon);
    return {
        heavyClass: sup.heavyClass, supported: sup.supported, braced: isBraced(actor, weapon), by: sup.by,
        blocksAuto: blocksAction(sup, 'Semi-Auto Burst'), canBrace: sup.heavyClass && !!weapon.system?.equipped && !isStowedItem(weapon),
        penalty: sup.heavyClass && !sup.supported ? UNBRACED_PENALTY : 0,
    };
};

/** A short chat line with a flavour text for an action of the HUD (own texts, several variants, one chosen at random) */
async function announce(actor, key, data = {}) {
    const variants = foundry.utils.getProperty(game.i18n.translations, `DH2.HudFlavour.${key}`) ?? foundry.utils.getProperty(game.i18n._fallback ?? {}, `DH2.HudFlavour.${key}`);
    const text = pickVariant(variants);
    if (!text) return;
    const line = foundry.utils.escapeHTML(fillText(text, { name: actor.name, ...data }));
    await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<div class="dh-ui dh-card dh-card--ornate"><p class="dh-note"><em>${line}</em></p></div>` });
}

export const hudApi = {
    version: 5,
    /** A flavour line in the chat for an action the module handles itself (e.g. 'endTurn') */
    announce,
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
        const ok = await guardAction(actor, { name: choice.value, cost: choice.cost });
        if (ok && choice.value === 'Defensive Stance') await announce(actor, 'defensive');
        return ok;
    },
    /** The aim bonus waiting for the next attack (0, 10 or 20) */
    aimBonus: (actor) => storedAim(actor?.getFlag(SYSTEM_ID, AIM_FLAG)),
    /** Aim as a Half (+10) or Full (+20) Action: books the action and keeps the bonus for the next attack */
    async aim(actor, kind) {
        const bonus = aimBonusFor(kind);
        if (!bonus) return false;
        if (!(await guardAction(actor, { name: `Aim (+${bonus})`, cost: kind === 'full' ? 2 : 1 }))) return false;
        const total = combineAim(storedAim(actor.getFlag(SYSTEM_ID, AIM_FLAG)), bonus);
        await actor.setFlag(SYSTEM_ID, AIM_FLAG, { bonus: total });
        ui.notifications.info(tr('DH2.Hud.AimNoted', { bonus: total }));
        await announce(actor, 'aim');
        return true;
    },
    /** What the HUD shows about the equipped and carried weapons: [{ id, name, equipped, usesAmmo, canReload, jammed, drawCost }] */
    weapons(actor) {
        const quickDraw = hasTalent(talentsOf(actor?.items), 'Quick Draw');
        return (actor?.items ?? []).filter((i) => i.type === 'weapon').map((w) => ({
            id: w.id,
            name: w.name,
            equipped: !!w.system?.equipped,
            // damaged / destroyed: the HUD shows it but offers no attack (house rule)
            condition: conditionOf(w).state,
            usesAmmo: !!w.usesAmmo,
            canReload: !!w.usesAmmo && (w.system?.clip?.max ?? 0) > 0,
            jammed: troubleView(w)?.canClear === true,
            drawCost: handlingCost({ draw: true, quickDraw, weapon: describeWeapon(w) }),
            // Heavy (X), since version 4: { x, sb, state: 'none'|'unknown'|'met'|'below'|'exempt', penalty, text }; the module only shows it
            heavy: heavyOf(actor, w),
            // bracing, since version 5 (see braceOf); nothing else of a weapon changes
            brace: braceOf(actor, w),
        }));
    },
    /** Brace a Heavy weapon (Half Action through the action account); the same call releases it again (since version 5) */
    braceWeapon: (actor, weaponId) => braceWeapon(actor, weaponId),
    /** The containers of the actor and what they hold, since version 5: [{ id, name, active, used, capacity, exempt, cost: 'free'|'full', items: [{ id, name, qty, weight }] }] */
    containers(actor) {
        const view = buildContainers(actor);
        return view.list.map((c) => ({ id: c.id, name: c.name, active: c.active, used: c.used, capacity: c.capacity, exempt: c.exemptText === tr('DH2.Container.Exempt'), cost: C.retrievalCost(actor.items.get(c.id)).kind, items: c.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty, weight: i.weight })) }));
    },
    /** Take an item out of its container: Free Action for a combat vest, Full Action for a backpack; a stowed item cannot be used before (since version 5) */
    retrieveItem: (actor, itemId, qty = null) => retrieveItem(actor, itemId, qty),
    /** Whether an item is stowed (cannot be drawn, used or switched on), since version 5 */
    isStowed: (actor, itemId) => isStowedItem(actor?.items.get(itemId)),
    /** Heavy (X) of the worn armour, since version 4: { penalty, x, sb, text } (penalty -20 or 0, x = the highest requirement) */
    heavyArmour(actor) {
        const a = armourStatus(actor);
        return { penalty: a.penalty, x: a.worst?.x ?? 0, sb: a.worst?.sb ?? null, text: statusText(a.worst) };
    },
    /** Reload: the usual reload dialog; the cost comes from the reload time of the weapon (nothing is booked when it names none) */
    async reload(actor, weaponId) {
        const weapon = actor?.items.get(weaponId);
        if (!weapon?.usesAmmo || warnIfBlocked(weapon)) return false;
        const cost = costFromActionText(weapon.system?.reload);
        if (cost !== null && !(await guardAction(actor, { name: `Reload ${weapon.name}`, cost }))) return false;
        await reloadWeapon(actor, weapon);
        await announce(actor, 'reload', { weapon: weapon.name });
        return true;
    },
    /** Clear a jam (the weapon flow books its own Full Action and rolls) */
    async clearJam(actor, weaponId) {
        const weapon = actor?.items.get(weaponId);
        if (!weapon) return false;
        await clearJam(actor, weapon);
        return true;
    },
    /** Draw or holster a weapon like the equip switch of the sheet; books a Half Action (a free draw with Quick Draw) */
    async toggleWeapon(actor, weaponId) {
        const weapon = actor?.items.get(weaponId);
        if (!weapon || weapon.type !== 'weapon') return false;
        const equip = !weapon.system.equipped;
        if (equip && isStowedItem(weapon)) { ui.notifications.warn(tr('DH2.Container.StowedBlock', { name: weapon.name })); return false; }
        if (equip && warnIfBlocked(weapon)) return false;
        const described = describeWeapon(weapon);
        const quickDraw = hasTalent(talentsOf(actor.items), 'Quick Draw');
        const cost = handlingCost({ draw: equip, quickDraw, weapon: described });
        if (!(await guardAction(actor, { name: `${equip ? 'Draw' : 'Holster'} ${weapon.name}`, cost }))) return false;
        await weapon.update({ 'system.equipped': equip });
        const stored = actor.getFlag(SYSTEM_ID, HANDS_FLAG) ?? {};
        const entry = { id: weapon.id, oneHanded: isOneHanded(described) };
        const next = equip ? handForNewWeapon(stored, handsOfActor(actor, SYSTEM_ID), entry) : assignHand(stored, entry, '');
        if (next) await actor.update({ [`flags.${SYSTEM_ID}.${HANDS_FLAG}`]: next });
        await announce(actor, equip ? 'draw' : 'holster', { weapon: weapon.name });
        return true;
    },
    isProne: (actor) => conditionsOf(actor).some((c) => c.id === 'prone'),
    /** Drop prone / stand up. The system has no cost for it, so nothing is booked. */
    async setProne(actor, prone) {
        const existing = conditionsOf(actor).find((c) => c.id === 'prone');
        if (prone && !existing) {
            const made = await addCondition(actor, { id: 'prone', source: { kind: 'manual' }, end: { type: 'manual' } });
            if (made.ok) await announce(actor, 'prone');
            return made.ok;
        }
        if (!prone && existing) {
            await existing.effect.delete();
            await announce(actor, 'stand');
            return true;
        }
        return false;
    },
    /** Spend a Fate point (the usual flow with its confirmation) */
    async spendFate(actor) {
        const result = await actor?.spendFate?.({ label: 'HUD' });
        if (result && result.ok === false && result.reason) ui.notifications.warn(result.reason);
        return !!result?.ok;
    },
    /** First Aid with the usual flow (target, range, test, healing card). The system names no action cost for it, so nothing is booked. */
    async firstAid(actor) {
        await startFirstAid(actor);
        return true;
    },
};
