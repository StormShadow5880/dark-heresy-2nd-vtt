/**
 * Rules of the automated attack resolution (pure, no Foundry): what a defender may choose and how the hits of an attack are
 * applied to the target. The chat flow that uses it is in actions/combat-resolution-manager.mjs.
 *
 *   attack hits a target -> the target's owner chooses Dodge / Parry / no defence in the chat
 *   -> an evasion test (reaction): success = the attack is avoided
 *   -> otherwise every hit is reduced by armour (minus penetration) and toughness bonus and applied: wounds first,
 *      the rest becomes critical damage (AssignDamageData) -> one summary of the damage
 */
import { sprayAvoid } from './spray.mjs';
import { hasTalent, talentsOf } from './talent-query.mjs';
import { armourModifier, weaponStatus } from '../combat/heavy-state.mjs';
import { AssignDamageData } from '../rolls/assign-damage-data.mjs';
import { MAX_CRITICAL } from './wounds.mjs';
import { fighterOf, parryMalus } from './unarmed.mjs';
import { unwieldyBlocksParry } from './combat-talents.mjs';
import { canUndoRow } from './damage-undo.mjs';
import { attackParryable, compareText, defenceLocks, defenceRequired, opposedOutcome, parryOptions, rowMode } from './opposed-melee.mjs';

export const DEFENCES = {
    dodge: { label: 'Dodge', icon: 'fa-person-running', skill: 'dodge', meleeOnly: false },
    parry: { label: 'Parry', icon: 'fa-shield-halved', skill: 'parry', meleeOnly: true },
    none: { label: 'Take the hit', icon: 'fa-burst', skill: null, meleeOnly: false },
};

/**
 * The defences of an actor against an attack: dodge always, parry only against melee attacks. Each with the target
 * number of the evasion test; defences without a trained skill or a value are not offered.
 */
export function defenceChoices(actor, { melee = false, noDodge = false, attackerArmed = false, opposed = null, evasionPenalty = 0, unavoidable = false } = {}) {
    const choices = [];
    const fighter = fighterOf(actor);
    for (const [id, def] of Object.entries(DEFENCES)) {
        if (id === 'dodge' && noDodge) continue;
        // optional melee mode: a defence that is not possible in this situation is not offered (a forbidden Evasion, a weapon that cannot be parried)
        if (opposed && def.skill && (opposed.blocked || (id === 'parry' && !opposed.parryable))) continue;
        if (!def.skill) {
            choices.push({ id, label: def.label, icon: def.icon, target: null });
            continue;
        }
        if (def.meleeOnly && !melee) continue;
        // Killing Strike (DH2 mode): the attack cannot be avoided, no Evasion is offered (the optional mode locks it on the card instead)
        if (unavoidable && !opposed) continue;
        // Inescapable Attack: -10 per degree of success of the attack to every evasion attempt (both modes)
        // Heavy (X): worn armour above the Strength Bonus: -20 to a Dodge (Agility based); a Parry has its own weapon check below
        const heavyArmour = id === 'dodge' ? armourModifier(actor, 'agility') : 0;
        const base = Number(actor?.skills?.[def.skill]?.current) - (Number(evasionPenalty) || 0) + heavyArmour;
        if (!Number.isFinite(base) || base <= 0) continue;
        if (id === 'parry') {
            // an unarmed defender who parries an armed attacker: -20 (only when the defender is known to be unarmed)
            const malus = parryMalus(fighter, attackerArmed).malus;
            if (opposed) {
                // optional mode: the defender parries with a wielded suitable weapon (one: automatic, several: one button per weapon)
                const parry = parryOptions(fighter);
                for (const o of parry.options) {
                    // Heavy (X): a melee weapon above the Strength Bonus: -20 to the Weapon Skill test of the Parry with it
                    const heavy = weaponStatus(actor, actor?.items?.get?.(o.weaponId)).penalty;
                    choices.push({ id, weaponId: o.weaponId, weaponName: o.name, label: parry.options.length > 1 ? `Parry (${o.name})` : def.label, icon: def.icon, target: Math.max(1, base + malus + o.modifier + heavy) });
                }
                continue;
            }
            // an Unwieldy weapon cannot be used to Parry (both modes)
            if (unwieldyBlocksParry(fighter?.weapons)) continue;
            // Heavy (X) also in this mode: the wielded melee weapons above the Strength Bonus give -20. One weapon: its penalty counts; several
            // with different penalties: one button per weapon (the defender says which one parries), as in the optional mode
            const wielded = parryOptions(fighter).options.map((o) => ({ ...o, heavy: weaponStatus(actor, actor?.items?.get?.(o.weaponId)).penalty }));
            if (wielded.length && wielded.some((o) => o.heavy)) {
                const distinct = new Set(wielded.map((o) => o.heavy)).size > 1;
                for (const o of distinct ? wielded : wielded.slice(0, 1)) {
                    choices.push({ id, ...(distinct ? { weaponId: o.weaponId, weaponName: o.name, label: `Parry (${o.name})` } : { label: def.label }), icon: def.icon, target: Math.max(1, base + malus + o.heavy) });
                }
                continue;
            }
            choices.push({ id, label: def.label, icon: def.icon, target: Math.max(1, base + malus) });
            continue;
        }
        choices.push({ id, label: def.label, icon: def.icon, target: base });
    }
    return choices;
}

