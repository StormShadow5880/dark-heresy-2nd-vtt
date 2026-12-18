import { tr } from '../i18n.mjs';
/**
 * The hidden state of the system, in one list. Every flag the system writes to a document (actor, combatant, item, active effect)
 * is named here with what it is for and whether it may be reset without losing anything that cannot be rebuilt. Pure functions.
 * The GM can see and reset them in the sheet ("Module state" button of the dossier header).
 */
export const STATE_FLAGS = [
    // character
    { key: 'xpLog', on: 'actor', label: 'Experience log', resettable: false, note: 'The record of all XP awards and purchases. Cannot be rebuilt.' },
    { key: 'creator', on: 'actor', label: 'Creation record', resettable: false, note: 'How the character was made (aptitudes, open rules). Cannot be rebuilt.' },
    { key: 'eliteAdvances', on: 'actor', label: 'Elite Advances', resettable: false, note: 'The Elite Advances bought after the creation (who approved, when, the choice). Cannot be rebuilt.' },
    { key: 'eliteRequests', on: 'actor', label: 'Elite Advance requests', resettable: false, note: 'Requests for Elite Advances with their status and the stored corruption roll. Cannot be rebuilt.' },
    { key: 'originUnlocked', on: 'actor', label: 'Origin unlocked', resettable: true, note: 'The GM lifted the lock of home world, background and role.' },
    { key: 'favoriteSkills', on: 'actor', label: 'Favourite skills', resettable: true, note: 'The key skills of the overview.' },
    // time based
    { key: 'healingTimers', on: 'actor', label: 'Healing timers', resettable: true, note: 'Endurance and Invigourate recovery limits (world time). Older First Aid timestamps are ignored.' },
    { key: 'healingAttempts', on: 'actor', label: 'Healing attempts', resettable: true, note: 'First Aid and Seal Wounds: the long rest in which this character was last treated, by whom and with what result. Reset it to allow another try.' },
    { key: 'fatigueTimer', on: 'actor', label: 'Unconscious timer', resettable: true, note: 'The unconscious time of fatigue (world time). Reset it if the character is awake.' },
    // relations
    { key: 'patronId', on: 'actor', label: 'Patron', resettable: true, note: 'The assigned patron actor.' },
    { key: 'relations', on: 'actor', label: 'Relationships', resettable: false, note: 'Contacts and faction relations. Cannot be rebuilt.' },
    // combat
    { key: 'actionAccount', on: 'combatant', label: 'Action account', resettable: true, note: 'Actions spent in the current turn.' },
    { key: 'reactionState', on: 'combatant', label: 'Reaction', resettable: true, note: 'Reaction used in the current round.' },
    { key: 'feint', on: 'combatant', label: 'Prepared Feint', resettable: true, note: 'A won Feint (target, round, turn): the next melee Standard Attack against that target this turn cannot be Evaded (optional melee rules).' },
    { key: 'defensiveStance', on: 'combatant', label: 'Defensive Stance', resettable: true, note: 'The round in which Defensive Stance was taken (optional melee rules: shown on attack cards).' },
    { key: 'sustainTurn', on: 'combatant', label: 'Sustained powers answered', resettable: true, note: 'The question about sustained powers was answered in this turn.' },
    { key: 'weaponState', on: 'item', get label() { return tr('DH2.WeaponTrouble.Flag.Label'); }, resettable: true, get note() { return tr('DH2.WeaponTrouble.Flag.Note'); } },
    // psychic powers
    { key: 'sustainedActive', on: 'item', label: 'Sustained (power)', resettable: true, note: 'The power counts as sustained. Reset together with the sustained count of the psyker.' },
    { key: 'market', on: 'actor', label: 'Manufactorum authorisations', resettable: false, note: 'The authorisation keys a GM gave this character for the Manufactorum (market.authorizations). Without them goods that need an authorisation cannot be bought.' },
    { key: 'solarLog', on: 'actor', label: 'Solar bookings', resettable: false, note: 'The last bookings of the Solar account (with their ids, so nothing is booked twice). The balance itself is system.solar.' },
    { key: 'transferIds', on: 'actor', label: 'Item transfer ids', resettable: true, note: 'Ids of the last item transfers this character gave, so a repeated request does not move the pieces twice.' },
    { key: 'condition', on: 'effect', label: 'Condition', resettable: false, note: 'Which condition this Active Effect is (Burning, Bleeding, Stunned, Unconscious), its source and how it ends.' },
    { key: 'conditionClaims', on: 'combat', label: 'Condition duties done', resettable: true, note: 'Which turn start duties (bleeding, burning, stun) and tries were done in which round, so that nothing happens twice.' },
    { key: 'tacticaPlans', on: 'combat', label: 'Tactica Imperialis plans', resettable: true, note: 'The encounter plans (GM only) whose tokens were added to this combat; the tracker row of the GM reads them. The plans themselves stay in the GM journal.' },
    { key: 'tacticaSource', on: 'actor', label: 'Tactica Imperialis source', resettable: true, note: 'The compendium actor this world actor was imported from by Tactica Imperialis, so it is imported only once.' },
    { key: 'looted', on: 'token', label: 'Looted (treasure board)', resettable: true, note: 'The treasure board this token was added to, so the GM is warned before it is looted twice.' },
    { key: 'lootLine', on: 'item', label: 'Loot origin', resettable: true, note: 'The treasure board line this item was handed over from, so a repeated close of the board never gives it twice.' },
    { key: 'psyEffect', on: 'effect', label: 'Psychic effect', resettable: false, note: 'Marks the Active Effect of a sustained power.' },
];

const byKey = new Map(STATE_FLAGS.map((f) => [f.key, f]));

/**
 * Describes the flags of one document for the overview: [{ key, label, note, resettable, known, value }]. `flags` is the object
 * under the system scope (document.flags[system id]). Keys the system does not know are listed as "unknown" (not resettable here).
 */
export function describeFlags(flags, on) {
    return Object.entries(flags ?? {})
        .map(([key, value]) => {
            const def = byKey.get(key);
            if (def && def.on !== on) return null;
            return { key, label: def?.label ?? key, note: def?.note ?? 'Not a flag of the current system version.', resettable: !!def?.resettable, known: !!def, value };
        })
        .filter(Boolean)
        .sort((a, b) => a.label.localeCompare(b.label));
}

export const valueText = (value) => {
    const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
    return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};
