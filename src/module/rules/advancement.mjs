/**
 * Central advancement calculation of Dark Heresy 2E: which aptitudes an advance needs, how many of them the
 * character has, and what it costs. Everything is derived from the actor data and the tables in
 * advancement-data.mjs. No UI code, no document updates (see purchase.mjs / experience.mjs for those).
 *
 * A "quote" describes one possible next advance:
 *   { kind, key, label, fromName, toName, maxed, advanceable, required: [names], matched: [names], matches, cost, error }
 */
import {
    APTITUDES,
    APTITUDE_ALIASES,
    CHARACTERISTIC_APTITUDES,
    CHARACTERISTIC_COSTS,
    CHARACTERISTIC_LEVELS,
    IMPLICIT_APTITUDES,
    MULTIPLE_TALENTS,
    NOT_XP_PURCHASABLE,
    SAME_CHOICE_PREREQUISITE,
    TALENT_SPECIALISATIONS,
    SKILL_APTITUDES,
    SKILL_COSTS,
    SKILL_LEVELS,
    TALENT_COSTS,
} from './advancement-data.mjs';
import { evaluatePrerequisites, normalizeName, viewOf } from './prerequisites.mjs';
import { accessOf, nodeOf, stripTreeNames } from './psychic-tree.mjs';

export const MAX_CHARACTERISTIC_LEVEL = CHARACTERISTIC_LEVELS.length - 1;
export const MAX_SKILL_LEVEL = SKILL_LEVELS.length - 1;
export const MAX_TALENT_TIER = 3;

/** Number that never is NaN: undefined, '' and text count as 0 */
export function num(value, fallback = 0) {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
}

/** "Weapon Skill", "weapon skill", "Defense" -> stable aptitude id ("weaponSkill", "defence") */
export function aptitudeId(name) {
    const flat = String(name ?? '')
        .toLowerCase()
        .replace(/[^a-z]/g, '');
    const id = APTITUDE_ALIASES[flat] ?? flat;
    return Object.keys(APTITUDES).find((key) => key.toLowerCase() === id) ?? null;
}

export function aptitudeName(id) {
    return APTITUDES[id] ?? id;
}

/**
 * Aptitudes an advance asks for. A text such as "Weapon Skill/Ballistic Skill, Finesse" or an array of ids.
 * Each entry is a group of alternatives (any of them counts), duplicates are dropped.
 * @returns {string[][]} groups of aptitude ids
 */
export function parseRequirement(requirement) {
    const entries = Array.isArray(requirement) ? requirement : String(requirement ?? '').split(',');
    const groups = [];
    for (const entry of entries) {
        const alternatives = [...new Set(String(entry).split('/').map(aptitudeId).filter(Boolean))];
        if (!alternatives.length) continue;
        if (!groups.some((g) => g.join('|') === alternatives.join('|'))) groups.push(alternatives);
    }
    return groups;
}

/** Unique aptitude ids of the character: the aptitude items on the actor plus the ones everyone has */
export function ownedAptitudes(actor) {
    const owned = new Set(IMPLICIT_APTITUDES);
    for (const item of actor.items ?? []) {
        if (item.type !== 'aptitude') continue;
        const id = aptitudeId(item.name);
        if (id) owned.add(id);
    }
    return owned;
}

/** Matching aptitudes (never more than 2, duplicates do not count twice) */
export function matchAptitudes(requirement, owned) {
    const groups = parseRequirement(requirement);
    const matchedGroups = groups.filter((group) => group.some((id) => owned.has(id)));
    return {
        required: groups.map((g) => g.map(aptitudeName).join(' / ')),
        matched: matchedGroups.map((g) => g.map(aptitudeName).join(' / ')),
        matches: Math.min(2, matchedGroups.length),
    };
}

