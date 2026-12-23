/**
 * Evaluation of the Perils of the Warp table (pure). For every result the plan says what the psyker's OWN consequence is; the plan is run with injected
 * `roll` / `test` functions, so it is testable without Foundry. It produces text lines for the card and ACTIONS for the runner:
 *   { kind: 'condition', id: 'stunned'|'unconscious', rounds }   (a condition of the psyker for n rounds)
 *   { kind: 'damage', amount, damageType, penetration, ignoreArmour, direct }   (a hit on the psyker; `direct` ignores armour AND Toughness Bonus)
 *   { kind: 'corruption', amount }   (corruption points)
 *   { kind: 'destroy' }              (Annihilation)
 * Everything that concerns other creatures, a daemon, the GM's ground or a characteristic damage (the sheet has no field for it) is only REPORTED with the
 * rolled numbers: no value is invented, nothing is applied to anybody else.
 */
import { parseResult } from './warp-tables.mjs';

const stun = { kind: 'condition', id: 'stunned', dice: '1d5' };
const d = (label, dice) => ({ kind: 'roll', label, dice });
const note = (text) => ({ kind: 'note', text });

export const PLANS = Object.freeze({
    'the gibbering': [{ kind: 'test', char: 'willpower', mod: 0, label: 'Willpower +0', fail: [stun] }],
    'warp burn': [{ kind: 'damage', dice: '2d5', damageType: 'Energy', direct: true, label: 'ignoring Toughness Bonus and Armour' }, stun],
    'psychic concussion': [{ kind: 'condition', id: 'unconscious', dice: '1d5' }, d('Area (metres)', '3d10'), note('Everyone in the area: Willpower +10 or Stunned for one Round (the test button of the card).')],
    'psy blast': [d('Thrown (metres)', '3d10'), note('The fall: Falling Damage (core rulebook p. 267), the GM applies it.')],
    'soul sear': [{ kind: 'corruption', dice: '2d5' }, note('No psychic powers for the next hour.')],
    'locked in': [note('The psyker is catatonic (counts as helpless). Every Round a Full Action: Willpower -10; a success frees the mind.')],
    'chronological incontinence': [d('Gone for (Rounds)', '1d10'), { kind: 'corruption', dice: '1d5' }, note('One point of permanent Toughness and Intelligence damage: book it on the sheet (characteristic damage).')],
    'psychic mirror': [note('The power targets the psyker; if it is beneficial: 1d10+5 Energy Damage ignoring Armour instead. The GM resolves it.'), d('Damage if beneficial', '1d10+5')],
    'warp whispers': [d('Area (metres)', '4d10'), { kind: 'test', char: 'willpower', mod: -20, label: 'Willpower -20', fail: [{ kind: 'corruption', dice: '1d5', damageLabel: 'Willpower damage (equal)' }] }, d('Willpower damage (always)', '1d5+5'), note('Everyone else in the area: Willpower -20 or 1d5 Corruption and equal Willpower damage (test button of the card).')],
    'vice versa': [d('Swapped for (rounds)', '1d10'), d('Intelligence damage for both', '1d5'), note('The swap partner (random being within 50 m) and the branch without a creature (catatonic 1d5 rounds, 1d10 Willpower and Intelligence damage, 1d10 Corruption) are the GM\'s.')],
    'dark summoning': [{ kind: 'roll', label: 'Bloodletter stays (Rounds, 1d5 + Toughness Bonus)', dice: '1d5', plusToughnessBonus: true }, d('Appears (metres)', '3d10'), note('The psyker\'s turn ends at once; the Bloodletter (adversaries) attacks only the psyker. The GM places it.')],
    'rending the veil': [d('Area (metres)', '1d100'), d('Lasts (Rounds)', '1d5'), note('Everyone with an Intelligence characteristic: Fear (2); the psyker: Fear (4).')],
    'blood rain': [d('Area (metres)', '5d10'), d('Lasts (Rounds)', '1d5'), { kind: 'corruption', dice: '1d5+1' }, note('Everyone in the area: Strength +0 or knocked down. Powers used there invoke Perils of the Warp as well.')],
    'cataclysmic blast': [{ kind: 'damage', dice: '1d10', damageType: 'Energy', penetration: 5, label: 'the psyker, no Dodge, no Field Save' }, d('Area (metres)', '1d10'), d('No powers for (hours)', '1d5'), note('Everybody else in the area takes the same kind of hit (rolled for each by the GM); the psyker\'s clothing and gear are destroyed.')],
    'mass possession': [d('Area (metres)', '1d100'), d('Possession lasts (Rounds)', '2d10'), note('Everyone in the area resists a possession attack of a random Lesser Daemon (GM).')],
    'reality quake': [d('Area (metres)', '3d10'), { kind: 'damage', dice: '2d10', damageType: 'Rending', ignoreArmour: true, label: 'the psyker, no Dodge' }, note('Warded objects, daemons and untouchables halve the damage; everybody else in the area: the GM.')],
    'grand possession': [d('Toughness damage', '2d10'), note('A Bloodletter (+20 on all Characteristics, Fear 4) attempts to possess the psyker. Whatever happens, the psyker adds +10 to all rolls on the Psychic Phenomena and Perils tables from now on: write it down.')],
    annihilation: [{ kind: 'daemonChance' }, { kind: 'destroy' }],
});

