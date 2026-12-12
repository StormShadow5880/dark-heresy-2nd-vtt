> **Retired.** The opposed melee mode is no longer played: melee follows Dark Heresy 2E, Dodge and Parry use the Reaction of the round (`melee-mode.mjs` always returns `dh2`, the world setting is hidden, a stored `opposed` value is ignored). The text below is kept as history; the code of the mode is not reached any more.

# Optional melee rules: Dark Maledictum – Opposed Melee

**A house rule of Dark Maledictum, inspired by the opposed melee test of Imperium Maledictum. It is not a takeover of the IM combat system:** DH2 values, dice, weapons and damage stay.
Setting **Melee Combat Rules** (world setting, only a GM can change it): *Dark Heresy 2E* (default for every old and new world, the existing behaviour) or *Dark Maledictum – Opposed Melee*.
Code: `rules/opposed-melee.mjs`, `resolveRow` / `usesReaction` / `newTargetEntry` in `rules/combat-resolution.mjs`, `actions/combat-resolution-manager.mjs`. Tests: `test/opposed-melee.test.mjs`.

## Flow (optional mode, melee attacks only) – Imperium-Maledictum-faithful comparison
In IM a melee attack can hit although the attacker failed his own test: what counts is who wins the comparison. This mode takes that over.
1. Target, melee weapon and action as before; the attacker rolls Weapon Skill. **The opposed test is always made, also when the attack test failed:** the card is created and the defender rolls **Parry or Dodge** (free, no Reaction; the card shows "attack test failed · 1 possible hit").
2. Both tests are compared by their **signed level**: the tens digit of the target number minus the tens digit of the roll (the IM success level; it is the same number as the DH2 degrees: degrees of success = level, degrees of failure = −level). Example: attack 51 vs 40 = −1, Dodge 83 vs 40 = −4.
3. **The higher level wins; on a tie the defender wins** (the tie rule of the opposed tests of the project, `checkForOpposed`). Two failed tests also have a winner: in the example the attacker wins by 3 and **hits** although his test failed; a Dodge at 0 or +1 would have avoided it.
4. The attacker wins → the attack hits; the defender wins → it is avoided. A successful attack against a failed defence wins as before.
5. **Take the Hit** (no defence): a successful attack stands, a failed attack misses (nothing to compare). After a failed attack Take the Hit is not offered while a defence is possible (only when every defence is locked or impossible, to close the row).
6. A hit goes to the normal **DH2 damage**; the difference of the levels is **not** added to the damage.
7. **No Reaction is used** by Parry / Dodge against a melee attack in this mode. All other reactions are unchanged. A character that has **given up its Reaction** (All Out Attack) **cannot evade**, also not for free (checked when the card is made and again when it is answered, without using anything).

**Decisions made here (project decisions, because IM success levels and DH2 degrees are not simply the same thing):**
- *Level:* `tens(target) − tens(roll)`; this is exactly the DH2 degrees of success / failure, so no conversion is invented. The rule degrees of DH2 (level + 1) are only used for the number of prevented hits.
- *Natural results:* a roll of 01 counts at least as level 0, a roll of 100 at most as level −1 (the automatic success / failure of DH2).
- *Tie:* the defender wins (the existing DH2 opposed-test rule). IM's own tie-break is not implemented.
- *A failed attack that wins:* it gets **one hit** (the preliminary hit, rolled with the normal DH2 damage rules and the location of the attack roll). Swift / Lightning Attack and other extra hits need degrees of success, so a failed attack has none. The preliminary hit is not shown as a hit of the attack roll; it exists only on the card.

## Several hits (HOUSE RULE of Dark Maledictum)
Swift Attack, Lightning Attack and other melee attacks with several hits: the attack is resolved as before to get the number of hits (a successful attack; a failed one has one). If the attacker wins the comparison all hits stay. If the defence wins it prevents **one hit per degree of success it scored (rule degrees), at least one** (it won, the attack is repelled), at most all; the other hits are applied normally. A defence that won with a failed test prevents one hit. The DH2 handling in the standard mode is unchanged.

## What counts as melee
By the real class of the weapon (`isMelee`), never by a display name. Ranged weapons, thrown weapons and psychic attacks always follow the DH2 handling (also with the option on; tested).

## Special rules and compatibility
- **Parry is its own skill:** EP and ranks work as before (the skill value is used).
- **Weapon qualities (stored texts of the compendium), only in the optional mode:** Balanced +10, Defensive +15, Unbalanced −10 on the Parry number of the weapon that parries; **Unwieldy** cannot Parry (Parry is not offered, Dodge stays).
  Several suitable weapons: the defender chooses (see the table below). The DH2 mode does not apply these (unchanged).
- **Flexible** weapons cannot be Parried (stored text): Parry is not offered against them in the optional mode (Dodge stays).
- **Unarmed against armed:** the −20 of the Unarmed Attack feature stays (an unarmed defender parrying an armed attacker; a −20 on the attack against an armed target).
- Defences that are not allowed are not offered, and the answer is checked again on the GM side (a defence that is not on the card is refused). Several clicks and several GM clients: the existing single-application guard of the card (a row that is `done` is never resolved again, the answers
  are queued, only the active GM resolves) is unchanged and used.
