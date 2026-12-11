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

const distanceOf = (from, to) => canvas.grid.measurePath([{ x: from.x, y: from.y }, { x: to.x, y: to.y }]).distance;

async function onMoved(tokenDoc, changes, options, userId) {
    const moved = changes.x !== undefined || changes.y !== undefined;
    if (!moved) return;
    const actor = tokenDoc.actor;
    const combatant = actor ? activeCombatantFor(actor) : null;
    const limits = limitsOf(actor);
    // diagnostics: why a move is (not) booked
    console.log('Dark Heresy 2e | movement ' + JSON.stringify({ token: tokenDoc.name, ownMove: userId === game.user.id, enabled: enabled(), from: options.dhFrom ?? null, turnOfActor: !!combatant, limits }));
    if (userId !== game.user.id || !enabled() || !options.dhFrom || options.dhRevert) return;
    if (!combatant || !limits) return;
    try {
        // v13: the path of the drag (with all waypoints) when Foundry tells it, else the straight line
        const pending = Number(options.movement?.[tokenDoc.id]?.pending?.distance);
        const distance = pending > 0 ? pending : distanceOf(options.dhFrom, tokenDoc);
        const { track, open } = openMove(combatant);
        const plan = planMove({ track, open, distance, limits });
        console.log('Dark Heresy 2e | movement plan ' + JSON.stringify({ pending: Number.isNaN(pending) ? 'none' : pending, distance, track, open, plan, hasMovement: !!options.movement, to: { x: tokenDoc.x, y: tokenDoc.y }, from: options.dhFrom }));
        if (!(distance > 0)) return;
        // no action left for this movement: refused, the token goes back
        if (plan.charge > remainingOf(accountOf(combatant))) {
            ui.notifications.warn(tr('DH2.Movement.NoAction', { name: actor.name }));
            await tokenDoc.update({ x: options.dhFrom.x, y: options.dhFrom.y }, { animate: false, dhRevert: true });
            return;
        }
        if (plan.charge > 0) {
            const ok = await guardAction(actor, { name: MOVE_NAME, cost: plan.charge });
            console.log('Dark Heresy 2e | movement booked ' + JSON.stringify({ charge: plan.charge, ok }));
        }
        await combatant.setFlag(SYSTEM_ID, FLAG, { key: accountKey(game.combat.round, game.combat.turn), ...plan.track });
        if (plan.over) ui.notifications.warn(tr('DH2.Movement.Over', { name: actor.name, full: limits.full }));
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
    Hooks.on('preUpdateToken', (tokenDoc, changes, options) => {
        if (changes.x !== undefined || changes.y !== undefined) options.dhFrom = { x: tokenDoc.x, y: tokenDoc.y };
    });
    Hooks.on('updateToken', onMoved);
    // CONFIG.Token.rulerClass has to be set before the tokens are drawn
    Hooks.once('init', () => {
        const Base = CONFIG.Token?.rulerClass;
        if (Base) CONFIG.Token.rulerClass = colouredRuler(Base);
    });
}