/** Price from a cost table; null if the level does not exist */
export function lookupCost(table, matches, level) {
    const row = table[Math.max(0, Math.min(2, matches))];
    const cost = row?.[level - 1];
    return Number.isFinite(cost) ? cost : null;
}

function base(kind, key, label) {
    return { kind, key, label, advanceable: true, maxed: false, required: [], matched: [], matches: 0, cost: null, error: null, fromName: '', toName: '' };
}

/** Next advance of a characteristic */
export function characteristicQuote(actor, key, owned = ownedAptitudes(actor)) {
    const c = actor.system.characteristics?.[key];
    const quote = base('char', key, c?.label ?? key);
    if (!c) return { ...quote, advanceable: false, error: 'Unknown characteristic.' };
    const requirement = CHARACTERISTIC_APTITUDES[key];
    if (!requirement) return { ...quote, advanceable: false, error: `${c.label} cannot be advanced.` };
    const level = Math.max(0, Math.floor(num(c.advance)));
    Object.assign(quote, matchAptitudes(requirement, owned), { level, fromName: CHARACTERISTIC_LEVELS[level] ?? String(level) });
    if (level >= MAX_CHARACTERISTIC_LEVEL) return { ...quote, maxed: true, toName: 'Maximum' };
    quote.toName = CHARACTERISTIC_LEVELS[level + 1];
    quote.cost = lookupCost(CHARACTERISTIC_COSTS, quote.matches, level + 1);
    quote.gain = '+5';
    // the value of the characteristic now and after this advance
    quote.valueFrom = Number.isFinite(Number(c.total)) ? Number(c.total) : null;
    quote.valueTo = quote.valueFrom === null ? null : quote.valueFrom + 5;
    return quote;
}

/** Next advance of a skill, or of one speciality of a specialist skill */
export function skillQuote(actor, key, specKey = null, owned = ownedAptitudes(actor)) {
    const skill = actor.system.skills?.[key];
    const quote = base(specKey ? 'spec' : 'skill', specKey ? `${key}.${specKey}` : key, skill?.label ?? key);
    if (!skill) return { ...quote, advanceable: false, error: 'Unknown skill.' };
    let target = skill;
    if (skill.isSpecialist) {
        if (!specKey) return { ...quote, advanceable: false, error: `${skill.label}: choose a speciality.` };
        target = skill.specialities?.[specKey];
        if (!target) return { ...quote, advanceable: false, error: 'Unknown speciality.' };
        quote.label = `${skill.label}: ${target.label}`;
        if (!target.taken) return { ...quote, advanceable: false, error: `${quote.label} is not taken yet. Add the speciality first.` };
    }
    const requirement = SKILL_APTITUDES[key];
    if (!requirement) return { ...quote, advanceable: false, error: `No aptitudes are defined for ${skill.label}.` };
    // Daemon World ("Touched by the Warp"): more ranks of Psyniscience can only be bought with the Psyker aptitude. The free starting rank
    // is a grant of the origin, not a purchase. Only the home world "Daemon World" itself (a specific world such as Tuchulcha does not inherit it
    // as long as the data does not say so).
    if (key === 'psyniscience' && String(actor.system?.bio?.homeWorld ?? '') === 'Daemon World' && !owned.has('psyker')) {
        return { ...quote, advanceable: false, error: 'Daemon World: further ranks of Psyniscience can only be bought with the Psyker aptitude.' };
    }
    const level = Math.max(0, Math.floor(num(target.advance)));
    Object.assign(quote, matchAptitudes(requirement, owned), { level, fromName: SKILL_LEVELS[level] ?? String(level) });
    if (level >= MAX_SKILL_LEVEL) return { ...quote, maxed: true, toName: 'Maximum' };
    quote.toName = SKILL_LEVELS[level + 1];
    quote.cost = lookupCost(SKILL_COSTS, quote.matches, level + 1);
    // the target number of the skill now and after this advance (untrained −20, known 0, trained +10, +20, +30)
    const training = [-20, 0, 10, 20, 30];
    const current = Number(target.current);
    quote.valueFrom = Number.isFinite(current) ? current : null;
    quote.valueTo = quote.valueFrom === null ? null : quote.valueFrom + (training[level + 1] ?? 0) - (training[level] ?? 0);
    return quote;
}