/** Plan of a table result (the title of the text) */
export const planFor = (text) => PLANS[parseResult(text).title.toLowerCase()] ?? null;

const plain = (n) => (n === 1 ? '1' : String(n));

/**
 * @param plan the steps
 * @param io { roll(dice) -> number, test(char, mod) -> {success, total, target} (both may be async), toughnessBonus, willpower }
 * @returns {{lines: string[], actions: object[]}}
 */
export async function evaluate(plan, io) {
    const lines = [];
    const actions = [];
    const run = async (steps) => {
        for (const s of steps) {
            switch (s.kind) {
                case 'test': {
                    const t = await io.test(s.char, s.mod);
                    lines.push(`${s.label}: ${t.total} vs ${t.target} – ${t.success ? 'passed' : 'failed'}`);
                    if (!t.success) await run(s.fail ?? []);
                    break;
                }
                case 'condition': {
                    const rounds = s.rounds ?? (await io.roll(s.dice));
                    actions.push({ kind: 'condition', id: s.id, rounds });
                    lines.push(`${s.id === 'stunned' ? 'Stunned' : 'Unconscious'} for ${plain(rounds)} Round${rounds === 1 ? '' : 's'}`);
                    break;
                }
                case 'damage': {
                    const amount = await io.roll(s.dice);
                    actions.push({ kind: 'damage', amount, damageType: s.damageType, penetration: s.penetration ?? 0, ignoreArmour: !!s.ignoreArmour, direct: !!s.direct });
                    lines.push(`${amount} ${s.damageType} Damage${s.label ? ` (${s.label})` : ''}`);
                    break;
                }
                case 'corruption': {
                    const amount = await io.roll(s.dice);
                    actions.push({ kind: 'corruption', amount });
                    lines.push(`${amount} Corruption Point${amount === 1 ? '' : 's'}${s.damageLabel ? `; ${s.damageLabel}: ${amount}` : ''}`);
                    break;
                }
                case 'roll': {
                    const n = (await io.roll(s.dice)) + (s.plusToughnessBonus ? Number(io.toughnessBonus) || 0 : 0);
                    lines.push(`${s.label}: ${n} (${s.dice}${s.plusToughnessBonus ? ` + TB ${Number(io.toughnessBonus) || 0}` : ''})`);
                    break;
                }
                case 'daemonChance': {
                    const r = await io.roll('1d100');
                    const wp = Number(io.willpower) || 0;
                    lines.push(`A daemon appears in place of the psyker: d100 ${r} vs Willpower ${wp} – ${r <= wp ? 'yes, the GM chooses the daemon' : 'no'}`);
                    break;
                }
                case 'destroy':
                    actions.push({ kind: 'destroy' });
                    lines.push('The psyker is irrevocably destroyed (no Fate Point helps).');
                    break;
                case 'note':
                    lines.push(s.text);
                    break;
                default:
            }
        }
    };
    await run(plan ?? []);
    return { lines, actions };
}
