/**
 * Hatred (GRW 128): +10 Weapon Skill in melee against the chosen group. The group is free text ("Mutants", "Daemons"), so the system can only
 * recognise it by what it knows about the target: its name, its traits (Daemonic ...) and the text fields of its bio. A match ticks the box by itself
 * (and it cannot be switched off); without a match the box stays a manual tick (the player knows that the man is a heretic).
 */
/** The groups Hatred can be bought for (a list, not free text: the automatic tick of the attack dialog needs names it can recognise) */
export const HATRED_GROUPS = ['Daemons', 'Heretics', 'Mutants', 'Psykers', 'Xenos', 'Orks', 'Eldar', 'Dark Eldar', 'Tau', 'Necrons', 'Tyranids', 'Chaos Space Marines', 'Criminals', 'Rebels'];

/** Other words by which the target shows that it belongs to a group (names, traits, bio texts) */
const ALIASES = {
    daemons: ['daemon', 'daemonic', 'daemonhost', 'bloodletter', 'horror', 'plaguebearer', 'daemonette'],
    heretics: ['heretic', 'cultist', 'renegade', 'traitor', 'apostate', 'chaos', 'sorcerer'],
    mutants: ['mutant', 'mutated', 'abhuman'],
    psykers: ['psyker', 'psychic', 'witch', 'telepath', 'sorcerer', 'sanctioned'],
    xenos: ['xenos', 'ork', 'eldar', 'tau', 'necron', 'tyranid', 'kroot', 'genestealer', 'hormagaunt', 'termagant'],
    orks: ['ork', 'orks', 'grot', 'nob', 'boy'],
    tyranids: ['tyranid', 'genestealer', 'hormagaunt', 'termagant', 'gaunt'],
    criminals: ['criminal', 'gangster', 'ganger', 'thug', 'smuggler', 'outlaw', 'bandit'],
    rebels: ['rebel', 'insurgent', 'mutineer', 'seditionist'],
};

const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** "Mutants" -> "mutant", "Daemons" -> "daemon", "Heretics" -> "heretic" (a plural s is dropped, short words stay) */
const stem = (w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w);

/**
 * @param group  the Hatred specialisation
 * @param labels what is known about the target: strings (name, trait names, bio fields)
 */
export function hatredMatches(group, labels = []) {
    const words = norm(group).split(' ').filter(Boolean).map(stem);
    if (!words.length) return false;
    const alias = ALIASES[norm(group)];
    if (alias && labels.map(norm).some((l) => l.split(' ').some((t) => alias.includes(t) || alias.includes(stem(t))))) return true;
    return labels.map(norm).filter(Boolean).some((l) => {
        const tokens = l.split(' ').map(stem);
        return words.every((w) => tokens.some((t) => t === w || (w.length >= 5 && t.startsWith(w)) || (t.length >= 5 && w.startsWith(t))));
    });
}
