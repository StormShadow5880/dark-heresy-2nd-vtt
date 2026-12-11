/**
 * Movement of the turn: moving the token of the character whose turn it is takes Half Actions from the action account (see
 * rules/movement-track.mjs), and the ruler of the token shows by colour how far the distances reach. Only the user who moves the token books it.
 * Nothing is blocked: a movement beyond the full distance is booked as a full movement and a note says so.
 * NOT TESTED in Foundry (only the rules are tested).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { accountKey } from '../rules/action-account.mjs';
import { ZONE_COLORS, moveZone, planMove } from '../rules/movement-track.mjs';
import { movementOf } from '../rules/hud-actions.mjs';
import { remainingOf } from '../rules/action-account.mjs';
import { accountOf, activeCombatantFor, guardAction } from './action-account.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { tr } from '../i18n.mjs';

const FLAG = 'moveTrack';
const MOVE_NAME = 'Movement';
const enabled = () => !!game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.autoMovement);

function limitsOf(actor) {
    const m = movementOf(actor?.system);
    return m && m.full > 0 ? { half: m.half, full: m.full } : null;
}

/** The open movement of the turn: { track, open } (open = no other action since the movement) */
function openMove(combatant) {
    const account = accountOf(combatant);
    const stored = combatant.getFlag(SYSTEM_ID, FLAG);
    const key = accountKey(game.combat.round, game.combat.turn);
    const track = stored?.key === key ? { distance: stored.distance, cost: stored.cost } : null;
    return { track, open: !!track && account.log.at(-1)?.name === MOVE_NAME };
}

/** The way of a movement in scene units, along its waypoints (v13 movement data: origin, pending waypoints, destination) */
function pathDistance(movement) {
    const ok = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
    const points = [movement.origin, ...(movement.pending?.waypoints ?? []), movement.destination].filter(ok);
    const path = points.filter((p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y).map((p) => ({ x: p.x, y: p.y }));
    return path.length > 1 ? canvas.grid.measurePath(path).distance : 0;
}

/** What a movement of this token would cost: { actor, combatant, limits, distance, plan } or null when nothing is to be booked */
function movementPlan(tokenDoc, movement) {
    if (!enabled()) return null;
    const actor = tokenDoc.actor;
    const combatant = actor ? activeCombatantFor(actor) : null;
    const limits = limitsOf(actor);
    if (!combatant || !limits) return null;
    const distance = pathDistance(movement);
    if (!(distance > 0)) return null;
    const { track, open } = openMove(combatant);
    return { actor, combatant, limits, distance, plan: planMove({ track, open, distance, limits }) };
}

const isOwn = (user) => (user?.id ?? user) === game.user.id;

/** Before the movement: no action left for it = refused (the token stays where it is) */
function onPreMove(tokenDoc, movement) {
    try {
        if (!isOwn(game.user)) return;
        const p = movementPlan(tokenDoc, movement);
        if (!p) return;
        if (p.plan.charge > remainingOf(accountOf(p.combatant))) {
            ui.notifications.warn(tr('DH2.Movement.NoAction', { name: p.actor.name }));
            return false;
        }
    } catch (e) {
        console.error('Dark Heresy 2e | movement check', e);
    }
}

/** After the movement: the actions are taken from the account */
async function onMoved(tokenDoc, movement, operation, user) {
    if (!isOwn(user)) return;
    try {
        const p = movementPlan(tokenDoc, movement);
        console.log('Dark Heresy 2e | movement ' + JSON.stringify({ token: tokenDoc.name, enabled: enabled(), planned: !!p, distance: p?.distance, plan: p?.plan, limits: p?.limits }));
        if (!p) return;
        if (p.plan.charge > 0) {
            const ok = await guardAction(p.actor, { name: MOVE_NAME, cost: p.plan.charge });
            console.log('Dark Heresy 2e | movement booked ' + JSON.stringify({ charge: p.plan.charge, ok }));
        }
        await p.combatant.setFlag(SYSTEM_ID, FLAG, { key: accountKey(game.combat.round, game.combat.turn), ...p.plan.track });
        if (p.plan.over) ui.notifications.warn(tr('DH2.Movement.Over', { name: p.actor.name, full: p.limits.full }));
    } catch (e) {
        console.error('Dark Heresy 2e | movement could not be booked', e);
        ui.notifications.error(`Movement could not be booked: ${e.message}`);
    }
}

/** The ruler of the token: grid squares and line in the colour of the zone (half / full / further) */
function colouredRuler(Base) {
    return class DHTokenRuler extends Base {
        #zoneColor(waypoint) {
            try {
                const actor = this.token?.actor;
                const limits = limitsOf(actor);
                if (!limits || !enabled()) return null;
                const combatant = activeCombatantFor(actor);
                const already = combatant ? (() => { const o = openMove(combatant); return o.open ? o.track.distance : 0; })() : 0;
                const d = Number(waypoint?.measurement?.distance ?? 0) + already;
                return Color.from(ZONE_COLORS[moveZone(d, limits)]);
            } catch (e) {
                return null;
            }
        }
        _getSegmentStyle(waypoint) {
            const style = super._getSegmentStyle(waypoint);
            const color = this.#zoneColor(waypoint);
            return color ? { ...style, color } : style;
        }
        _getGridHighlightStyle(waypoint, offset) {
            const style = super._getGridHighlightStyle(waypoint, offset);
            const color = this.#zoneColor(waypoint);
            return color ? { ...style, color } : style;
        }
    };
}

export function registerMovement() {
    // Foundry v13: token movement has its own hooks (the position changes of the update do not carry the path)
    Hooks.on('preMoveToken', onPreMove);
    Hooks.on('moveToken', onMoved);
    // CONFIG.Token.rulerClass has to be set before the tokens are drawn
    Hooks.once('init', () => {
        const Base = CONFIG.Token?.rulerClass;
        if (Base) CONFIG.Token.rulerClass = colouredRuler(Base);
    });
}
