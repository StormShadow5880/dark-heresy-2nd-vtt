/**
 * Combat talent rules as DATA (pure, no Foundry). One table of declarative rules, one evaluator; the attack dialog and the damage rules read the result.
 * Source: Dark Heresy 2E Core Rulebook / Enemies books as stored in the compendium texts (the page is in `source`).
 *
 * rule: { id, talent, source, mode: 'auto' | 'option', tick?, label?, when, effects[], fate? }
 *   mode 'auto'   applied whenever `when` is met (no tick box)
 *   mode 'option' a named tick box in the dialog; never ticked by default ("Target is a Daemon" is certain when the target has the Daemonic trait)
 *   tick          rules with the same tick share one box (Hatred and Purity of Hatred: "the target belongs to the Hatred group")
 *   when          { weapon: 'melee' | 'ranged', weaponTypes?: [..], actions?: [..], spec?: 'melee' | 'ranged' (the talent's specialisation must fit the weapon), requires?: tick }
 *   effects       { type: 'attack', value } | { type: 'damage' | 'penetration' | 'direct-damage', stat, mult } | { type: 'special', name, level } |
 *                 { type: 'degrees', stat, half: 'down' } | { type: 'no-range-penalty' } | { type: 'free-called-shot' } | { type: 'unavoidable' } |
 *                 { type: 'evasion-penalty', perDegree }
 *   fate          'declare' (spent when the attack is made, hit or miss) | 'on-success' (spent only if the attack test succeeded): one Fate Point per chosen use
 * Nothing here is a general bonus box: every rule belongs to a talent the character really has.
 */
import { hatredMatches } from './hatred.mjs';
import { hasTalent, specsOf } from './talent-query.mjs';

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

export const TALENT_RULES = [
    { id: 'hatred', talent: 'Hatred', source: 'PG 128 CB', mode: 'option', tick: 'hatred-group', label: 'Target belongs to the Hatred group', when: { weapon: 'melee' }, effects: [{ type: 'attack', value: 10 }] },
    { id: 'purity-of-hatred', talent: 'Purity of Hatred', source: 'PG 58 EI', mode: 'option', tick: 'hatred-group', label: 'Target belongs to the Hatred group', when: {}, effects: [{ type: 'special', name: 'Vengeful', level: 9 }] },
    { id: 'daemonhunter', talent: 'Daemonhunter', source: 'PG 60 EB', mode: 'option', tick: 'daemon-target', label: 'Target is a Daemon', when: {}, effects: [{ type: 'special', name: 'Proven', level: 3 }] },
    { id: 'instrument-of-his-will', talent: 'Instrument of His Will', source: 'PG 61 EB', mode: 'option', tick: 'instrument', label: 'Instrument of His Will: +2 × Willpower Bonus damage to the first hit, ignores armour and Toughness Bonus (1 Fate Point, only after a successful attack)', when: { requires: 'daemon-target' }, effects: [{ type: 'direct-damage', stat: 'willpower', mult: 2 }], fate: 'on-success' },
    { id: 'marksman', talent: 'Marksman', source: 'PG 130 CB', mode: 'auto', when: { weapon: 'ranged' }, effects: [{ type: 'no-range-penalty' }] },
    { id: 'precision-killer', talent: 'Precision Killer', source: 'PG 130 CB', mode: 'auto', when: { actions: ['Called Shot'] }, effects: [{ type: 'free-called-shot' }] },
    { id: 'weapon-tech', talent: 'Weapon-Tech', source: 'PG 133 CB', mode: 'option', tick: 'weapon-tech', label: 'Weapon-Tech: +Intelligence Bonus damage and penetration (once per encounter, until the end of the round: the system does not count it)', when: { weaponTypes: ['Melta', 'Plasma', 'Power', 'Exotic'] }, effects: [{ type: 'damage', stat: 'intelligence', mult: 1 }, { type: 'penetration', stat: 'intelligence', mult: 1 }] },
    { id: 'killing-strike', talent: 'Killing Strike', source: 'PG 129 CB', mode: 'option', tick: 'killing-strike', label: 'Killing Strike: the melee attack cannot be avoided (1 Fate Point)', when: { weapon: 'melee' }, effects: [{ type: 'unavoidable' }], fate: 'declare' },
    { id: 'one-on-one', talent: 'One-on-One', source: 'PG 61 EB', mode: 'option', tick: 'one-on-one', label: 'Fighting a single enemy in melee: extra degrees of success = half the Weapon Skill Bonus (rounded down)', when: { weapon: 'melee' }, effects: [{ type: 'degrees', stat: 'weaponSkill', half: 'down' }] },
    { id: 'double-team', talent: 'Double Team', source: 'GRW 126', mode: 'option', tick: 'double-team', label: 'Double Team: you outnumber the enemy (+10 Weapon Skill, on top of the normal outnumbering bonus)', when: { weapon: 'melee' }, effects: [{ type: 'attack', value: 10 }] },
    { id: 'double-team-ally', talent: 'Double Team', source: 'GRW 126', mode: 'option', tick: 'double-team-ally', label: 'Double Team: an ally who also has Double Team attacks the same enemy (+10 more, +20 in all)', when: { weapon: 'melee', requires: 'double-team' }, effects: [{ type: 'attack', value: 10 }] },
    { id: 'takedown', talent: 'Takedown', source: 'Core Rulebook', mode: 'option', tick: 'takedown', label: 'Takedown: the hit causes no wounds if damage is left after armour and Toughness Bonus; the target tests Toughness instead (stunned and prone on a failure)', when: { weapon: 'melee', actions: ['Standard Attack', 'Charge'] }, effects: [] },
    { id: 'inescapable-attack', talent: 'Inescapable Attack', source: 'PG 128 CB', mode: 'auto', spec: true, when: { actions: ['All Out Attack', 'Called Shot', 'Charge', 'Standard Attack', 'Stun'] }, effects: [{ type: 'evasion-penalty', perDegree: 10 }] },
];

