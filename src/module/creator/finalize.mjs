/**
 * Turns a finished creation draft into an Actor with embedded items.
 *
 * Commit strategy: the complete actor (system data, flags and every embedded item) is prepared first and then created
 * with ONE Actor.create call, so either the whole character exists or nothing does. After creation the number of
 * items is verified; an inconsistent actor is deleted again and an error is reported.
 */
import { MAX_SKILL_RANK, applyKulLoreRanks, characteristicBonus } from '../rules/origin-grants.mjs';
import { syncWounds } from '../actions/wounds-sync.mjs';
import { itemsForLine, mergeEquipment } from '../rules/creator-equipment.mjs';
import { SYSTEM_ID } from '../system-id.mjs';
import { hasGM, isExecutor, runOnce, sendRequest } from '../actions/gm-executor.mjs';
import { START_SOLAR_ID, startSolarFor } from '../rules/start-solar.mjs';
import { book } from '../rules/solar.mjs';
import { STEPS, computeCharacter, replayAdvances, stepStatus, talentName } from './character.mjs';
import { CHARACTERISTIC_KEYS } from './data.mjs';

export const EQUIPMENT_PACKS = ['weapons', 'armour', 'tools', 'consumables', 'cybernetics', 'ammo', 'weapon-mods'];

/** Names of the rulebook that the compendium spells differently */
export const NAME_SYNONYMS = {
    'light flak cloak': 'flak cloak',
    'enforcer light carapace armor': 'enforcer light carapace',
    'carapace chest plate': 'carapace chestplate',
    'armored body glove': 'armoured bodyglove',
    'armoured body glove': 'armoured bodyglove',
    'imperial guard flak armor': 'imperial guard flak armour',
    'lho sticks': 'lho-sticks',
    'glow-globe': 'glow-globe/stab light',
    injector: 'inhaler/injector',
    'monotask servo-skull (utility)': 'monotask servo-skull',
    'sacred unguents': 'sacred unguents',
};

export const normalizeName = (name) => {
    const flat = String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    return NAME_SYNONYMS[flat] ?? flat;
};

const clean = (data) => {
    const copy = JSON.parse(JSON.stringify(data));
    for (const key of ['_id', 'folder', 'sort', 'ownership', '_stats', 'pack']) delete copy[key];
    return copy;
};


/**
 * @param resolve {(kind: 'equipment'|'talent'|'trait'|'aptitude', name: string) => Promise<object|null>}
 *        returns the item data of the compendium entry or null
 */
