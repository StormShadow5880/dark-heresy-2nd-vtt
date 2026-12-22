/**
 * Critical damage of NPCs by role (pure, ONE function for the damage flow, the sheet and the Tactica).
 *
 * OFFICIAL (core book p. 380 NPC types, p. 232 critical damage, p. 132 True Grit): elites and masters take critical damage like player characters.
 * HOUSE RULE (Dark Maledictum), each switchable in the system settings:
 *   - Troop: dies at once when it takes at least ONE point of real critical damage (no critical table, no injury). Exactly 0 wounds left is no critical damage.
 *   - Master: always has the effect of True Grit (never twice together with the talent).
 * True Grit: new critical damage is reduced by the Toughness Bonus (unnatural bonus included), minimum 1. Critical damage that is already there is never reduced.
 */
import { normalizeRole } from '../tactica/encounter.mjs';

export const ROLES = Object.freeze(['troop', 'elite', 'master']);

/** Role of an actor: only NPCs have one (`system.type`); everything else (and a missing / free text role) is null = treated like a player character */
export function roleOfActor(actor) {
    if (actor?.type !== 'npc') return null;
    return normalizeRole(actor.system?.type);
}

export const DEFAULT_SETTINGS = Object.freeze({ troopInstantDeath: true, masterTrueGrit: true });

/**
 * Where True Grit comes from for a role: the talent, the Master house rule, or nothing. Never more than one source counts.
 * @returns {{ active: boolean, source: 'talent'|'master'|null, viaTalent: boolean, viaMaster: boolean }}
 */
export function trueGritOf({ role = null, hasTalent = false, settings = DEFAULT_SETTINGS } = {}) {
    const viaMaster = role === 'master' && settings.masterTrueGrit !== false;
    return { active: !!hasTalent || viaMaster, source: hasTalent ? 'talent' : viaMaster ? 'master' : null, viaTalent: !!hasTalent, viaMaster };
}

/** Troops die at once from real critical damage (setting) */
export const isInstantDeathRole = (role, settings = DEFAULT_SETTINGS) => role === 'troop' && settings.troopInstantDeath !== false;

/**
 * The whole critical step of ONE hit.
 * @param p { role, hasTalent, settings, toughnessBonus, woundsBefore (remaining wounds), reducedDamage (damage after armour and Toughness), criticalBefore }
 * @returns {{ woundsTaken, woundsAfter, criticalRaw, criticalApplied, criticalTotal, trueGrit: { applied, source, reduction }, troopDeath }}
 */
export function resolveCritical({ role = null, hasTalent = false, settings = DEFAULT_SETTINGS, toughnessBonus = 0, woundsBefore = 0, reducedDamage = 0, criticalBefore = 0 } = {}) {
    const dmg = Math.max(0, Math.trunc(Number(reducedDamage)) || 0);
    const wounds = Math.max(0, Math.trunc(Number(woundsBefore)) || 0);
    const before = Math.max(0, Math.trunc(Number(criticalBefore)) || 0);
    const tb = Math.max(0, Math.trunc(Number(toughnessBonus)) || 0);
    const woundsTaken = Math.min(wounds, dmg);
    const criticalRaw = dmg - woundsTaken;
    const grit = trueGritOf({ role, hasTalent, settings });
    const troopDeath = criticalRaw > 0 && isInstantDeathRole(role, settings);
    let criticalApplied = criticalRaw;
    let reduction = 0;
    // a troop dies anyway: its excess damage is recorded in full, True Grit changes nothing there
    if (criticalRaw > 0 && grit.active && !troopDeath) {
        criticalApplied = Math.max(1, criticalRaw - tb);
        reduction = criticalRaw - criticalApplied;
    }
    return {
        woundsTaken, woundsAfter: wounds - woundsTaken, criticalRaw, criticalApplied, criticalTotal: before + criticalApplied,
        trueGrit: { applied: criticalRaw > 0 && grit.active && !troopDeath, source: grit.source, reduction },
        troopDeath,
    };
}

/** What the Tactica (and the sheet) can read about the critical resistance of an actor: ONE source of truth */
export function criticalProfile({ role = null, hasTalent = false, settings = DEFAULT_SETTINGS } = {}) {
    const grit = trueGritOf({ role, hasTalent, settings });
    return { role, instantDeath: isInstantDeathRole(role, settings), trueGrit: grit.active, trueGritSource: grit.source };
}

/**
 * Is an NPC dead by its critical damage? 10 critical damage kill everybody; a Troop dies from any real critical damage (house rule, setting).
 * Used by the sheet and by the token (one rule, whatever way the damage came: damage tool, sheet buttons, Tactica).
 */
export function isDeadByCritical({ role = null, critical = 0, settings = DEFAULT_SETTINGS } = {}) {
    const c = Math.max(0, Math.trunc(Number(critical)) || 0);
    return c >= 10 || (c > 0 && isInstantDeathRole(role, settings));
}
