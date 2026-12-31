/**
 * Offers of talents and traits in the test dialog (pure). Every offer is a TICK the player sets by hand (the condition needs a human judgement:
 * "only against this group", "only Fear tests"); nothing is applied silently and nothing is a general bonus.
 *  - Peer (Group): +10 on social tests with members of the group. Enemy (Group): -10 on social tests with the group, per Enemy talent of that group.
 *  - Resistance (X): +10 on the test that resists X (Fear, Psychic Powers: Willpower; Poison, Disease, Cold, Heat, ...: Toughness), only for that kind of test.
 *  - Bastion of Iron Will: +15 on the opposed Willpower defence against psychic powers.
 *  - Baneful Presence (X) of a creature within X metres: -10 on Willpower tests (the scene is searched by the dialog, see testOffersNear).
 *  - Contact Network: a Requisition (acquisition) test may use Fellowship instead of Influence.
 *  - Face in a Crowd: a Stealth test to shadow someone may use Fellowship instead of Agility.
 */
import { isSocialSkill } from './relations.mjs';
import { gapOffers } from './rule-gaps.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** "Peer (Adeptus Mechanicus)" -> { base: 'peer', spec: 'Adeptus Mechanicus' } for every talent item */
export function namedTalents(items) {
    return [...(items ?? [])]
        .filter((i) => i.type === 'talent')
        .map((i) => {
            const m = /^(.*?)\s*\((.*)\)\s*$/.exec(String(i.name ?? ''));
            return { name: i.name, base: norm(m ? m[1] : i.name), spec: m ? m[2].trim() : '' };
        });
}

const RESISTANCE_CHAR = { fear: 'willpower', psychicpowers: 'willpower', psychic: 'willpower' };
const resistanceChar = (spec) => RESISTANCE_CHAR[norm(spec)] ?? 'toughness';

/**
 * @param p { talents: namedTalents(), skillKey, charKey }
 * @returns [{ id, item, modifier, condition, preset: false, label }]  (the shape of the other bonuses of the dialog)
 */
export function talentTestOffers({ talents = [], skillKey = null, charKey = null } = {}) {
    const out = [];
    const social = isSocialSkill(skillKey) || (!skillKey && charKey === 'fellowship') || (!skillKey && charKey === 'influence');
    const add = (id, item, modifier, condition) => out.push({ id: `talent:${id}`, item, modifier, condition, preset: false, label: item });
    if (social) {
        const peers = talents.filter((t) => t.base === 'peer');
        peers.forEach((t, i) => add(`peer:${i}`, t.name, 10, `Only with members of ${t.spec || 'the group'}.`));
        const enemies = new Map();
        for (const t of talents.filter((x) => x.base === 'enemy')) enemies.set(norm(t.spec), { spec: t.spec, name: t.name, n: (enemies.get(norm(t.spec))?.n ?? 0) + 1 });
        [...enemies.values()].forEach((e, i) => add(`enemy:${i}`, e.n > 1 ? `${e.name} (rank ${e.n})` : e.name, -10 * e.n, `Only when dealing with ${e.spec || 'the group'}.`));
    }
    talents.filter((t) => t.base === 'resistance').forEach((t, i) => {
        if (resistanceChar(t.spec) === charKey && !skillKey) add(`resistance:${i}`, t.name, 10, `Only a test to resist ${t.spec || 'the named threat'}.`);
    });
    if (!skillKey && charKey === 'willpower' && talents.some((t) => t.base === 'bastionofironwill')) {
        out.push({ id: 'talent:bastion', item: 'Bastion of Iron Will', modifier: 15, condition: 'Only the opposed Willpower defence against a psychic power.', preset: false, label: 'Bastion of Iron Will' });
    }
    out.push(...gapOffers({ talents, skillKey }));
    return out;
}

/** Baneful Presence: the creatures with the trait, each { name, x, distance } (metres); the offer is one -10 for the nearest in range */
export function banefulOffers({ creatures = [], charKey = null, skillKey = null, immune = false } = {}) {
    // Iron Faith: immune to Baneful Presence
    if (immune || skillKey || charKey !== 'willpower') return [];
    const near = creatures.filter((c) => Number(c.x) > 0 && Number(c.distance) <= Number(c.x)).sort((a, b) => a.distance - b.distance);
    if (!near.length) return [];
    const c = near[0];
    return [{ id: 'talent:baneful', item: `Baneful Presence (${c.name})`, modifier: -10, condition: `${c.name} is ${c.distance} m away (range ${c.x} m).`, preset: false, label: `Baneful Presence (${c.name})` }];
}

/** Characteristic alternatives a talent opens for this skill: { Fel: 'Face in a Crowd' } */
export function talentCharAlternatives({ talents = [], skillKey = null } = {}) {
    const out = {};
    if (skillKey === 'stealth' && talents.some((t) => t.base === 'faceinacrowd')) out.Fel = 'Face in a Crowd (shadowing)';
    return out;
}

/** Contact Network: a Requisition test may use Fellowship instead of Influence; the better one is taken, the note says so */
export function requisitionBase({ talents = [], influence, fellowship }) {
    const inf = Number(influence);
    const fel = Number(fellowship);
    if (talents.some((t) => t.base === 'contactnetwork') && Number.isFinite(fel) && fel > (Number.isFinite(inf) ? inf : -Infinity)) return { value: fel, note: 'Contact Network: Fellowship instead of Influence.' };
    return { value: inf, note: '' };
}
