/**
 * Talents that change a failed test (pure).
 *  - Strong Minded: the Willpower test to resist a psychic power may be rolled again once when it failed (free, no Fate Point).
 *  - Adamantium Faith: on a failed Fear or Pinning test the Willpower Bonus is subtracted from the degrees of failure; zero or less counts as passed with 1 degree.
 *  - Mastery (skill): at Rank 4 in the chosen skill and a final modifier of Challenging (+0) or better, one Fate Point gives an automatic success
 *    with as many degrees as the characteristic bonus (the existing "automatic success" Fate option of the roll dialog, rules/origin-bonuses.mjs).
 */
import { namedTalents } from './test-offers.mjs';
import { hasTalent } from './talent-query.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** The side that resists a psychic power: { label } when it owns Strong Minded, else null. @param items the items of the resisting actor */
export function strongMindedReroll(items) {
    const t = namedTalents(items).find((x) => x.base === 'strongminded');
    return t ? { label: t.name, once: true } : null;
}

/** May the free reroll be used? side = { talentReroll: { used }, rolls...}; `failed` is the validity of the current roll */
export const canTalentReroll = ({ side, failed }) => !!side?.talentReroll && !side.talentReroll.used && !!failed;

/** @returns {{ passes: boolean, ruleDof: number, text: string }} */
export function adamantiumFaith({ ruleDof = 0, willpowerBonus = 0 } = {}) {
    const dof = Math.max(0, Number(ruleDof) || 0);
    if (!dof) return { passes: false, ruleDof: 0, text: '' };
    const left = dof - Math.max(0, Number(willpowerBonus) || 0);
    return left <= 0
        ? { passes: true, ruleDof: 0, text: `Adamantium Faith: ${dof} degree${dof === 1 ? '' : 's'} of failure minus Willpower Bonus ${willpowerBonus} leaves nothing: the Fear test counts as passed with 1 degree of success.` }
        : { passes: false, ruleDof: left, text: `Adamantium Faith: ${dof} degree${dof === 1 ? '' : 's'} of failure minus Willpower Bonus ${willpowerBonus} leaves ${left}.` };
}

/** The offer in the dialog of a Willpower test that is not a skill (a ticked box; whether it is a Fear or Pinning test is the player's judgement) */
export function adamantiumOffer({ talents = [], skillKey = null, charKey = null } = {}) {
    if (skillKey || charKey !== 'willpower' || !talents.some((t) => t.base === 'adamantiumfaith')) return [];
    return [{ id: 'talent:adamantium', item: 'Adamantium Faith', modifier: 0, condition: 'Only a Fear or Pinning test: the Willpower Bonus is subtracted from the degrees of failure.', preset: false, label: 'Adamantium Faith' }];
}

/**
 * Mastery as the Fate option of the dialog. Talent "Mastery (Dodge)": the part in brackets names the skill (skill key, label or "Skill: Specialisation").
 * @param p { talents: namedTalents(), skillKey, specKey, skillLabel, advance, characteristic }
 */
export function masteryFateOption({ talents = [], skillKey = null, specKey = null, skillLabel = '', advance = 0, characteristic = null } = {}) {
    if (!skillKey || !characteristic) return null;
    const own = talents.filter((t) => t.base === 'mastery');
    if (!own.length) return null;
    const names = [skillKey, specKey, skillLabel, `${skillKey}: ${specKey}`].filter(Boolean).map(norm);
    const hit = own.find((t) => !t.spec || names.includes(norm(t.spec)) || names.some((n) => norm(t.spec).startsWith(n) && n.length > 2));
    if (!hit || Number(advance) < 4) return null;
    return { id: 'mastery', from: null, name: hit.name, kind: 'auto', characteristic, skills: 'any', minModifier: 0, condition: 'Rank 4 in this skill and a final modifier of +0 or better; automatic success, degrees = characteristic bonus' };
}

/** Daemonologist: +10 to the Focus Power test when the target of the power is a Daemon (the tick is offered then and on by default) */
export const daemonologistBonus = ({ talents = [], daemonTarget = false, use = true } = {}) => (hasTalent(talents, 'Daemonologist') && daemonTarget && use ? 10 : 0);
export const daemonologistOffered = ({ talents = [], daemonTarget = false } = {}) => hasTalent(talents, 'Daemonologist') && !!daemonTarget;

/**
 * Iron Resolve: a failed Fear or Pinning test (Willpower) may be rolled again with -10, once. The system labels Fear tests; a Pinning test is a plain
 * Willpower test, so a plain Willpower test gets the offer too and the dialog says it is only for Fear and Pinning.
 * @returns {{ label: string, modifier: number, text: string }|null}
 */
export function ironResolveOffer({ talents = [], charKey = null, typeLabel = '', success = false, retried = false } = {}) {
    if (!hasTalent(talents, 'Iron Resolve') || success || retried || charKey !== 'willpower') return null;
    const label = String(typeLabel ?? '');
    const fear = /^fear/i.test(label);
    if (!fear && !/^characteristic$/i.test(label) && label !== '') return null;
    return { label: 'Iron Resolve', modifier: -10, text: fear ? 'Iron Resolve: roll the failed Fear test again with -10?' : 'Iron Resolve: roll this Willpower test again with -10? Only allowed for a Fear or Pinning test.' };
}