/** { 'strength bonus': 3, aim: -10 } -> [{ name, value, text: '+3' }, ...] (zero values are left out) */
function signed(map) {
    return Object.entries(map ?? {})
        .map(([name, value]) => ({ name, value: Number(value) || 0 }))
        .filter((m) => m.value !== 0)
        .map((m) => ({ ...m, text: `${m.value > 0 ? '+' : '−'}${Math.abs(m.value)}` }));
}

/** A hit as it travels in a chat message flag (plain data) */
export function serializeHit(hit) {
    return {
        location: hit.location ?? 'Body',
        totalDamage: Number(hit.totalDamage) || 0,
        totalPenetration: Number(hit.totalPenetration) || 0,
        totalFatigue: Number(hit.totalFatigue) || 0,
        conditionalFatigue: Number(hit.conditionalFatigue) || 0,
        directDamage: Number(hit.directDamage) || 0,
        negatesDaemonic: !!hit.negatesDaemonic,
        negatesNightmare: !!hit.negatesNightmare,
        warpWeapon: !!hit.warpWeapon,
        negatesDaemonicReason: hit.negatesDaemonicReason ?? '',
        damageType: hit.damageType ?? 'Impact',
        fury: (hit.righteousFury ?? []).map((r) => r.effect).filter(Boolean),
        // structured follow-ups of the weapon (Shocking …) and the weapon that made the hit
        specials: [...(hit.specials ?? [])].filter((x) => typeof x === 'string'),
        weaponName: hit.weaponName ?? '',
        // how the damage came about (shown in the result card)
        damageFormula: hit.damageRoll?.formula ?? null,
        damageRolled: Number.isFinite(Number(hit.damage)) ? Number(hit.damage) : null,
        damageDice: hit.damageRoll?.result ?? null,
        damageModifiers: signed(hit.modifiers),
        penetrationBase: Number.isFinite(Number(hit.penetration)) ? Number(hit.penetration) : null,
        penetrationModifiers: signed(hit.penetrationModifiers),
    };
}

/**
 * Applies the hits one after the other (the wounds left after the first hit are the start of the next one).
 * @param actor target actor (needs update())
 * @param hits {object[]} serialized hits
 * @returns {Promise<{hits: object[], damage: number, critical: number, fatigue: number, wounds: number, criticalTotal: number}>}
 */
