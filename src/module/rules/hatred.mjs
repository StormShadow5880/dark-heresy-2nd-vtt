/**
 * Hatred (GRW 128): +10 Weapon Skill in melee against the chosen group. The group is free text ("Mutants", "Daemons"), so the system can only
 * recognise it by what it knows about the target: its name, its traits (Daemonic ...) and the text fields of its bio. A match ticks the box by itself
 * (and it cannot be switched off); without a match the box stays a manual tick (the player knows that the man is a heretic).
 */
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
    return labels.map(norm).filter(Boolean).some((l) => {
        const tokens = l.split(' ').map(stem);
        return words.every((w) => tokens.some((t) => t === w || (w.length >= 5 && t.startsWith(w)) || (t.length >= 5 && w.startsWith(t))));
    });
}
