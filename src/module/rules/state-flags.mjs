import { tr } from '../i18n.mjs';
/**
 * The hidden state of the system, in one list. Every flag the system writes to a document (actor, combatant, item, active effect)
 * is named here with what it is for and whether it may be reset without losing anything that cannot be rebuilt. Pure functions.
 * The GM can see and reset them in the sheet ("Module state" button of the dossier header).
 */
export const STATE_FLAGS = [
    // character
    { key: 'ticketOutbox', on: 'actor', label: 'Waiting ticket entries', resettable: false, note: 'Tickets and comments written while no GM was online; they reach the tickets when a GM arrives.' },
    { key: 'ticketReceipts', on: 'actor', label: 'Ticket receipts', resettable: true, note: 'Whether the waiting ticket entries were taken in or refused; shown to the player once.' },
    { key: 'marketOrders', on: 'actor', label: 'Market orders', resettable: false, note: 'The unbinding orders of the player (Manufactorum). A request only: price, rights and status are decided by the GM again.' },
    { key: 'marketOrderStatus', on: 'actor', label: 'Market order status', resettable: true, note: 'The status of the orders as the GM set it (a mirror for the player; the authoritative record is in the GM journal).' },
    { key: 'backpackMigrated', on: 'actor', label: 'Backpack migrated', resettable: true, note: 'The old backpack switches were turned into a container item once. Reset it only to run the migration again (it creates nothing when a container exists).' },
    { key: 'bracedWeapon', on: 'actor', label: 'Braced weapon', resettable: true, note: 'The id of the Heavy weapon the character braced (Brace Heavy Weapon). Moving or putting the weapon away ends it; resetting it only means the weapon counts as not braced.' },
    { key: 'xpLog', on: 'actor', label: 'Experience log', resettable: false, note: 'The record of all XP awards and purchases. Cannot be rebuilt.' },
    { key: 'creator', on: 'actor', label: 'Creation record', resettable: false, note: 'How the character was made (aptitudes, open rules). Cannot be rebuilt.' },
    { key: 'eliteAdvances', on: 'actor', label: 'Elite Advances', resettable: false, note: 'The Elite Advances bought after the creation (who approved, when, the choice). Cannot be rebuilt.' },
    { key: 'eliteRequests', on: 'actor', label: 'Elite Advance requests', resettable: false, note: 'Requests for Elite Advances with their status and the stored corruption roll. Cannot be rebuilt.' },
    { key: 'originUnlocked', on: 'actor', label: 'Origin unlocked', resettable: true, note: 'The GM lifted the lock of home world, background and role.' },
    { key: 'favoriteSkills', on: 'actor', label: 'Favourite skills', resettable: true, note: 'The key skills of the overview.' },
    { key: 'assassinStrike', on: 'actor', label: 'Assassin Strike used', resettable: true, note: 'The combat and round in which the character used Assassin Strike (once per round).' },
    { key: 'cluesFromTheCrowds', on: 'actor', label: 'Clues from the Crowds used', resettable: true, note: 'The world time of the last re-roll of Clues from the Crowds (once per day). Reset it to allow another.' },
    { key: 'ambassadorImperialis', on: 'actor', label: 'Ambassador Imperialis used', resettable: true, note: 'The once per encounter re-roll of Ambassador Imperialis was used. Reset it at the start of a new encounter.' },
    { key: 'drugState', on: 'actor', label: 'Drug doses and dependencies', resettable: false, note: 'The doses of the last seven days (per drug, for the 24-hour and seven-day rules), lock after a failed excess test, and the dependencies with their withdrawal. Resetting it forgives all of it.' },
    { key: 'drugId', on: 'item', label: 'Drug id', resettable: true, note: 'Optional: names the drug an item counts as (one dose counter for all versions of a drug). Without it the name decides.' },
    { key: 'loadedIn', on: 'item', label: 'Drug loaded in an Inhaler/Injector', resettable: true, note: 'The id of the Inhaler/Injector a drug sits in (using it then takes a Half Action). Resetting only takes the drug out again.' },
    { key: 'drug', on: 'effect', label: 'Drug effect', resettable: true, note: 'The timed effect of a used drug (name, rolled duration). Deleting the effect only ends the marker; effects applied by hand stay.' },
    { key: 'banishment', on: 'actor', label: 'Rites of Banishment', resettable: true, note: 'The litanies are spoken: Daemons within the radius get -10 on Willpower tests until the beginning of the next turn of the speaker (it ends by itself). Reset it to end the effect.' },
    { key: 'warpInstability', on: 'actor', label: 'Warp Instability watch', resettable: true, note: 'The creature took damage: its next turn is watched, at the end of it the GM is asked whether it dealt damage or Insanity. Reset it to cancel the watch.' },
    { key: 'corruptionTrack', on: 'actor', label: 'Corruption Track', resettable: false, note: 'The highest Corruption reached, the open Malignancy and Mutation tests, the characteristics used against mutation. Resetting it loses the open tests and the used characteristics.' },
    { key: 'corruptionTrait', on: 'item', label: 'Trait from a Mutation', resettable: false, note: 'A trait that a Mutation made; it follows the Corruption Bonus and goes when the Mutation item is deleted.' },
    { key: 'corruptionEntry', on: 'item', label: 'Malignancy / Mutation entry', resettable: false, note: 'Which table entry the item came from, the rolls and the characteristic changes that were rolled once.' },
    { key: 'privateTables', on: 'journal', label: 'Private tables', resettable: false, note: 'The imported Tables 8-15 and 8-16 (GM only). Not part of the repository.' },
    { key: 'corruptionSource', on: 'effect', label: 'Corruption effect', resettable: false, note: 'The Active Effect of a Malignancy or Mutation (the id of its item).' },
    { key: 'pushTheLimit', on: 'actor', label: 'Push the Limit used', resettable: true, note: 'The combat and round in which Push the Limit was used (once per round). It ends by itself with the round.' },
    { key: 'shieldWall', on: 'actor', label: 'Shield Wall used', resettable: true, note: 'The combat and round in which the failed Parry was rolled again (once per round). It ends by itself with the round.' },
    { key: 'inspired', on: 'actor', label: 'Inspired (Command)', resettable: true, note: 'Inspire: +10 on the next skill or characteristic test, then it is used up. Reset it to take the bonus away.' },
    { key: 'fearShield', on: 'actor', label: 'Terrify protection', resettable: true, note: 'Sources of Fear this character ignores after a Terrify success, per combat. Ends with that combat; reset it to remove it.' },
    { key: 'flagellant', on: 'actor', label: 'Flagellant active', resettable: true, note: 'Until when (world time) and in which combat the +10 of Flagellant runs. It ends by itself; reset it to end it now.' },
    { key: 'subtlety', on: 'journal', label: 'Warband Subtlety', resettable: false, note: 'The value, the log and the finished operations of the warband\'s Subtlety, in a Journal Entry that only the GM owns. Cannot be rebuilt.' },
    { key: 'taintLog', on: 'actor', label: 'Corruption and Insanity log', resettable: false, note: 'Every gain and correction of Corruption and Insanity with its cause, the talents that changed it and the finished operations. Visible to the player. Cannot be rebuilt.' },
    { key: 'prosanguineLock', on: 'actor', label: 'Prosanguine lost', resettable: true, note: 'World time until which Prosanguine is lost after a roll of 96 or more.' },
    { key: 'neverDie', on: 'actor', label: 'Never Die active', resettable: true, note: 'The combat in which Never Die ignores the penalties of fatigue; it ends with that combat.' },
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
    { key: 'whirlwind', on: 'combatant', label: 'Whirlwind of Death', resettable: true, note: 'The enemies that may still be attacked without a new charge this turn.' },
    { key: 'soundConstitution', on: 'actor', label: 'Sound Constitution applied', resettable: true, note: 'How many purchases of Sound Constitution are already part of the maximum wounds.' },
    { key: 'armorMonger', on: 'actor', label: 'Armor-Monger', resettable: true, note: 'The extra armour points the player distributed and whether the armour was cared for today.' },
    { key: 'frenzy', on: 'actor', label: 'Frenzy', resettable: true, note: 'State of the frenzy (preparing / active round).' },
    { key: 'frenzyLockedUntil', on: 'actor', label: 'Frenzy lock', resettable: true, note: 'World time until which no new frenzy can be prepared.' },
    { key: 'warpLockSession', on: 'actor', label: 'Warp Lock session', resettable: true, note: 'The game session in which Warp Lock was used last.' },
    { key: 'warpLock', on: 'combatant', label: 'Warp Lock lock', resettable: true, note: 'Round in which Warp Lock locked Focus Power and sustaining until the next own turn.' },
    { key: 'killingStrike', on: 'combatant', label: 'Killing Strike', resettable: true, note: 'Round in which Killing Strike was declared (all own melee attacks of that round cannot be avoided).' },
    { key: 'feint', on: 'combatant', label: 'Prepared Feint', resettable: true, note: 'A won Feint (target, round, turn): the next melee Standard Attack against that target this turn cannot be Evaded (optional melee rules).' },
    { key: 'defensiveStance', on: 'combatant', label: 'Defensive Stance', resettable: true, note: 'The round in which Defensive Stance was taken (optional melee rules: shown on attack cards).' },
    { key: 'sustainTurn', on: 'combatant', label: 'Sustained powers answered', resettable: true, note: 'The question about sustained powers was answered in this turn.' },
    { key: 'weaponState', on: 'item', get label() { return tr('DH2.WeaponTrouble.Flag.Label'); }, resettable: true, get note() { return tr('DH2.WeaponTrouble.Flag.Note'); } },
    // equipment (Imperium Maledictum, pp. 143-151)
    { key: 'startItem', on: 'item', label: 'Starting item', resettable: true, note: 'The character creation gave this item at the start; shown as such in the GM player overview. Resetting only removes the mark.' },
    { key: 'device', on: 'item', label: 'Operating time', resettable: true, note: 'On/off, time used and reserve tanks of a lamp, rebreather, void suit, jammer, stummer or pict recorder (world time). Reset it to a full, switched-off device.' },
    { key: 'bond', on: 'item', label: 'Manacles bond', resettable: true, note: 'Whom the manacles hold (hands or feet), since when and the damage done to them. Reset frees the target.' },
    { key: 'collar', on: 'item', label: 'Explosive collar', resettable: true, note: 'Who wears the collar and which detonator belongs to it. Reset takes the collar off in the system.' },
    { key: 'detonator', on: 'item', label: 'Remote detonator', resettable: true, note: 'The collar the detonator belongs to and whether it was used (with the id of the death record).' },
    { key: 'uses', on: 'item', label: 'Uses left', resettable: true, note: 'Uses left of a Chirurgeon\'s Kit or Sacred Unguents. Reset gives all uses back.' },
    { key: 'unguent', on: 'item', label: 'Anointing', resettable: true, note: 'An object that carries the anointing (a repeat of its next failed test, until a day has passed).' },
    { key: 'tarot', on: 'actor', label: 'Tarot reading', resettable: true, note: 'The session in which this reader used the Emperor\'s Tarot. Reset allows another reading.' },
    { key: 'engaged', on: 'item', label: 'Mag boots engaged', resettable: true, note: 'The mag boots hold on a surface.' },
    { key: 'function', on: 'item', label: 'Servo-skull function', resettable: true, note: 'The one function chosen for a Monotask Servo-Skull.' },
    { key: 'screamer', on: 'item', label: 'Screamer', resettable: true, note: 'Armed or spent, the zone, the triggers and the degrees of the set-up. Reset disarms it.' },
    { key: 'heavyManual', on: 'item', label: 'Heavy value set by hand', resettable: true, note: 'The Heavy (X) values of this item were edited by hand (also an explicit 0): the update from the compendium leaves them alone.' },
    { key: 'modState', on: 'item', label: 'Weapon modification mode', resettable: true, note: 'Active / charges of an installed weapon modification (Tox Dispenser, Warpleech Canister). Reset switches it off and refills it.' },
    { key: 'rope', on: 'item', label: 'Rope equipment', resettable: true, note: 'The rigged harness (anchor and load) and the grapnel (anchor height, lifted loads, start time). Reset lets everything go.' },
    { key: 'phenomenaDone', on: 'message', label: 'Phenomena rolled', resettable: true, note: 'The psychic power card whose Psychic Phenomena were already rolled (the button is then disabled).' },
    { key: 'purityDone', on: 'message', label: 'Sanctic Purity answered', resettable: true, note: 'The Phenomena result card whose Sanctic Purity question was answered (the buttons are then disabled).' },
    { key: 'warpChosen', on: 'message', label: 'Phenomena result chosen', resettable: true, note: 'Favored by the Warp: the card whose two results were already chosen from (the buttons are then disabled).' },
    { key: 'xpRequest', on: 'message', label: 'EP request', resettable: false, note: 'An experience request of a player on a chat card (status open, approved or rejected). The EP themselves are in the experience log.' },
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