/** Talents of the actor by lower case name */
export function ownedTalentNames(actor) {
    const names = new Set();
    for (const item of actor.items ?? []) if (item.type === 'talent') names.add(String(item.name).trim().toLowerCase());
    return names;
}

export function isMultipleTalent(name) {
    const base = String(name ?? '').replace(/\s*\(.*\)\s*$/, '').trim().toLowerCase();
    return MULTIPLE_TALENTS.some((t) => t.toLowerCase() === base);
}

/**
 * Cost and state of buying a talent.
 * @param talent {{name: string, aptitudes: string, tier: number|string, prerequisites?: string}}
 * @param choice {string} the choice of a multiple talent, e.g. "Las" for Weapon Training
 */
/** Normalised names of all talents of the compendium (the prerequisites tell talents from other items by it) */
export function knownTalentSet() {
    try {
        const index = globalThis.game?.packs?.get('dark-heresy-2nd.talents')?.index;
        return new Set([...(index ?? [])].map((e) => normalizeName(e.name)));
    } catch {
        return new Set();
    }
}

export function talentQuote(actor, talent, choice = '', owned = ownedAptitudes(actor), { knownTalents = null } = {}) {
    const multiple = isMultipleTalent(talent.name);
    const name = multiple && choice ? `${talent.name} (${choice})` : talent.name;
    let prerequisites = String(talent.prerequisites ?? '').trim();
    // Two-Weapon Master (Melee) needs Two-Weapon Wielder (Melee): the listed choices of the prerequisite are replaced by the chosen one
    const sameChoice = SAME_CHOICE_PREREQUISITE[talent.name];
    if (sameChoice && choice) prerequisites = prerequisites.replace(new RegExp(`${sameChoice}\\s*\\([^)]*\\)`, 'i'), `${sameChoice} (${choice})`);
    const quote = { ...base('talent', talent.name, name), multiple, prerequisites };
    const tier = Math.floor(num(talent.tier));
    quote.tier = tier;
    Object.assign(quote, matchAptitudes(talent.aptitudes, owned), { fromName: 'Not learned', toName: `Tier ${tier}` });
    if (tier < 1 || tier > MAX_TALENT_TIER) return { ...quote, advanceable: false, error: `${talent.name} has no valid tier (${talent.tier}).` };
    if (!parseRequirement(talent.aptitudes).length) return { ...quote, advanceable: false, error: `${talent.name} has no aptitudes defined.` };
    if (multiple && !choice) return { ...quote, advanceable: false, error: `${talent.name} needs a choice, for example a weapon group.` };
    const fixed = TALENT_SPECIALISATIONS[talent.name];
    if (fixed && !fixed.some((f) => f.toLowerCase() === String(choice).trim().toLowerCase())) return { ...quote, advanceable: false, error: `${talent.name}: choose ${fixed.join(' or ')}.` };
    if (ownedTalentNames(actor).has(name.trim().toLowerCase())) {
        return { ...quote, advanceable: false, maxed: true, error: `${name} is already learned.` };
    }
    quote.cost = lookupCost(TALENT_COSTS, quote.matches, tier);
    // the prerequisites of the talent against this character: every requirement that can be read is checked, the rest is "manual"
    quote.prerequisiteCheck = quote.prerequisites ? evaluatePrerequisites(quote.prerequisites, viewOf(actor, knownTalents ?? knownTalentSet())) : null;
    const addCheck = (status, message) => {
        const c = quote.prerequisiteCheck && !quote.prerequisiteCheck.empty ? quote.prerequisiteCheck : { empty: false, status: 'met', clauses: [], unmet: [], manual: [] };
        if (status === 'unmet') c.unmet = [...c.unmet, message];
        else c.manual = [...c.manual, message];
        c.status = c.unmet.length ? 'unmet' : c.manual.length ? 'manual' : c.status;
        quote.prerequisiteCheck = c;
        quote.prerequisites ||= message;
    };
    // a talent that is not bought with XP in the normal way: blocked, only the GM can override
    if (NOT_XP_PURCHASABLE.some((n) => n.toLowerCase() === talent.name.toLowerCase())) addCheck('unmet', `${talent.name} is not bought with XP (the GM hands it out)`);
    // a character with the old general entry of a talent that is split into specialisations: the GM decides
    if (fixed && [...ownedTalentNames(actor)].includes(talent.name.toLowerCase())) addCheck('manual', `the character has the old general ${talent.name} without a specialisation: the GM decides whether it already covers ${choice}`);
    return quote;
}