export async function applyHits(actor, hits, ctx = {}) {
    const results = [];
    // the first hit that kills (a Troop: any real critical damage; others: ten critical damage) makes the death record, once
    let lethal = null;
    const takenDown = [];
    let damage = 0;
    let critical = 0;
    let fatigue = 0;
    for (const hit of hits) {
        const data = new AssignDamageData(actor, { ...hit });
        await data.update();
        await data.finalize();
        // Takedown: a hit with damage left after armour and Toughness Bonus causes NO wounds; only the Toughness test of the target follows
        if (ctx.takedown && data.reducedDamage >= 1) {
            takenDown.push({ location: hit.location, remaining: data.reducedDamage });
            results.push({ location: hit.location, damageType: hit.damageType, rawDamage: hit.totalDamage, penetration: hit.totalPenetration, armour: data.armour, usableArmour: data.usableArmour, toughnessBonus: data.tb, reduction: data.reduction, reducedDamage: data.reducedDamage, wounds: 0, critical: 0, fatigue: 0, takedown: true, weaponName: hit.weaponName ?? '', fury: [], damageModifiers: hit.damageModifiers ?? [], penetrationModifiers: hit.penetrationModifiers ?? [] });
            continue;
        }
        const criticalBefore = Number(actor.system.wounds.critical) || 0;
        await data.apply();
        const dies = data.troopDeath || (data.criticalDamageTaken > 0 && criticalBefore < MAX_CRITICAL && data.criticalTotalAfter >= MAX_CRITICAL);
        if (dies && !lethal) lethal = { hit, data, criticalBefore, trigger: data.troopDeath ? 'troopCritical' : 'criticalTotal' };
        damage += data.damageTaken;
        critical += data.criticalDamageTaken;
        fatigue += data.fatigueTaken;
        results.push({
            location: hit.location,
            damageType: hit.damageType,
            damageFormula: hit.damageFormula ?? null,
            damageDice: hit.damageDice ?? null,
            damageRolled: hit.damageRolled ?? null,
            damageModifiers: hit.damageModifiers ?? [],
            penetrationBase: hit.penetrationBase ?? null,
            penetrationModifiers: hit.penetrationModifiers ?? [],
            reducedDamage: data.reducedDamage,
            criticalBeforeGrit: data.criticalBeforeGrit,
            trueGrit: !!data.trueGrit?.applied,
            trueGritMaster: !!data.trueGrit?.applied && data.trueGrit.source === 'master',
            trueGritSource: data.trueGrit?.source ?? null,
            troopDeath: !!data.troopDeath,
            criticalBeforeGritRaw: data.criticalBeforeGrit,
            woundsBefore: data.woundsBefore,
            woundsAfter: data.woundsBefore - data.damageTaken,
            rawDamage: hit.totalDamage,
            penetration: hit.totalPenetration,
            armour: data.armour,
            usableArmour: data.usableArmour,
            toughnessBonus: data.tb,
            daemonicNote: data.daemonicNote ?? '',
            nightmareNote: data.nightmareNote ?? '',
            reduction: data.reduction,
            wounds: data.damageTaken,
            critical: data.criticalDamageTaken,
            criticalEffect: data.criticalEffect,
            criticalId: data.criticalId ?? null,
            fatigue: data.fatigueTaken,
            fatigueNote: data.fatigueNote ?? '',
            fury: hit.fury ?? [],
            shocking: (hit.specials ?? []).includes('shocking'),
            weaponName: hit.weaponName ?? '',
        });
    }
    if (lethal && actor.type === 'npc' && typeof ctx.onDeath === 'function') {
        const { hit, data, criticalBefore, trigger } = lethal;
        await ctx.onDeath({ role: data.role, hitLocation: hit.location, damageRaw: hit.totalDamage, damageAfterReduction: data.reducedDamage, woundsBefore: data.woundsBefore, criticalDamageBefore: criticalBefore, criticalDamageRaw: data.criticalBeforeGrit, criticalDamageApplied: data.criticalDamageTaken, criticalDamageTotal: data.criticalTotalAfter, trueGritApplied: !!data.trueGrit?.applied, deathTrigger: trigger, weaponName: hit.weaponName ?? null, damageType: hit.damageType ?? null });
    }
    return {
        hits: results,
        takedown: takenDown.length ? { hits: takenDown } : null,
        damage,
        critical,
        fatigue,
        wounds: actor.system.wounds.value,
        criticalTotal: actor.system.wounds.critical,
    };
}

/**
 * Which attacks the automation handles.
 *  - weapon attacks
 *  - Psychic Bolt: "can be dodged as if it were any other ranged attack. A successful Dodge test is sufficient to avoid a normal
 *    Psychic Bolt" (core rulebook, Psychic Powers)
 *  - Psychic Barrage and Storm: the first hit strikes the chosen target, further hits may strike it or other targets within two
 *    metres (`spread`). A target that receives ONE hit answers it like a bolt (dodge); several hits on one target follow the
 *    auto-fire dodging rules (rulebook page 220), not in the system data yet: those stay with the manual hit buttons.
 *  - Psychic Blast: aimed at one target, everyone within the blast radius around it is hit (`blast`). The radius is the power's
 *    `special.blast` (e.g. "@pr"); the affected tokens are listed and can be checked before the damage is applied. Dodging a blast
 *    follows the area effect rules (page 220), not in the system data yet.
 * @param attackItem a weapon or psychic power item
 * @returns {{automated: boolean, ranged: boolean, melee: boolean, reason?: string}}
 */