const EMPTY = () => ({ attack: {}, damage: {}, penetration: {}, direct: {}, specials: [], degrees: 0, noRangePenalty: false, freeCalledShot: false, unavoidable: false, evasionPenaltyPerDegree: 0 });

function conditionMet(rule, ctx) {
    const w = rule.when ?? {};
    if (w.weapon === 'melee' && !ctx.weapon.isMelee) return false;
    if (w.weapon === 'ranged' && !ctx.weapon.isRanged) return false;
    if (w.weaponTypes && !w.weaponTypes.map(norm).includes(norm(ctx.weapon.type))) return false;
    if (w.actions && !w.actions.includes(ctx.action)) return false;
    return true;
}

/**
 * @param ctx { talents (parsed), weapon: { isMelee, isRanged, type }, action, target: { traits: Set } | null, bonuses: { stat: bonus }, selected: { tick: bool }, fate: number }
 * @returns {{ options, applied, effects, fate: { declare: [], onSuccess: [] } }}
 */
export function evaluateTalentRules(ctx) {
    const options = [];
    const applied = [];
    const effects = EMPTY();
    const fate = { declare: [], onSuccess: [] };
    const ticks = new Map(); // tick -> { checked, auto }
    const selected = ctx.selected ?? {};
    const targetTraits = ctx.target?.traits ?? new Set();

    // "Target is a Daemon": certain when the target has the Daemonic trait, otherwise a tick (shared by Daemonhunter and Instrument of His Will)
    if (hasTalent(ctx.talents, 'Daemonhunter') || hasTalent(ctx.talents, 'Instrument of His Will')) {
        const auto = targetTraits.has('daemonic');
        const checked = auto || !!selected['daemon-target'];
        ticks.set('daemon-target', { checked, auto });
        options.push({ tick: 'daemon-target', label: 'Target is a Daemon', name: 'Target is a Daemon', tip: 'Daemonhunter / Instrument of His Will', talent: 'Daemonhunter / Instrument of His Will', source: 'PG 60 / 61 EB', checked, auto, fate: null, disabled: '' });
    }
    // Hatred: a group that fits what is known about the target is ticked by itself (rules/hatred.mjs); otherwise the box stays manual
    if (ctx.target?.labels?.length) {
        for (const group of specsOf(ctx.talents, 'Hatred')) if (hatredMatches(group, ctx.target.labels)) ticks.set(`hatred-group:${group}`, { checked: true, auto: true });
    }
    const tickOf = (rule, group = '') => `${rule.tick ?? rule.id}${group ? `:${group}` : ''}`;
    const isChecked = (tick) => ticks.get(tick)?.checked ?? !!selected[tick];

    for (const rule of TALENT_RULES) {
        if (!hasTalent(ctx.talents, rule.talent) || !conditionMet(rule, ctx)) continue;
        // Combat Master (target): no outnumbering bonus against it, and Double Team adds none either (GRW 124)
        if (ctx.targetCombatMaster && rule.talent === 'Double Team') continue;
        // the specialisation has to fit the weapon (Inescapable Attack (Melee) / (Ranged)); a talent without it does not apply
        if (rule.spec) {
            const specs = specsOf(ctx.talents, rule.talent);
            const need = ctx.weapon.isMelee ? 'melee' : 'ranged';
            if (!specs.includes(need)) continue;
        }
        const groups = rule.tick === 'hatred-group' ? (specsOf(ctx.talents, 'Hatred').length ? specsOf(ctx.talents, 'Hatred') : ['']) : [''];
        for (const group of groups) {
            const tick = tickOf(rule, group);
            if (rule.when?.requires && !isChecked(rule.when.requires)) continue;
            if (rule.mode === 'option') {
                const state = ticks.get(tick);
                const auto = !!state?.auto;
                const checked = state ? state.checked : !!selected[tick];
                const cost = rule.fate && ctx.fate < 1 ? 'no Fate Point left' : '';
                if (!options.some((o) => o.tick === tick)) options.push({ tick, label: group ? `${rule.label} (${group})` : rule.label, name: group ? `${rule.talent} (${group})` : rule.talent, tip: group ? `${rule.label} (${group})` : rule.label, talent: rule.talent, source: rule.source, checked: checked && !cost, auto, fate: rule.fate ?? null, disabled: cost });
                if (!(checked && !cost)) continue;
            }
            applied.push({ id: rule.id, talent: rule.talent, group, source: rule.source });
            const label = group ? `${rule.talent} (${group})` : rule.talent;
            for (const e of rule.effects) {
                const bonus = e.stat ? Number(ctx.bonuses?.[e.stat]) || 0 : 0;
                if (e.type === 'attack') effects.attack[label] = (effects.attack[label] ?? 0) + e.value;
                else if (e.type === 'damage') effects.damage[label] = (effects.damage[label] ?? 0) + bonus * (e.mult ?? 1);
                else if (e.type === 'penetration') effects.penetration[label] = (effects.penetration[label] ?? 0) + bonus * (e.mult ?? 1);
                else if (e.type === 'direct-damage') effects.direct[label] = (effects.direct[label] ?? 0) + bonus * (e.mult ?? 1);
                else if (e.type === 'special') effects.specials.push({ name: e.name, level: e.level, from: label });
                else if (e.type === 'degrees') effects.degrees += Math.floor(bonus / 2);
                else if (e.type === 'no-range-penalty') effects.noRangePenalty = true;
                else if (e.type === 'free-called-shot') effects.freeCalledShot = true;
                else if (e.type === 'unavoidable') effects.unavoidable = true;
                else if (e.type === 'evasion-penalty') effects.evasionPenaltyPerDegree = Math.max(effects.evasionPenaltyPerDegree, e.perDegree);
            }
            if (rule.fate === 'declare') fate.declare.push({ tick, id: rule.id, label: rule.talent });
            if (rule.fate === 'on-success') fate.onSuccess.push({ tick, id: rule.id, label: rule.talent });
        }
    }
    return { options, applied, effects, fate };
}

/** The evasion penalty of an attack with Inescapable Attack: 10 per degree of success of a SUCCESSFUL attack, else 0 */
export const evasionPenalty = ({ perDegree, success, degrees }) => (success && perDegree > 0 ? perDegree * Math.max(0, Math.floor(Number(degrees) || 0)) : 0);

/**
 * The Fate Points of the chosen talents: 'declare' uses are spent when the attack is made (hit or miss), 'on-success' uses only after a successful
 * attack. One Fate Point per chosen use; the request id (the attack and the use) makes a repeated call spend nothing more.
 * @param spend async ({ label, requestId }) => { ok, cost, reason }  (Acolyte#spendFate)
 * @returns {Promise<{ use, result }[]>}
 */
export async function spendTalentFate({ plan, success, spend, prefix }) {
    if (!plan) return [];
    const uses = [...plan.fate.declare, ...(success ? plan.fate.onSuccess : [])];
    const out = [];
    for (const use of uses) out.push({ use, result: await spend({ label: use.label, requestId: `${prefix}:${use.id}` }) });
    return out;
}
