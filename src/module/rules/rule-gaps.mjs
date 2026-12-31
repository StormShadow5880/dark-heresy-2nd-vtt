/**
 * Small talent and trait rules (pure).
 *  - Catfall: +20 on Acrobatics when using Jump (a ticked offer; no general bonus); Coordinated Interrogation: +10 on Interrogation, +5 when another
 *    holder of the talent helps (two ticks); Superior Chirurgeon: +20 on Medicae.
 *  - Keen Intuition: one retry of an Awareness test at -10. Clues from the Crowds: one re-roll per day of a test to gather information.
 *  - Die Hard: a Challenging (+0) Willpower test against the Fatigue of Blood Loss. Iron Jaw: a Challenging (+0) Toughness test against Stunning.
 *  - Superior Chirurgeon at First Aid: no penalty for a Heavily Damaged patient, only -10 (instead of -10 per point) for a Critically Damaged one.
 *  - Assassin Strike: after a melee attack a Challenging (+0) Acrobatics test allows a free half move without a free attack, once per round.
 *  - From Beyond: immune to Fear, Pinning and Insanity.
 */
import { hasTalent } from './talent-query.mjs';
import { isSocialSkill } from './relations.mjs';

export const DAY_SECONDS = 86400;
const has = (talents, base) => talents.some((t) => t.base === base);

/** Ticks for the test dialog. @param p { talents: namedTalents(), skillKey } */
export function gapOffers({ talents = [], skillKey = null } = {}) {
    const out = [];
    const add = (id, item, modifier, condition) => out.push({ id: `talent:${id}`, item, modifier, condition, preset: false, label: item });
    if (skillKey === 'acrobatics' && has(talents, 'catfall')) add('catfall', 'Catfall', 20, 'Only when using Jump.');
    if (skillKey === 'interrogation' && has(talents, 'coordinatedinterrogation')) {
        add('coordinated', 'Coordinated Interrogation', 10, 'Interrogation tests.');
        add('coordinated-partner', 'Coordinated Interrogation: partner', 5, 'Another interrogator with Coordinated Interrogation helps.');
    }
    if (isSocialSkill(skillKey) && has(talents, 'ambassadorimperialis')) add('ambassador', 'Ambassador Imperialis', 20, 'Only dealing with xenos or non-Imperial NPCs: lifts a penalty of up to 20 (do not tick without such a penalty).');
    if (skillKey === 'medicae' && has(talents, 'superiorchirurgeon')) add('chirurgeon', 'Superior Chirurgeon', 20, 'Medicae tests.');
    return out;
}

/**
 * A retry the talents offer after a FAILED test.
 * @param p { talents, skillKey, success, retried (this roll already is a retry), usedAt (world seconds of the last Clues re-roll or null), now }
 * @returns {{ id, label, modifier, once }|null}
 */
export function retryOffer({ talents = [], skillKey = null, success = false, retried = false, usedAt = null, now = 0, ambassadorUsed = false } = {}) {
    if (success || retried) return null;
    if (['scholasticLore', 'forbiddenLore'].includes(skillKey) && has(talents, 'archivator')) return { id: 'archivator', label: 'Archivator: re-roll at -10 (recorded sources)', modifier: -10, once: 'test' };
    if (isSocialSkill(skillKey) && has(talents, 'ambassadorimperialis') && !ambassadorUsed) return { id: 'ambassador', label: 'Ambassador Imperialis: re-roll (xenos or non-Imperial NPC, once per encounter)', modifier: 0, once: 'encounter' };
    if (skillKey === 'awareness' && has(talents, 'keenintuition')) return { id: 'keen-intuition', label: 'Keen Intuition: retry once at -10', modifier: -10, once: 'test' };
    if (skillKey === 'inquiry' && has(talents, 'cluesfromthecrowds')) {
        const used = usedAt !== null && usedAt !== undefined && Number(now) - Number(usedAt) < DAY_SECONDS && Number(now) >= Number(usedAt);
        return used ? null : { id: 'clues-crowds', label: 'Clues from the Crowds: re-roll (once per day)', modifier: 0, once: 'day' };
    }
    return null;
}

