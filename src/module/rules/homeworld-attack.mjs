/**
 * Home world bonuses that change an ATTACK roll (pure). Only rules whose wording is stored in rules/homeworlds.mjs; the player ticks the option on purpose
 * (as for the named origin bonuses of skill tests: the condition is his to judge, nothing is on by default).
 *
 * Hrax, "A Keen Blade": "After first damaging a target with a bladed melee weapon, gain +10 Weapon Skill for subsequent attacks against that target
 * with that weapon until the encounter ends." The system does not track "has damaged this target with this weapon", so the tick is the player's.
 */
export const KEEN_BLADE = { tick: 'keen-blade', homeWorld: 'Hrax', name: 'A Keen Blade', value: 10 };

/**
 * @param bio { homeWorld }, weapon { isMelee }, selected { [tick]: boolean }
 * @returns { options: [talent-style option], attack: { [label]: value } }
 */
export function homeworldAttackOptions({ bio = {}, weapon = {}, selected = {} } = {}) {
    const out = { options: [], attack: {} };
    if (bio?.homeWorld !== KEEN_BLADE.homeWorld || !weapon?.isMelee) return out;
    const checked = !!selected[KEEN_BLADE.tick];
    const tip = 'Hrax: after first damaging a target with a bladed melee weapon, +10 Weapon Skill for subsequent attacks against that target with that weapon until the encounter ends. Tick it when this applies.';
    out.options.push({ tick: KEEN_BLADE.tick, label: `${KEEN_BLADE.name} (+${KEEN_BLADE.value} WS)`, name: `${KEEN_BLADE.name} (+${KEEN_BLADE.value} WS)`, tip, talent: KEEN_BLADE.name, source: 'Home world: Hrax (PG 80 EI)', checked, auto: false, fate: null, disabled: '' });
    if (checked) out.attack[`${KEEN_BLADE.name} (Hrax)`] = KEEN_BLADE.value;
    return out;
}