export function automatedAttack(attackItem) {
    if (!attackItem) return { automated: false, ranged: false, melee: false };
    if (attackItem.type === 'weapon') return { automated: true, melee: !!attackItem.isMelee, ranged: !attackItem.isMelee };
    if (attackItem.type === 'psychicPower') {
        const type = String(attackItem.system?.attackType ?? '').toLowerCase();
        if (type === 'psychic bolt' || type === 'psychic-bolt') return { automated: true, melee: false, ranged: true };
        // Barrage and Storm: further hits may strike other targets near the first one (see SPREAD_RANGE)
        if (type === 'psychic barrage' || type === 'psychic storm') return { automated: true, melee: false, ranged: true, spread: true };
        // Blast: aimed at one target, everyone in the radius around it is hit (the area is checked in the chat)
        if (type === 'psychic blast') return { automated: true, melee: false, ranged: true, blast: true };
        return { automated: false, melee: false, ranged: true, reason: `${attackItem.system?.attackType || 'This power'}: the rules for dodging it are not automated yet.` };
    }
    return { automated: false, ranged: false, melee: false };
}

/** Reach of the further hits of a Psychic Barrage / Storm around the first target, in metres */
export const SPREAD_RANGE_M = 2;

export const withinSpread = (distance) => Number.isFinite(distance) && distance <= SPREAD_RANGE_M;

/**
 * Hit number i (0-based) strikes targetIds[i]. The first hit always strikes the first (initial) target.
 * @returns {{targetId: string, hits: object[]}[]} one entry per target in order of its first hit
 */
export function groupHitsByTarget(hits, targetIds) {
    if (targetIds.length !== hits.length) throw new Error('Every hit needs a target.');
    const groups = [];
    hits.forEach((hit, i) => {
        let group = groups.find((g) => g.targetId === targetIds[i]);
        if (!group) {
            group = { targetId: targetIds[i], hits: [] };
            groups.push(group);
        }
        group.hits.push(hit);
    });
    return groups;
}

/** Tokens within the blast radius: [{id, distance}] -> those with distance <= radius, nearest first */
export function inBlastRadius(tokens, radius) {
    return tokens
        .filter((t) => Number.isFinite(t.distance) && t.distance <= radius)
        .sort((a, b) => a.distance - b.distance);
}

/**
 * Hits prevented by a successful defence test (rulebook page 220).
 *  - a single hit: a success prevents it
 *  - several hits (burst, Swift / Lightning Attack, Barrage, ...): the degrees of success prevent hits, one per degree
 *  - Psychic Storm: two hits per degree
 * The degrees are the RULE count (`ruleDos`: the success itself is one degree, every further tens digit one more), so a plain
 * success always prevents at least one hit. The displayed degrees (`dos`) start at 0 and must NOT be used here.
 * @param ruleDos {number} degrees of success of the defence test in the rule count (>= 1 for a success)
 * @param total {number} hits that strike this target
 * @returns {number} never more than `total`
 */
export function preventedHits({ ruleDos, total, storm = false }) {
    const degrees = Math.max(0, Math.floor(Number(ruleDos) || 0));
    return Math.min(total, degrees * (storm ? 2 : 1));
}

/**
 * The outcome of an evasion test against the hits of one target.
 * @returns {{prevented: number, remaining: object[], missed: boolean}} the last hits are removed first; all hits prevented = the attack missed
 */
export function evasionOutcome({ success, ruleDos, hits, storm = false }) {
    const prevented = success ? preventedHits({ ruleDos, total: hits.length, storm }) : 0;
    const remaining = hits.slice(0, hits.length - prevented);
    return { prevented, remaining, missed: remaining.length === 0 };
}

/**
 * The answer as it is possible NOW (checked when it arrives on the GM side): the weapon may have been put away or changed since the card was made.
 * Optional mode: the choices are calculated again from the current state of the defender; DH2: the choice of the card (unchanged).
 * @returns the choice with its current target number, or null when it is not possible any more
 */
export function freshChoice(target, entry, choice, weaponId, { forfeited = false } = {}) {
    const wanted = (c) => c.id === choice && (c.weaponId ?? null) === (weaponId ?? null);
    if (entry.mode !== 'opposed') return entry.choices.find(wanted) ?? null;
    const opposed = { parryable: attackParryable((entry.attackerSpecials ?? []).map((name) => ({ name }))).ok, blocked: !!forfeited };
    return defenceChoices(target, { melee: true, attackerArmed: !!entry.attackerArmed, opposed, evasionPenalty: entry.evasionPenalty ?? 0, unavoidable: false }).find(wanted) ?? null;
}