/** The free test of a talent against a condition: 'bleed' (Die Hard) or 'stun' (Iron Jaw) */
export function conditionResist({ talents = [], kind } = {}) {
    if (kind === 'bleed' && hasTalent(talents, 'Die Hard')) return { talent: 'Die Hard', characteristic: 'willpower', modifier: 0 };
    if (kind === 'stun' && hasTalent(talents, 'Iron Jaw')) return { talent: 'Iron Jaw', characteristic: 'toughness', modifier: 0 };
    return null;
}

/** First Aid parts with Superior Chirurgeon: { parts, total } like rules/healing.mjs firstAidModifiers */
export function chirurgeonFirstAid({ state, critical }, { superior = false } = {}) {
    if (!superior) return null;
    const parts = [{ name: 'Challenging', value: 0 }, { name: 'Superior Chirurgeon', value: 20 }];
    if (state === 'critical') parts.push({ name: `Critically Damaged (Superior Chirurgeon: only -10)`, value: -10 });
    return { parts, total: parts.reduce((s, p) => s + p.value, 0) };
}

export function assassinStrikeStatus({ talents = [], usedRound = null, round = 0 } = {}) {
    if (!hasTalent(talents, 'Assassin Strike')) return { ok: false, reason: 'no Assassin Strike' };
    if (usedRound !== null && usedRound !== undefined && Number(usedRound) === Number(round)) return { ok: false, reason: 'once per round' };
    return { ok: true, reason: '' };
}

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
/** From Beyond: immune to Fear, Pinning and Insanity (not to physical psychic effects) */
export const immuneToMind = (traits, kind) => (traits ?? []).some((t) => norm(String(t.name ?? '').replace(/\(.*\)\s*$/, '')) === 'frombeyond') && ['fear', 'pinning', 'insanity'].includes(kind);


/** Touched by the Fates (X): an NPC has X Fate Points. @param traits [{ name, level }] @returns X or 0 */
export function touchedByTheFates(traits = []) {
    let best = 0;
    for (const t of traits) {
        const m = /^\s*touched\s*by\s*the\s*fates\s*(?:\(\s*(\d+)\s*\))?\s*$/i.exec(String(t.name ?? ''));
        if (m) best = Math.max(best, Number(m[1]) || Number(t.level) || 0);
    }
    return best;
}

/** Witch Finder: counts as having Psyniscience at Rank 1 (Known) without being a psyker */
export const witchFinderAdvance = (skillKey, advance, talents) => (skillKey === 'psyniscience' && hasTalent(talents, 'Witch Finder') && !(Number(advance) >= 1) ? 1 : advance);

/** Into the Jaws of Hell: the Fellowship Bonus is taken from the degrees of failure of a failed Fear or Pinning test (like Adamantium Faith with the Willpower Bonus) */
export function jawsOfHellOffer({ talents = [], skillKey = null, charKey = null } = {}) {
    if (skillKey || charKey !== 'willpower' || !has(talents, 'intothejawsofhell')) return [];
    return [{ id: 'talent:jaws', item: 'Into the Jaws of Hell', modifier: 0, condition: 'Only a Fear or Pinning test: the Fellowship Bonus is subtracted from the degrees of failure.', preset: false, label: 'Into the Jaws of Hell' }];
}

/** Nowhere to Hide: the degrees of the attack may lower the armour value of the target's cover. Only a note, the system has no cover points. */
export function nowhereToHideNote({ talents = [], success = false, degrees = 0, melee = false } = {}) {
    if (!hasTalent(talents, 'Nowhere to Hide') || !success || melee) return '';
    const d = Number(degrees) || 0;
    return d > 0 ? `Nowhere to Hide: the ${d} degree${d === 1 ? '' : 's'} of success of this attack may lower the armour value of the target's cover. The GM adjusts the cover by hand.` : '';
}
