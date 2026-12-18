/**
 * Tactica Imperialis: the Foundry side that reads the world: player characters and their spent XP, the enemy index (world actors and
 * actor compendia), the TV of an actor and a plain snapshot of an actor for the creature analysis.
 */
import { VALIDATION_FLAG, validatedOf } from './threat-validation.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { normalizeRole } from './encounter.mjs';
import { overrideOf, importedReference } from './store.mjs';
import { resolveTv } from './tv.mjs';
import { OFFICIAL_REFERENCE } from './reference.mjs';
import { extractFeatures } from './extract.mjs';

const num = (v) => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

/* ------------------------------ player characters ----------------------- */

/** Spent XP exactly as the character sheet keeps it (`experience.used`; refunds already lowered it). Unspent XP does not count. */
export function spentXp(actor) {
    const raw = actor?._source?.system?.experience?.used ?? actor?.system?.experience?.used;
    return num(raw);
}

/** All player characters of the world (agents); several tokens of one character are one actor */
export function playerCharacters() {
    return game.actors.filter((a) => a.type === 'acolyte' && (a.hasPlayerOwner || game.users.some((u) => u.character?.id === a.id)));
}

/** The characters assigned to the connected (active, non-GM) players */
export function connectedCharacters() {
    const ids = new Set();
    for (const u of game.users) if (u.active && !u.isGM && u.character) ids.add(u.character.id);
    return [...ids];
}

export function groupRow(actor, manualXp) {
    return { id: actor.id, uuid: actor.uuid, name: actor.name, img: actor.img, xp: spentXp(actor), manualXp: manualXp ?? null, wounds: actor.system.wounds, fatigue: actor.system.fatigue, role: actor.system.bio?.role ?? '' };
}

/* ------------------------------ enemies --------------------------------- */

const FIELDS = ['system.faction', 'system.subfaction', 'system.type', 'system.threatLevel', `flags.${SYSTEM_ID}.${VALIDATION_FLAG}`];

const referenceList = () => [...OFFICIAL_REFERENCE, ...importedReference()];
const referenceFor = (uuid, name) => referenceList().find((p) => p.uuid === uuid || (p.name && p.name.toLowerCase() === String(name).toLowerCase()));

/** One enemy row from plain data (an index entry or an actor) */
function enemyRow({ uuid, name, img, faction, subfaction, type, threatLevel, source, packLabel, stamp }) {
    const tv = resolveTv({ override: overrideOf(uuid), systemTv: threatLevel, systemRole: type, reference: referenceFor(uuid, name), validated: validatedOf({ threatLevel }, stamp) });
    return { uuid, name, img, faction: faction ?? '', subfaction: subfaction ?? '', role: tv.role, systemType: type ?? '', tv: tv.tv, origin: tv.origin, original: tv.original, overridden: tv.overridden, source, packLabel: packLabel ?? '', sourceNote: tv.source };
}

let cache = null;
export const resetEnemyIndex = () => { cache = null; };

/** Index of NPCs / creatures: world actors and the actor compendia (only index data; full documents are loaded on demand) */
export async function enemyIndex({ refresh = false } = {}) {
    if (cache && !refresh) return cache.map((r) => enemyRow(r));
    const rows = [];
    for (const a of game.actors) {
        if (a.type !== 'npc') continue;
        rows.push({ uuid: a.uuid, name: a.name, img: a.img, faction: a.system.faction, subfaction: a.system.subfaction, type: a.system.type, threatLevel: a._source.system.threatLevel, stamp: a.getFlag?.(SYSTEM_ID, VALIDATION_FLAG), source: 'world' });
    }
    for (const pack of game.packs) {
        if (pack.documentName !== 'Actor') continue;
        if (!game.user.isGM && !pack.visible) continue;
        const index = await pack.getIndex({ fields: FIELDS });
        for (const e of index) {
            if (e.type !== 'npc') continue;
            rows.push({ uuid: e.uuid, name: e.name, img: e.img, faction: e.system?.faction, subfaction: e.system?.subfaction, type: e.system?.type, threatLevel: e.system?.threatLevel, stamp: e.flags?.[SYSTEM_ID]?.[VALIDATION_FLAG], source: pack.collection, packLabel: pack.metadata.label });
        }
    }
    cache = rows;
    return rows.map((r) => enemyRow(r));
}

/** The TV, role and origin of one actor (by UUID); null when the actor can not be found */
export async function tvOfUuid(uuid) {
    const doc = await fromUuid(uuid);
    if (!doc) return null;
    return enemyRow({ uuid, name: doc.name, img: doc.img, faction: doc.system.faction, subfaction: doc.system.subfaction, type: doc.system.type, threatLevel: doc._source?.system?.threatLevel ?? doc.system.threatLevel, stamp: doc.getFlag?.(SYSTEM_ID, VALIDATION_FLAG), source: doc.pack ? doc.pack : 'world' });
}

/** Does the UUID still point at something? (index first, no full document load for a pack entry) */
export function uuidExists(uuid) {
    try {
        const parsed = foundry.utils.parseUuid(uuid);
        if (parsed.collection?.get) return parsed.collection.has?.(parsed.id) ?? !!parsed.collection.get(parsed.id);
        return !!fromUuidSync(uuid);
    } catch {
        return false;
    }
}

/* ------------------------------ snapshot -------------------------------- */

/** A plain snapshot of the actor's game data for extractFeatures() */
export function snapshotOf(actor) {
    const sys = actor.system;
    const c = (k) => num(sys.characteristics?.[k]?.total);
    const b = (k) => num(sys.characteristics?.[k]?.bonus);
    const skillOf = (type) => (type === 'melee' ? c('weaponSkill') : c('ballisticSkill'));
    const weapons = actor.items.filter((i) => i.type === 'weapon').map((w) => ({
        name: w.name, damage: w.system.damage, penetration: w.system.penetration, attackBonus: w.system.attackBonus,
        type: /melee/i.test(`${w.system.attackType} ${w.system.class}`) ? 'melee' : 'ranged', skill: null, rof: w.system.rateOfFire,
    }));
    for (const w of weapons) w.skill = skillOf(w.type);
    // armour.total already contains the Toughness Bonus (armour + TB + trait): the Toughness Bonus is its own feature, so it is taken out here
    const tb = b('toughness') ?? 0;
    const armour = ['head', 'leftArm', 'rightArm', 'body', 'leftLeg', 'rightLeg'].map((l) => num(sys.armour?.[l]?.total)).filter((v) => v !== null).map((v) => Math.max(0, v - tb));
    const dodge = sys.skills?.dodge;
    return {
        wounds: num(sys.wounds?.max), bonus: { S: b('strength'), T: b('toughness'), Ag: b('agility') }, armour: armour.length ? armour : null, weapons,
        evasion: num(dodge?.current),
        traits: actor.items.filter((i) => i.type === 'trait').map((i) => ({ name: i.name, level: i.system.level })),
        talents: actor.items.filter((i) => i.type === 'talent').map((i) => ({ name: i.name })),
        effects: actor.effects.filter((e) => !e.disabled).map((e) => e.name),
        psyRating: num(sys.psy?.rating), movement: num(sys.movement?.full ?? null),
    };
}

export const featuresOfActor = (actor) => extractFeatures(snapshotOf(actor));
export { referenceList, normalizeRole, SYSTEM_ID };
