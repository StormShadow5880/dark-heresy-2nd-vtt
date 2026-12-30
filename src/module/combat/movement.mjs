/**
 * Movement of the turn: moving the token of the character whose turn it is takes Half Actions from the action account (see
 * rules/movement-track.mjs), and the ruler of the token shows by colour how far the distances reach: blue = what the first Half Action pays
 * (the rest of an already paid one included), yellow = the second Half Action, red = further than the actions allow. A movement that ends in
 * red is refused and the token stays where it is. In a running combat a player can only move the token of the character whose turn it is.
 * Only the user who moves the token books it.
 * NOT TESTED in Foundry (only the rules are tested).
 */
import { SYSTEM_ID } from '../system-id.mjs';
import { accountKey } from '../rules/action-account.mjs';
import { ZONE_COLORS, allowedMoveCost, moveAllowed, moveZone, planMove } from '../rules/movement-track.mjs';
import { effectiveMovement } from '../tactical/servo.mjs';
import { remainingOf } from '../rules/action-account.mjs';
import { accountOf, activeCombatantFor, combatantOfActor, guardAction } from './action-account.mjs';
import { DarkHeresySettings } from '../dark-heresy-settings.mjs';
import { tr } from '../i18n.mjs';

const FLAG = 'moveTrack';
const MOVE_NAME = 'Movement';
const enabled = () => !!game.settings.get(SYSTEM_ID, DarkHeresySettings.SETTINGS.autoMovement);

function limitsOf(actor) {
    const m = effectiveMovement(actor);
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

/** Only moves made by hand count (dragging, arrow keys); moves of the system (dodging a blast), undo and the like are left alone */
const byHand = (movement) => ['dragging', 'keyboard'].includes(movement?.method);

/** Before the movement: not the turn of the character, or further than the actions allow = refused (the token stays where it is) */
function onPreMove(tokenDoc, movement) {
    try {
        if (!isOwn(game.user) || !enabled() || !byHand(movement)) return;
        const actor = tokenDoc.actor;
        if (!actor || !limitsOf(actor)) return;
        // in a running combat only the character whose turn it is may move (the GM may always)
        if (!game.user.isGM && combatantOfActor(actor) && !activeCombatantFor(actor)) {
            ui.notifications.warn(tr('DH2.Movement.NotYourTurn', { name: actor.name }));
            return false;
        }
        const p = movementPlan(tokenDoc, movement);
        if (!p) return;
        const { track, open } = openMove(p.combatant);
        const check = moveAllowed({ track, open, distance: p.distance, remaining: remainingOf(accountOf(p.combatant)), limits: p.limits });
        if (!check.allowed) {
            const key = check.maxCost === 0 ? 'DH2.Movement.NoAction' : 'DH2.Movement.TooFar';
            ui.notifications.warn(tr(key, { name: actor.name, max: Math.floor(check.max * 10) / 10, total: Math.round(check.total * 10) / 10 }));
            return false;
        }
    } catch (e) {
        console.error('Dark Heresy 2e | movement check', e);
    }
}

/** After the movement: the actions are taken from the account */
async function onMoved(tokenDoc, movement, operation, user) {
    if (!isOwn(user) || !byHand(movement)) return;
    try {
        const p = movementPlan(tokenDoc, movement);
        console.log('Dark Heresy 2e | movement ' + JSON.stringify({ token: tokenDoc.name, enabled: enabled(), planned: !!p, distance: p?.distance, plan: p?.plan, limits: p?.limits }));
        if (!p) return;
        if (p.plan.charge > 0) {
            const ok = await guardAction(p.actor, { name: MOVE_NAME, cost: p.plan.charge });
            console.log('Dark Heresy 2e | movement booked ' + JSON.stringify({ charge: p.plan.charge, ok }));
        }
        await p.combatant.setFlag(SYSTEM_ID, FLAG, { key: accountKey(game.combat.round, game.combat.turn), ...p.plan.track });
    } catch (e) {
        console.error('Dark Heresy 2e | movement could not be booked', e);
        ui.notifications.error(`Movement could not be booked: ${e.message}`);
    }
}

/**
 * The way of the PLANNED movement up to a ruler waypoint, in scene units. Measured here and not taken from `waypoint.measurement.distance`:
 * the ruler of Foundry may count what the token already walked in this turn, and the open movement of the account is added on top of this
 * piece (it would be counted twice). Walks back along `previous` while the waypoints are not yet passed and starts at the last passed one.
 * Returns null when the waypoint does not tell its stage (then the measurement of the ruler is the only thing there is).
 */
function plannedDistance(waypoint) {
    if (!waypoint || waypoint.stage === undefined) return null;
    if (waypoint.stage === 'passed') return 0;
    const points = [];
    let w = waypoint;
    while (w && w.stage !== 'passed') {
        points.unshift(w.center ?? w);
        w = w.previous;
    }
    if (w) points.unshift(w.center ?? w);
    const path = points.filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y)).map((p) => ({ x: p.x, y: p.y }));
    return path.length > 1 ? canvas.grid.measurePath(path).distance : 0;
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
                // the rest of an open movement stays blue; a zone that the remaining actions cannot pay for is red
                let already = 0;
                let maxCost = 2;
                if (combatant) {
                    const o = openMove(combatant);
                    already = o.open ? o.track.distance : 0;
                    maxCost = allowedMoveCost({ track: o.track, open: o.open, remaining: remainingOf(accountOf(combatant)) });
                }
                const planned = plannedDistance(waypoint);
                if (waypoint?.stage === 'passed') return null; // what was walked keeps the colour of the ruler
                const d = (planned ?? Number(waypoint?.measurement?.distance ?? 0)) + already;
                return Color.from(ZONE_COLORS[moveZone(d, limits, maxCost)]);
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