/** Does this answer use a Reaction? Parry and Dodge do (the opposed melee mode, where a defence was free, is retired). */
export const usesReaction = ({ choice }) => choice === 'dodge' || choice === 'parry' || choice === 'witch';

/**
 * What an answer of the target does to the hits of one row (the one place where the DH2 evasion and the optional opposed melee are told apart).
 * @param row { mode, hits, storm, attackRoll: {roll, target, degrees, ruleDos} }  the row as stored on the card (its mode was fixed when the card was made)
 * @param choice 'none' | 'dodge' | 'parry'
 * @param check { success, ruleDos, roll: {total} } the evasion test, the target number that was used
 * @returns {{ outcome: {prevented, remaining, missed}, compare: object|null }}
 */
export function resolveRow(row, choice, check, targetNumber) {
    const hits = row.hits;
    if (choice !== 'dodge' && choice !== 'parry' && choice !== 'witch') {
        // Take the Hit: no defence. A successful attack stands; a failed attack (optional mode) misses, there is nothing to compare.
        const failed = row.mode === 'opposed' && !!row.attackRoll?.failed;
        return { outcome: { prevented: 0, remaining: failed ? [] : hits, missed: failed || hits.length === 0 }, compare: null };
    }
    if (row.mode === 'opposed' && row.attackRoll) {
        const label = choice === 'dodge' ? 'Dodge' : 'Parry';
        const defence = { roll: check.roll.total, target: targetNumber, success: check.success, ruleDos: check.ruleDos };
        const outcome = opposedOutcome({ attack: { roll: row.attackRoll.roll, target: row.attackRoll.target }, defence, hits });
        return {
            outcome,
            compare: {
                winner: outcome.winner,
                tie: outcome.tie,
                attackLevel: outcome.attackLevel,
                defenceLevel: outcome.defenceLevel,
                prevented: outcome.prevented,
                remaining: outcome.remaining.length,
                text: compareText({ attack: row.attackRoll, defence, outcome, total: hits.length, label }),
            },
        };
    }
    return { outcome: evasionOutcome({ success: check.success, ruleDos: check.ruleDos, hits, storm: !!row.storm }), compare: null };
}

/**
 * Blast and spray: a successful dodge only helps if the character can reach the edge of the area and leave it. The way to the edge
 * may not be longer than the Agility Bonus in metres; an obstacle on the way makes dodging impossible.
 * @param distanceFromCentre {number} metres from the centre of the blast
 * @param radius {number} metres
 * @param agilityBonus {number}
 * @param blocked {boolean} an obstacle is in the way
 */
export function blastDodge({ distanceFromCentre, radius, agilityBonus, blocked = false }) {
    const toEdge = Math.max(0, Math.round((radius - distanceFromCentre) * 10) / 10);
    const bonus = Math.max(0, Number(agilityBonus) || 0);
    return { toEdge, agilityBonus: bonus, blocked: !!blocked, canDodge: !blocked && toEdge <= bonus };
}

const metres = (n) => Math.round(n * 10) / 10;

/**
 * Checks a distance against what is allowed. Returns null if it is fine, otherwise the message for the user, e.g.
 * "Cultist is 3.5 m away from Brute, but only 2 m are allowed."
 * @param name {string} the token that is checked
 * @param from {string} the token or point it is measured from
 * @param distance {number} metres (NaN: could not be measured)
 * @param allowed {number} metres
 */
export function distanceProblem({ name, from, distance, allowed }) {
    if (!Number.isFinite(distance)) return `The distance between ${name} and ${from} could not be measured.`;
    if (distance <= allowed) return null;
    return `${name} is ${metres(distance)} m away from ${from}, but only ${metres(allowed)} m are allowed.`;
}

/* -------------------------------------------------------------------------- */
/*  The attack card: ONE chat message per attack with one row per target       */
/* -------------------------------------------------------------------------- */

/** Rule notes shown in the row of a target */
export function targetNotes({ name, hits, storm = false, area = null }) {
    const notes = [];
    if (hits.length > 1) notes.push(storm ? 'Each degree of success prevents two hits.' : 'Each degree of success prevents one hit.');
    if (area) {
        notes.push(
            area.canDodge
                ? `${name} can try to dodge out of the blast (${area.toEdge} m to the edge, Agility bonus ${area.agilityBonus}).`
                : area.blocked
                  ? 'Something blocks the way out: no dodging.'
                  : `${name} is too deep in the blast to dodge out (${area.toEdge} m to the edge, Agility bonus ${area.agilityBonus}).`,
        );
    }
    return notes;
}