export async function buildCharacterData(draft, env, resolve) {
    const state = computeCharacter(draft, env);
    const status = stepStatus(state, draft);
    if (draft.mode !== 'expert') {
        const open = STEPS.filter((s) => s.id !== 'review' && !status[s.id]).map((s) => s.label);
        if (open.length) throw new Error(`The character is not complete yet: ${open.join(', ')}.`);
    }
    const { actor: sim, applied, failed } = await replayAdvances(state, draft, env);
    if (failed.length) throw new Error(`Some purchases are no longer possible: ${failed.map((f) => f.adv.key).join(', ')}.`);

    const system = JSON.parse(JSON.stringify(sim.system));
    const bio = draft.biography ?? {};
    system.bio = {
        ...system.bio,
        homeWorld: state.homeWorld?.name ?? '',
        background: state.background?.name ?? '',
        role: state.role?.name ?? '',
        elite: state.elite[0] ?? '',
        divination: state.divination?.name ?? '',
        gender: bio.gender ?? '',
        age: bio.age ?? '',
        build: bio.appearance ?? '',
        quirks: bio.distinguishing ?? '',
        notes: [
            bio.origin && `Origin: ${bio.origin}`,
            bio.personality && `Personality: ${bio.personality}`,
            bio.motivation && `Motivation: ${bio.motivation}`,
            bio.history && `Personal history: ${bio.history}`,
            bio.inquisitor && `Relationship to the Inquisitor: ${bio.inquisitor}`,
        ]
            .filter(Boolean)
            .join('\n\n'),
    };
    // Kul: free Forbidden Lore ranks from the Intelligence Bonus at the END of the creation (after the XP purchases), written once
    const extraNotes = [];
    if (state.homeWorld?.name === 'Kul') {
        const grant = applyKulLoreRanks(system.skills, characteristicBonus(system.characteristics.intelligence));
        const lore = grant.changes.length ? grant.changes.map((c) => `${c.key === 'theWarp' ? 'The Warp' : 'Daemonology'} ${c.from} → ${c.to}`).join(', ') : 'no change (already as high)';
        extraNotes.push(`Kul: Forbidden Lore ranks from half the Intelligence Bonus: ${grant.wanted} (${lore}). Calculated once when the character was finished.`);
        if (grant.capped) extraNotes.push(`Kul: half the Intelligence Bonus is ${grant.wanted}, more than the maximum rank ${MAX_SKILL_RANK}: the ranks were capped at ${MAX_SKILL_RANK}. Check with the GM.`);
        const entry = state.consequences.find((c) => c.derive === 'kul-lore');
        if (entry) Object.assign(entry, { status: 'resolved', result: { formula: 'half Intelligence Bonus', dice: [], total: grant.ranks } });
    }
    for (const c of state.consequences.filter((x) => x.table && x.status === 'resolved')) {
        extraNotes.push(`${c.source}: ${c.result?.entry ?? c.result?.total} (Table ${c.table}${c.kind === 'choice' ? ', chosen' : `, rolled ${c.result?.total}`})`);
    }
    if (extraNotes.length) system.bio.notes = `${system.bio.notes}\n\n${extraNotes.join('\n')}`.trim();
    // rolls, choices and decisions of the origin that are not done (yet): listed on the character so that nobody forgets them
    const openRules = state.consequences.filter((c) => c.status !== 'resolved');
    if (openRules.length) {
        const lines = openRules.map((c) => `- ${c.source}: ${c.label}${c.result ? ` — rolled ${c.result.formula} = ${c.result.total}` : ''}${c.blocked ? ` (open: ${c.blocked})` : c.status === 'manual' ? ' (apply by hand)' : c.result ? '' : ' (not rolled)'}`);
        system.bio.notes = `${system.bio.notes}\n\nOpen rules from the character creation:\n${lines.join('\n')}`.trim();
    }
    if (bio.homeWorldName) system.bio.notes = `Home world: ${bio.homeWorldName}\n\n${system.bio.notes}`.trim();
    system.fate = { ...system.fate, max: state.fate.threshold, value: state.fate.current };
    if (state.psy) system.psy = { ...system.psy, rating: state.psy.rating, class: state.psy.class };
    if (state.corruption) system.corruption = state.corruption;

    const missing = [];
    const items = [];
    const add = (data) => items.push(data);

    for (const apt of state.aptitudes) {
        const found = await resolve('aptitude', apt.name);
        const data = found ? { ...clean(found), name: apt.name } : { name: apt.name, type: 'aptitude', system: {} };
        // fixed after creation: the lock (rules/aptitude-lock.mjs) lets only these items through
        data.flags = { ...(data.flags ?? {}), [SYSTEM_ID]: { creatorGranted: true } };
        add(data);
    }
    for (const t of state.talents) {
        const baseName = t.name.replace(/\s*\(.*\)\s*$/, '');
        const found = (await resolve('talent', t.name)) ?? (await resolve('talent', baseName));
        if (!found) missing.push(`Talent: ${t.name}`);
        const data = found ? clean(found) : { name: t.name, type: 'talent', system: {} };
        data.name = t.name;
        data.system = { ...data.system, cost: 0 };
        add(data);
    }
    // talents bought with XP carry their full data from the purchase
    for (const item of sim.items.filter((i) => i.type === 'talent' && Number(i.system?.cost) > 0)) {
        add({ name: item.name, type: 'talent', img: item.img, system: item.system });
    }
    for (const trait of state.traits) {
        // "Unnatural Strength (1)" and the like: the compendium has one trait "Unnatural Characteristic"; the level is the unnatural bonus
        const unnatural = /^Unnatural (Strength|Toughness|Agility|Intelligence|Perception|Willpower|Fellowship|Weapon Skill|Ballistic Skill)$/.exec(trait.name);
        let found = await resolve('trait', trait.name);
        if (!found && unnatural) found = await resolve('trait', 'Unnatural Characteristic');
        if (!found) missing.push(`Trait: ${trait.name}`);
        const traitData = found ? { ...clean(found), name: trait.name } : { name: trait.name, type: 'trait', system: {} };
        if (trait.level) traitData.system = { ...traitData.system, level: trait.level };
        add(traitData);
        if (unnatural && trait.level) {
            const key = unnatural[1].replace(/^./, (c) => c.toLowerCase()).replace(/ (\w)/g, (m, c) => c.toUpperCase());
            if (system.characteristics?.[key]) system.characteristics[key].unnatural = (Number(system.characteristics[key].unnatural) || 0) + Number(trait.level);
        }
    }
    // equal items are added up first; the amount goes into the quantity field (rules/creator-equipment.mjs)
    for (const eq of mergeEquipment(state.equipment, normalizeName)) {
        const found = await resolve('equipment', eq.name);
        if (!found) missing.push(`Equipment: ${eq.name}`);
        const data = found ? clean(found) : null;
        for (const item of itemsForLine(eq, data, { name: eq.name, type: 'gear', system: { description: 'Not found in the compendium during character creation.' } })) add(item);
    }

    // starting Solar of the role (house rule, data/mrg-start-solar.json): replaces the empty account ONCE, now that the creation is complete.
    // A role that is not in the table gets nothing and is listed for the GM; purchases of the creator (env.creatorSpentSolar) reduce the amount.
    const grant = env.startSolar === undefined ? { ok: false, reason: 'skipped' } : startSolarFor(state.role?.name, env.startSolar, env.creatorSpentSolar ?? 0);
    let solarLog = null;
    if (grant.ok) {
        system.solar = grant.amount;
        const booked = grant.amount > 0 ? book({ balance: 0, log: [] }, { id: START_SOLAR_ID, kind: 'earn', amount: grant.amount, who: 'creator', note: `start Solar: ${grant.record.role}`, at: null }) : null;
        solarLog = booked?.ok ? booked.account.log : [];
    } else if (grant.reason === 'unknown-role' || grant.reason === 'no-table') {
        system.solar = 0;
        const why = grant.reason === 'unknown-role' ? `the role "${state.role?.name}" has no starting Solar in the table` : 'the table of the starting Solar could not be loaded';
        system.bio.notes = `${system.bio.notes}\n\nStarting Solar: ${why}. The GM decides.`.trim();
    }

    const flags = {
        ...(solarLog ? { solarLog } : {}),
        xpLog: sim.flags.xpLog,
        creator: {
            version: 1,
            source: 'dh2-core',
            mode: draft.mode,
            createdAt: Date.now(),
            aptitudes: state.aptitudes.map(({ id, source, original, replacement }) => ({ id, source, original, replacement: !!replacement })),
            warnings: state.warnings,
            consequences: state.consequences.map(({ id, source, kind, label, status, result, blocked }) => ({ id, source, kind, label, status, result, blocked })),
            missing,
            ...(grant.ok ? { startSolar: { role: grant.record.role, amount: grant.amount, basis: grant.record.basis, page: grant.record.page, rule: grant.record.rule } } : {}),
            overrides: draft.overrides,
            log: draft.log,
            divination: state.divinationNotes,
        },
    };
    return {
        data: { name: bio.name.trim(), type: 'acolyte', img: bio.portrait || undefined, system, items, flags: { [SYSTEM_ID]: flags } },
        missing,
        warnings: state.warnings,
        startSolar: grant.ok ? grant.amount : null,
        state,
        spent: applied.reduce((sum, a) => sum + (a.quote?.cost ?? 0), 0),
    };
}

