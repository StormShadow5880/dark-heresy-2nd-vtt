/**
 * Random loot per enemy type (pure). The tables themselves are RollTables of the compendium "Loot tables" (scripts/loot/gen.mjs);
 * every result carries `flags.dark-heresy-2nd.loot`: { kind: 'none' } | { kind: 'money', formula } | { kind: 'item', pack, name, qty }.
 * HOUSE RULE: the rulebook has no loot tables. Number of rolls and rank bonus per role and the type of an NPC are proposals the GM can override.
 */
import { normalizeRole } from '../../tactica/encounter.mjs';

export const LOOT_TYPES = Object.freeze(['human', 'soldier', 'gang', 'noble', 'adept', 'mutant', 'cultist', 'daemon', 'machine', 'xenos', 'beast']);
/** Rolls per enemy by role (proposal); an NPC without role rolls once */
export const ROLLS_BY_ROLE = Object.freeze({ troop: 1, elite: 2, master: 3 });

export const rollsFor = (role) => ROLLS_BY_ROLE[normalizeRole(role)] ?? 1;

/** Added to every d100 of the role (at most 100): the tables run from "nothing" to the rarest item, so higher ranks find more and better things */
export const RANK_BONUS = Object.freeze({ troop: 0, elite: 5, master: 10 });
export const bonusFor = (role) => RANK_BONUS[normalizeRole(role)] ?? 0;

/** Trait names without their value: "Daemonic (3)" is "daemonic" */
const plain = (x) => String(x?.name ?? x).toLowerCase().replace(/\s*\(.*\)\s*$/, '').trim();
const has = (names, n) => (names ?? []).some((x) => plain(x) === n);
const hasPart = (names, n) => (names ?? []).some((x) => plain(x).includes(n));

/** Suggested types from traits and faction (the GM overrides it on the NPC) */
export function suggestTypes({ traits = [], faction = '', subfaction = '' } = {}) {
    const f = `${faction} ${subfaction}`.toLowerCase();
    const out = [];
    if (has(traits, 'daemonic')) out.push('daemon');
    if (has(traits, 'machine')) out.push('machine');
    if (/\b(xenos|eldar|aeldari|ork|orks|tau|t'au|tyranid|necron|kroot)\b/.test(f)) out.push('xenos');
    if (/cult|chaos|heretic|traitor|renegade/.test(f)) out.push('cultist');
    if (!out.length) {
        if (/mutant|abhuman|outcast|beastman/.test(f)) out.push('mutant');
        else if (/guard|militarum|arbites|enforcer|\bpdf\b|\barmy\b|soldier|trooper|sentinel/.test(f)) out.push('soldier');
        else if (/gang|ganger|criminal|scum|smuggler|outlaw|underhive|bandit|pirate/.test(f)) out.push('gang');
        else if (/noble|aristocrat|governor|official|merchant|rogue trader|magistrate/.test(f)) out.push('noble');
        else if (/mechanicus|administratum|adept|ecclesiarchy|priest|scribe|clerk/.test(f)) out.push('adept');
    }
    if (!out.length && (has(traits, 'bestial') || has(traits, 'quadruped') || hasPart(traits, 'natural weapons'))) out.push('beast');
    return out.length ? out : ['human'];
}

/** Chosen types of the NPC (valid ones only), else the suggestion */
export function typesOf(stored, hints) {
    const chosen = (Array.isArray(stored) ? stored : []).filter((t) => LOOT_TYPES.includes(t));
    return chosen.length ? chosen : suggestTypes(hints);
}

/** "3", "1d10", "2d10*10", "1d5": a whole number >= 0; `die(n)` gives a roll 1..n */
export function evalFormula(formula, die) {
    const m = /^\s*(?:(\d+)d(\d+)|(\d+))\s*(?:\*\s*(\d+))?\s*$/.exec(String(formula ?? ''));
    if (!m) return 0;
    const mult = m[4] ? Number(m[4]) : 1;
    if (m[3] !== undefined) return Number(m[3]) * mult;
    let sum = 0;
    for (let i = 0; i < Number(m[1]); i++) sum += die(Number(m[2]));
    return sum * mult;
}

/** The loot of a result of the table for a d100 roll */
export function pick(entries, roll) {
    return entries.find((e) => roll >= e.range[0] && roll <= e.range[1])?.loot ?? { kind: 'none' };
}

/**
 * Loot of one enemy: for every chosen type `rollsFor(role)` rolls. `tables`: { type: [{ range: [from, to], loot }] }.
 * @returns {{ items: {pack, name, qty}[], money: number, rolls: number }}
 */
export function rollLoot({ types, role, tables, die }) {
    const items = [];
    let money = 0;
    let rolls = 0;
    for (const type of types) {
        const entries = tables[type];
        if (!entries) continue;
        for (let i = 0; i < rollsFor(role); i++) {
            rolls += 1;
            const loot = pick(entries, Math.min(100, die(100) + bonusFor(role)));
            if (loot.kind === 'money') money += evalFormula(loot.formula, die);
            else if (loot.kind === 'item') {
                const qty = Math.max(1, evalFormula(loot.qty, die));
                const same = items.find((x) => x.pack === loot.pack && x.name === loot.name);
                if (same) same.qty += qty;
                else items.push({ pack: loot.pack, name: loot.name, qty });
            }
        }
    }
    return { items, money, rolls };
}