/** Deny the Witch: the Willpower evasion against a psychic attack (only with the talent) */
function witchChoices(target, evasionPenalty = 0) {
    if (!hasTalent(talentsOf(target?.items), 'Deny the Witch')) return [];
    const base = (Number(target?.characteristics?.willpower?.total) || 0) - (Number(evasionPenalty) || 0);
    return base > 0 ? [{ id: 'witch', label: 'Deny the Witch (WP)', icon: 'fa-hat-wizard', target: base }] : [];
}

/** The free Spray test as a choice of the row (no Reaction) */
function sprayChoices(target) {
    const avoid = sprayAvoid({ talents: talentsOf(target?.items), agility: target?.characteristics?.agility?.total, dodge: target?.skills?.dodge?.current });
    return avoid ? [{ id: 'avoid', label: avoid.label, icon: 'fa-person-running', target: avoid.target, free: true }] : [];
}

/**
 * One row of the attack card.
 * @param target {{uuid: string, name: string, skills?: object}} the target actor
 */
export function newTargetEntry({ psychic = false, spray = false, takedown = false, tacticalNote = '', inescapable = null, tokenUuid = null, stun = null, target, hits, melee = false, storm = false, area = null, attackerArmed = false, reroll = false, meleeMode = 'dh2', attackerSpecials = [], attackRoll = null, blockedReason = '', feint = false, stance = false, evasionPenalty = 0, unavoidable = false }) {
    const parry = melee ? parryMalus(fighterOf(target), attackerArmed) : { malus: 0, note: '' };
    // the mode of THIS row is fixed when the card is made (a later change of the setting does not touch a running card)
    const mode = rowMode({ mode: meleeMode, melee });
    const opposedCtx = mode === 'opposed' ? { parryable: attackParryable(attackerSpecials).ok, blocked: !!blockedReason } : null;
    const fighter = mode === 'opposed' ? fighterOf(target) : null;
    const parry2 = mode === 'opposed' ? parryOptions(fighter) : null;
    const modeNotes = mode === 'opposed'
        ? [
              'Dark Maledictum – Opposed Melee: Parry or Dodge is free (no Reaction) and is compared with the attack; the defender wins a tie.',
              ...(blockedReason ? [blockedReason] : []),
              ...(attackParryable(attackerSpecials).ok ? [] : [attackParryable(attackerSpecials).reason]),
              ...(parry2?.reason ? [parry2.reason] : []),
              ...(parry2?.options.length === 1 ? parry2.options[0].notes : []),
              ...(parry2 && parry2.options.length > 1 ? ['Several suitable weapons are wielded: the defender chooses the weapon with which to Parry.'] : []),
              ...(feint ? ['Feint: this attack follows a successful Feint and cannot be Evaded.'] : []),
              ...(stance ? ['Defensive Stance of the target: opponents suffer −20 Weapon Skill. If the attack test did not include it, the GM applies it by hand.'] : []),
              ...(fighter?.talents?.has?.('frenzy') && !fighter?.talents?.has?.('battlerage') ? ['Frenzy: a frenzied character cannot Parry. The system does not track Frenzy: the GM locks Parry if the target is frenzied.'] : []),
          ]
        : [];
    return {
        uuid: target.uuid,
        // the token that was aimed at (linked tokens share their actor's uuid): the death record belongs to this one
        tokenUuid: tokenUuid ?? area?.tokenUuid ?? null,
        name: target.name,
        hits: hits.map(serializeHit),
        melee,
        storm,
        area,
        choices: [
            // Spray: the free Agility test comes first (rules/spray.mjs), then the usual Dodge as a Reaction
            ...(spray ? sprayChoices(target) : []),
            // Deny the Witch: against a psychic attack Willpower may be used to evade (a Reaction like the Dodge)
            ...(psychic ? witchChoices(target, evasionPenalty) : []),
            ...defenceChoices(target, { melee, noDodge: !!area && !area.canDodge, attackerArmed, opposed: opposedCtx, evasionPenalty, unavoidable }),
        ],
        spray: !!spray,
        psychic: !!psychic,
        notes: [...targetNotes({ name: target.name, hits, storm, area }), ...(tacticalNote ? [tacticalNote] : []), ...(parry.note ? [parry.note] : []), ...modeNotes, ...((inescapable ?? evasionPenalty) > 0 ? [`Inescapable Attack: every Dodge or Parry against this attack is −${inescapable ?? evasionPenalty}.`] : []), ...(unavoidable && mode !== 'opposed' ? ['Killing Strike: this attack cannot be avoided.'] : [])],
        mode,
        attackerArmed,
        attackerSpecials: mode === 'opposed' ? attackerSpecials.map((x) => x.name ?? x) : [],
        attackRoll: mode === 'opposed' ? attackRoll : null,
        // defences that are locked for THIS attack (Feint, set by the GM); stored with the attack and checked again on the GM side
        locks: mode === 'opposed' ? defenceLocks({ feint, unavoidable }) : null,
        evasionPenalty,
        unavoidable,
        takedown: !!takedown,
        // Unarmed Specialist: the attacker may re-roll the damage once (an option of the card)
        reroll: reroll ? { available: true } : null,
        stun,
        state: 'open',
    };
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * The result of one answered row told in words (pure): "Shotgun hits the Head (+7 degrees)", one line per hit when there are several,
 * and the calculation in the open when nothing came through (the question is always "why 0 wounds?"). The full calculation stays in the fold-out.
 * @param t the row as stored (state 'done' with `result.hits`), attack the stored attack (weaponName, degrees)
 */
export function resultStory(t, attack) {
    const empty = { verdict: '', verdictText: '', hitLine: '', woundsText: '', critText: '', notices: [], hitRows: [], listHits: false, showCalc: false, attackText: '' };
    if (t.state !== 'done') return empty;
    const hits = !t.outcome?.missed ? t.result?.hits ?? [] : [];
    // Stun Attack: struck means the stun roll decides (no damage)
    if (t.stun && !t.outcome?.missed && t.stun.text) {
        return { ...empty, verdict: 'hit', verdictText: 'Struck', notices: [{ title: 'Stun Attack', text: t.stun.text }], hitRows: [], showCalc: false, attackText: Number(attack?.degrees) > 0 ? `Attack: ${plural(Number(attack.degrees), 'degree')} of success` : '', hitLine: t.stun.calc ?? '' };
    }
    const attackText = Number(attack?.degrees) > 0 ? `Attack: ${plural(Number(attack.degrees), 'degree')} of success` : '';
    if (!hits.length) {
        // nothing came through: told by who stopped the attack
        const defended = t.evasion?.success || t.compare?.winner === 'defender';
        const label = t.evasion?.label ?? '';
        const verdict = defended ? (/parry/i.test(label) ? 'parried' : 'dodged') : 'missed';
        return { ...empty, verdict, verdictText: { parried: 'Parried', dodged: 'Dodged', missed: 'Missed' }[verdict], attackText };
    }
    const counts = new Map();
    for (const h of hits) counts.set(h.location ?? 'Body', (counts.get(h.location ?? 'Body') ?? 0) + 1);
    const where = [...counts].map(([loc, n]) => (n > 1 ? `${loc} ×${n}` : loc)).join(', ');
    const hitRows = hits.map((h, i) => {
        const absorbed = Number(h.reduction) || 0;
        const taken = Math.max(0, Number(h.reducedDamage) || 0);
        const wounds = `${plural(Number(h.wounds) || 0, 'wound')}${h.critical ? ` + ${h.critical} critical` : ''}`;
        const pen = Number(h.penetration) || 0;
        return {
            n: i + 1,
            location: h.location,
            line: `${h.location} · ${h.rawDamage} ${h.damageType} → ${wounds}`,
            calc: `${h.rawDamage} ${h.damageType} − ${absorbed} absorbed (armour ${Number(h.usableArmour) || 0}${pen > 0 ? `, after Pen ${pen}` : ''} + TB ${Number(h.toughnessBonus) || 0}) = ${taken} → ${wounds}`,
        };
    });
    const wounds = hits.reduce((a, h) => a + (Number(h.wounds) || 0), 0);
    const critical = hits.reduce((a, h) => a + (Number(h.critical) || 0), 0);
    const none = wounds === 0 && critical === 0;
    // what was special: Righteous Fury and critical effects stay visible, also when the wounds are 0; fatigue from the hits
    const notices = [];
    hits.forEach((h) => {
        for (const f of h.fury ?? []) notices.push({ title: 'Righteous Fury', text: f });
        if (h.criticalEffect) notices.push({ title: 'Critical', text: h.criticalEffect });
    });
    for (const note of new Set(hits.map((h) => h.nightmareNote).filter(Boolean))) notices.push({ title: 'Stuff of Nightmares', text: note });
    for (const note of new Set(hits.map((h) => h.daemonicNote).filter(Boolean))) notices.push({ title: 'Daemonic', text: note });
    // Takedown: why there are no wounds, the test and its result stay visible
    if (hits.some((h) => h.takedown)) {
        const r = t.takedownResult;
        notices.push({ title: 'Takedown', text: `Damage was left after armour and Toughness Bonus (${Math.max(...hits.filter((h) => h.takedown).map((h) => h.reducedDamage))}): no wounds. ${r ? `Toughness test ${r.roll} against ${r.target}: ${r.passed ? 'passed, the target stays on its feet.' : 'failed, the target is Stunned for one round and Prone.'}` : 'Toughness test pending.'}` });
    }
    const fatigue = hits.reduce((a, h) => a + (Number(h.fatigue) || 0), 0);
    if (fatigue > 0) notices.push({ title: 'Fatigue', text: `+${fatigue} Fatigue` });
    return {
        verdict: none ? 'held' : 'hit',
        verdictText: none ? 'Armour held' : 'Hit',
        hitLine: `${attack?.weaponName ?? 'The attack'} hits ${counts.size === 1 && hits.length === 1 ? `the ${where}` : `${plural(hits.length, 'time')}: ${where}`}`,
        woundsText: none ? 'No wounds' : `−${plural(wounds, 'wound')}`,
        critText: critical > 0 ? `+${critical} critical` : '',
        notices,
        hitRows,
        listHits: hits.length > 1,
        showCalc: none,
        attackText,
    };
}

/** What the template shows: the rows with their state and the totals in the header */
export function attackCardView(attack) {
    const targets = attack.targets.map((t) => {
        const done = t.state === 'done';
        const ev = t.evasion;
        let verdict = '';
        if (done) {
            if (t.outcome?.missed) verdict = 'missed';
            else if (t.outcome?.prevented > 0) verdict = 'partial';
            else verdict = 'hit';
        }
        return {
            ...t,
            choices: (t.choices ?? []).filter((c) => !(c.id === 'none' && defenceRequired(t))).map((c) => ({ ...c, locked: !!(t.locks && (c.id === 'parry' || c.id === 'dodge') && t.locks[c.id]), lockReason: t.locks?.reasons?.[c.id] ?? '' })),
            gmLockable: t.mode === 'opposed' && !done,
            lockedNote: t.locks && (t.locks.parry || t.locks.dodge) ? Object.values(t.locks.reasons ?? {}).filter((v, i, a) => a.indexOf(v) === i).join(' ') : '',
            open: !done,
            hitCount: t.hits.length,
            manyHits: t.hits.length > 1,
            verdict,
            missed: verdict === 'missed',
            partial: verdict === 'partial',
            tookHit: done && !ev,
            evasionText: ev ? `${ev.label} ${ev.roll} vs ${ev.target}${ev.success ? ` – ${ev.degrees} degree${ev.degrees > 1 ? 's' : ''} of success` : ev.failedBy > 0 ? ` – failed by ${ev.failedBy} degree${ev.failedBy > 1 ? 's' : ''}` : ' – failed'}` : '',
            story: resultStory(t, attack),
            preventedText: done && t.outcome?.prevented > 0 ? `${t.outcome.prevented} of ${t.hits.length} hit${t.hits.length > 1 ? 's' : ''} prevented` : '',
            damage: t.result?.damage ?? 0,
            critical: t.result?.critical ?? 0,
            opposedMelee: t.mode === 'opposed',
            attackFailed: !!t.attackRoll?.failed,
            compareText: t.compare?.text ?? '',
            canUndo: canUndoRow(t),
            undone: !!t.undone,
            undoneText: t.undone ? 'Taken back' : '',
        };
    });
    const answered = targets.filter((t) => !t.open).length;
    return {
        label: attack.label,
        weaponName: attack.weaponName,
        attackerName: attack.attackerName,
        targets,
        count: targets.length,
        answered,
        allDone: answered === targets.length,
        manyTargets: targets.length > 1,
        totalWounds: targets.reduce((sum, t) => sum + t.damage, 0),
        totalCritical: targets.reduce((sum, t) => sum + t.critical, 0),
    };
}