/** Looks items up in the compendia of the system (name index, built once) */
export function createCompendiumResolver() {
    const indexes = new Map();
    const index = async (packName) => {
        if (!indexes.has(packName)) {
            const pack = game.packs.get(`${SYSTEM_ID}.${packName}`);
            const map = new Map();
            if (pack) for (const entry of await pack.getIndex()) map.set(normalizeName(entry.name), entry._id);
            indexes.set(packName, { pack, map });
        }
        return indexes.get(packName);
    };
    return async (kind, name) => {
        const packs = { equipment: EQUIPMENT_PACKS, talent: ['talents'], trait: ['traits'], aptitude: ['aptitudes'] }[kind] ?? [];
        const wanted = normalizeName(name);
        for (const packName of packs) {
            const { pack, map } = await index(packName);
            const id = map.get(wanted);
            if (pack && id) return (await pack.getDocument(id)).toObject();
        }
        return null;
    };
}

const finalizing = new WeakMap();

/** A player without the permission "create actors" asks the GM window to create the character (owned by the player), then waits for it */
async function createViaGm(data) {
    const token = foundry.utils.randomID(16);
    const send = { ...data, ownership: { default: 0, [game.user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER }, flags: { ...(data.flags ?? {}), [SYSTEM_ID]: { ...(data.flags?.[SYSTEM_ID] ?? {}), creatorToken: token } } };
    if (!hasGM()) throw new Error(game.i18n.localize('DH2.Creator.NoGm'));
    await sendRequest({ type: 'creator-actor', opId: token, userId: game.user.id, data: send });
    for (let i = 0; i < 60; i++) {
        const a = game.actors.find((x) => x.getFlag(SYSTEM_ID, 'creatorToken') === token);
        if (a && a.items.size >= (data.items?.length ?? 0)) return a;
        await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(game.i18n.localize('DH2.Creator.GmTimeout'));
}

/** At ready: the executor GM creates the characters players ask for (only for the asking user, owned by them) */
export function registerRemoteCreate() {
    game.socket.on(`system.${SYSTEM_ID}`, (msg) => {
        if (msg?.type !== 'creator-actor' || !isExecutor()) return;
        const user = game.users.get(msg.userId);
        if (!user || user.isGM || msg.data?.type !== 'acolyte') return;
        runOnce({ id: msg.opId, kind: 'creator', label: 'create character' }, async () => {
            const data = { ...msg.data, ownership: { default: 0, [user.id]: CONST.DOCUMENT_OWNERSHIP_LEVELS.OWNER } };
            await Actor.create(data);
        }).catch((e) => console.error('Dark Heresy 2e | remote character creation', e));
    });
}

/**
 * Creates the actor. Returns the new actor; throws (and leaves nothing behind) if anything is inconsistent.
 * The same draft is created once: a second call (double click, repeated finish) gets the result of the first.
 */
export function finalizeCharacter(draft, env, resolve = createCompendiumResolver()) {
    if (finalizing.has(draft)) return finalizing.get(draft);
    const run = createCharacter(draft, env, resolve).catch((error) => {
        finalizing.delete(draft);
        throw error;
    });
    finalizing.set(draft, run);
    return run;
}

async function createCharacter(draft, env, resolve) {
    const built = await buildCharacterData(draft, env, resolve);
    let actor;
    try {
        actor = game.user.isGM || (game.user.hasPermission?.('ACTOR_CREATE') ?? true) ? await Actor.create(built.data) : await createViaGm(built.data);
        if (!actor || actor.items.size !== built.data.items.length) throw new Error('The created character is missing items.');
        const check = CHARACTERISTIC_KEYS.every((k) => Number.isFinite(actor.system.characteristics[k].base));
        if (!check) throw new Error('The created character has invalid characteristics.');
    } catch (error) {
        if (actor) await actor.delete().catch(() => {});
        throw error;
    }
    // wounds are not the creator's business: the system sheet calculates them (Imperium Maledictum) and its own sync fills them
    await syncWounds(actor).catch((err) => game.dh?.warn('Unable to synchronise the maximum wounds', err));
    return { actor, missing: built.missing, warnings: built.warnings, startSolar: built.startSolar };
}

export { talentName };
