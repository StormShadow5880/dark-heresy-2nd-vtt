/** The groups Hatred can be bought for (a list, not free text: the automatic tick of the attack dialog needs names it can recognise) */
export const HATRED_GROUPS = ['Daemons', 'Heretics', 'Mutants', 'Psykers', 'Xenos', 'Orks', 'Eldar', 'Dark Eldar', 'Tau', 'Necrons', 'Tyranids', 'Chaos Space Marines', 'Criminals', 'Rebels'];

const norm = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** The options of the group field of an NPC: the list, plus a value that is not in it (kept, so nothing is lost) */
export function hatredGroupOptions(current = '') {
    const cur = String(current ?? '').trim();
    const list = cur && !HATRED_GROUPS.some((g) => norm(g) === norm(cur)) ? [...HATRED_GROUPS, cur] : HATRED_GROUPS;
    return list.map((value) => ({ value, selected: !!cur && norm(value) === norm(cur) }));
}

/**
 * Hatred (GRW 128): +10 Weapon Skill in melee against the chosen group. An NPC carries its group (system.hatredGroup, chosen from the same list);
 * the bonus is ticked by itself when the group of the target is EXACTLY the group of the talent. Nothing is guessed from names or traits.
 * A target without a group (player characters, NPCs not filled in) leaves the box manual.
 */
export const hatredMatches = (group, targetGroup) => !!norm(group) && norm(group) === norm(targetGroup);