export function availableXp(actor) {
    return num(actor.system.experience?.total) - num(actor.system.experience?.used);
}

/**
 * Can this quote be bought right now?
 * @returns {{ok: boolean, errors: string[], remaining: number}}
 */
export function checkPurchase(actor, quote, { prerequisitesConfirmed = false, gmOverride = false } = {}) {
    const errors = [];
    const available = availableXp(actor);
    if (quote.error) errors.push(quote.error);
    else if (quote.maxed) errors.push(`${quote.label} is already at the maximum.`);
    else if (!Number.isFinite(quote.cost) || quote.cost <= 0) errors.push('No cost could be determined.');
    if (!errors.length && quote.cost > available) errors.push(`Not enough EP: ${quote.cost} needed, ${available} available.`);
    if (!errors.length && quote.prerequisites) {
        const check = quote.prerequisiteCheck;
        if (check && !check.empty) {
            // a requirement that is definitely not met blocks the purchase (only a GM can override it); one that cannot be read has to be confirmed
            if (check.status === 'unmet' && !gmOverride) errors.push(`Prerequisites not met: ${check.unmet.join('; ')}.`);
            else if (check.manual.length && !prerequisitesConfirmed) errors.push(`Check these prerequisites yourself and confirm them: ${check.manual.join('; ')}.`);
        } else if (!check && !prerequisitesConfirmed) errors.push(`Check the prerequisites first: ${quote.prerequisites}`);
    }
    return { ok: errors.length === 0, errors, remaining: available - (quote.cost ?? 0) };
}

/**
 * What a psychic power asks for, in the shape of every other prerequisite check: the Psy Rating, the way through the tree of its
 * discipline (rules/psychic-tree.mjs) and its explicit prerequisites (characteristics, Psy Rating, skill ranks, talents). The powers
 * named in the prerequisites are covered by the way through the tree.
 */
export function powerPrerequisiteCheck(actor, power, knownTalents) {
    const psy = num(actor.system?.psy?.rating);
    const owned = (actor.items ?? []).filter((i) => i.type === 'psychicPower').map((i) => i.name);
    const clause = (text, status, detail) => ({ text, status, alternatives: [{ text, status, detail }] });
    const clauses = [clause('A psyker (Psy Rating 1 or more)', psy >= 1 ? 'met' : 'unmet', `Psy Rating ${psy}`)];
    const access = accessOf(power.name, owned);
    if (access.status !== 'none') {
        const status = access.status === 'open' ? 'met' : access.status === 'maybe' ? 'manual' : 'unmet';
        // the first power of a discipline needs no way: nothing to show
        if (!nodeOf(power.name)?.root) clauses.push(clause('The way through the discipline', status, access.text));
    }
    const explicit = stripTreeNames(power.prerequisite);
    if (explicit) {
        const checked = evaluatePrerequisites(explicit, viewOf(actor, knownTalents ?? knownTalentSet()));
        clauses.push(...checked.clauses);
    }
    const unmet = clauses.filter((c) => c.status === 'unmet').map((c) => c.text);
    const manual = clauses.filter((c) => c.status === 'manual').map((c) => c.text);
    return { empty: false, status: unmet.length ? 'unmet' : manual.length ? 'manual' : 'met', clauses, unmet, manual, draft: access.status === 'maybe' };
}