- **A running card keeps its mode:** each row stores the mode of its creation; switching the setting later does not change a card that is already there (old cards without a mode are DH2).
- The card shows the mode, both tests, the degrees, the comparison and the remaining hits (`Attack 21 vs 60 (2 degrees) · Parry 14 vs 45 (2 degrees) → defence wins (tie: the defender wins) · 2 of 3 hits parried or dodged, 1 remain`).
- No character data is changed or migrated.

## The decisions (optional mode only; the DH2 mode is unchanged)

| Case | Handling | Automatic? |
|---|---|---|
| **Frenzy** ("cannot Parry", PG 127) | The system does not track whether a character is frenzied (only the talent exists). A talent Frenzy without *Battle Rage* (PG 123: "can Parry while Frenzied") adds a note to the card; the GM locks Parry for the attack. | GM input |
| **Surprise, incapacitated, any other state** | The GM locks Parry and/or Dodge (or both) for this one attack with the **Lock Parry / Lock Dodge / Lock all** buttons on the card row (only the GM sees them). Stored with the attack. A locked defence is shown disabled with the reason and is refused on the GM side for everybody (also for a socket message); **Take the Hit stays possible**. | GM input |
| **Reaction given up** (All Out Attack) | Evasion is not offered and refused (existing state of the combatant). | automatic |
| **Weapon quality, attacker:** Flexible | Parry is not offered. | automatic |
| **Weapon quality, defender:** Unwieldy / Balanced / Defensive / Unbalanced | Unwieldy weapons cannot be used to Parry; Balanced +10, Defensive +15, Unbalanced −10 apply to the weapon that parries. | automatic |
| **Weapon choice** | One suitable wielded melee weapon: used automatically. Several: one **Parry (weapon)** button per weapon, its own modifiers and qualities apply. No weapon: an unarmed Parry (with the −20 against an armed attacker). Dodge needs no weapon. The choice is **checked again** when the answer arrives (weapon put away, quality changed, Reaction given up: refused with a message) and the number is the current one. | automatic |
| **Natural Weapons / Deadly Natural Weapons** (stored text: "counts as being armed", "cannot Parry with its natural weapons", Deadly gains all benefits) | Count as **armed** for the unarmed-attack rule (−20 against them, −20 for an unarmed defender parrying them), no Parry with the natural weapons themselves; Dodge and Parry with an additionally wielded suitable weapon stay possible. The Unarmed Specialist talent alone is not a trait: unarmed Parry stays. | automatic |
| **Feint** (PG, action text: "the next melee Standard Attack against that same target during this turn cannot be Evaded") | A Feint that was **won** against a target actor is recorded (combatant flag: target, combat, round, turn) and used up by the next melee Standard Attack against that target (also when that attack fails or is another action: only a melee Standard Attack uses it). That row has both defences locked ("Feint"). Never assumed: without a combat, without the combat module (action account), without a target actor nothing is recorded; the GM marks the attack with **Feint prepared** on the card. | automatic when recorded, else GM input |
| **Defensive Stance** (action text: extra Reaction, opponents −20 Weapon Skill) | The extra Reaction stays (existing). The system did not and does not apply the −20 to the attack test or the attack ban: the card of a melee attack against a character in Defensive Stance (recorded for the round) says that the GM applies the −20 by hand. | GM input |
| **Talents with extra Dodge/Parry per round** (*Step Aside*, PG 131) | The system never gave extra attempts. In the optional mode every melee defence is free and one per attack, so nothing is added. Its other effect (more attempts in the DH2 mode / for other reactions) is unchanged. | nothing to do |
| **Shield Wall** (PG 61 EB: re-roll one failed Evasion to Parry per round) | Not implemented in either mode; stays a manual re-roll at the table, also in the optional mode (a lost Parry is still compared). | GM input |
| **Counter Attack** (PG 125: Standard Attack after a successful Parry, −20) | Not implemented in either mode. A *successful Parry* in the optional mode is a Parry that wins the comparison (also with a failed test against a worse attack: the GM decides). | GM input |
| **Bodyguard** (PG 60 EB), **Deny the Witch**, **Leaping Dodge** | Other situations (interposing, psychic attacks, Spray): unchanged. | unchanged |
| **Inescapable Attack** (PG 128: −10 per degree of the attack to all Evasion tests) | Not implemented in either mode (it would change the DH2 mode); the GM applies the penalty by hand. | GM input |

The card notes say which of these apply to a row. Records: flags `feint` and `defensiveStance` of the combatant (state flag overview), the locks are part of the attack record.

## Notes
- The Feint and Defensive Stance records need the combat module (action account) and a started combat (the combatant carries them).
- The setting is read when a card is made; the locks, the mode and the records belong to the card / combatant, a change of the setting does not touch a running card.

## Untested in Foundry
The setting, the card (rows, comparison line, locked buttons, the GM lock buttons, the weapon buttons), the free defence in a real combat (reaction state), the Feint and Defensive Stance records on a real combatant, the players' answers by socket and a change of the setting while a card is open. No Foundry was available for this work: only the automated tests ran.