/** A psychic power of the compendium: the price is the one in its data (a power without a price cannot be bought automatically) */
export function powerQuote(actor, power, knownTalents) {
    const cost = Math.floor(num(power.cost));
    const owned = (actor.items ?? []).some((i) => i.type === 'psychicPower' && normalizeName(i.name) === normalizeName(power.name));
    const quote = { ...base('power', power.name, power.name), discipline: power.discipline ?? '', fromName: 'Not learned', toName: 'Learned', cost: cost > 0 ? cost : null };
    if (owned) return { ...quote, advanceable: false, maxed: true, error: `${power.name} is already learned.` };
    if (!(cost > 0)) return { ...quote, advanceable: false, error: `${power.name} has no price in its data: enter it as a manual entry.` };
    quote.prerequisiteCheck = powerPrerequisiteCheck(actor, power, knownTalents);
    quote.prerequisites = quote.prerequisiteCheck.clauses.map((c) => c.text).join(', ');
    return quote;
}

/** One line for tooltips and the dialog, e.g. "Required: Ballistic Skill + Finesse · Matching 1/2 · 250 EP" */
export function describeQuote(quote) {
    if (!quote.advanceable && quote.error) return quote.error;
    if (quote.maxed) return 'Maximum';
    return `Required: ${quote.required.join(' + ') || '—'} · Matching ${quote.matches}/2${quote.matched.length ? ` (${quote.matched.join(', ')})` : ''} · ${quote.cost ?? '?'} EP`;
}

/** Quotes for the whole advancement overview */
export function buildQuotes(actor) {
    const owned = ownedAptitudes(actor);
    const characteristics = Object.keys(CHARACTERISTIC_APTITUDES)
        .filter((key) => actor.system.characteristics?.[key])
        .map((key) => ({ ...characteristicQuote(actor, key, owned), short: actor.system.characteristics[key].short }));
    const skills = [];
    for (const [key, skill] of Object.entries(actor.system.skills ?? {})) {
        if (!skill.isSpecialist) skills.push(skillQuote(actor, key, null, owned));
        else
            for (const [specKey, spec] of Object.entries(skill.specialities ?? {})) {
                if (spec.taken) skills.push(skillQuote(actor, key, specKey, owned));
            }
    }
    return { characteristics, skills, aptitudes: [...owned].map(aptitudeName) };
}

/**
 * XP spent per category, summed from the cost fields of the actor data. Every value goes through num(), so
 * missing, empty or text values count as 0 and the sums are never NaN.
 * @param system {object} actor system data
 * @param items {Iterable<object>} items of the actor
 */
export function sumSpentXp(system, items = []) {
    let spentCharacteristics = 0;
    let spentSkills = 0;
    let spentTalents = 0;
    let spentPsychicPowers = num(system.psy?.cost);
    for (const c of Object.values(system.characteristics ?? {})) spentCharacteristics += num(c.cost);
    for (const skill of Object.values(system.skills ?? {})) {
        if (skill.isSpecialist) for (const spec of Object.values(skill.specialities ?? {})) spentSkills += num(spec.cost);
        else spentSkills += num(skill.cost);
    }
    for (const item of items) {
        if (item.type === 'talent') spentTalents += num(item.system?.cost);
        else if (item.type === 'psychicPower') spentPsychicPowers += num(item.system?.cost);
    }
    return { spentCharacteristics, spentSkills, spentTalents, spentPsychicPowers, calculatedTotal: spentCharacteristics + spentSkills + spentTalents + spentPsychicPowers };
}
