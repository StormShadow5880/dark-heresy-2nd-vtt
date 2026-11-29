# Optional melee rules: Dark Maledictum – Opposed Melee

**A house rule of Dark Maledictum, inspired by the opposed melee test of Imperium Maledictum. It is not a takeover of the IM combat system:** DH2 values, dice, weapons and damage stay.
Setting **Melee Combat Rules** (world setting, only a GM can change it): *Dark Heresy 2E* (default for every old and new world, the existing behaviour) or *Dark Maledictum – Opposed Melee*.
Code: `rules/opposed-melee.mjs`, `resolveRow` / `usesReaction` / `newTargetEntry` in `rules/combat-resolution.mjs`, `actions/combat-resolution-manager.mjs`. Tests: `test/opposed-melee.test.mjs`.

## Flow (optional mode, melee attacks only)
1. Target, melee weapon and action as before; the attacker rolls Weapon Skill. A failed attack never hits (no card): a failed defence cannot change that.
2. A successful attack creates the attack card. The target chooses **Parry**, **Dodge** or **Take the Hit**.
3. Parry/Dodge are rolled with the real skill (training, modifiers, fatigue, and the modifiers below).
4. The two tests are compared with the rule of the opposed tests of the project (`checkForOpposed`): the defender wins when the defence succeeds with **at least** as many degrees as the attack (**tie: the defender wins**).
   - defence fails → the attack hits
   - defence wins → the attack is avoided
   - attack has more degrees → the attack hits
5. Take the Hit: no defence, the attack stands. A hit goes to the normal DH2 damage; the difference of the degrees is **not** added to the damage.
6. **No Reaction is used** by Parry / Dodge against a melee attack in this mode. All other reactions and their use are unchanged. A character that has **given up its Reaction** (All Out Attack) **cannot evade**, also not for free (checked when the card is made and again when it is answered, without using anything).

## Several hits (HOUSE RULE of Dark Maledictum)
Swift Attack, Lightning Attack and other melee attacks with several hits: the attack is resolved as before to get the preliminary number of hits. If the attacker wins the comparison all hits stay. If the defence wins it prevents **one hit per degree of success it scored**, at most all hits; the other hits are applied normally. A failed defence prevents nothing. The DH2 handling in the standard mode is unchanged.

## What counts as melee
By the real class of the weapon (`isMelee`), never by a display name. Ranged weapons, thrown weapons and psychic attacks always follow the DH2 handling (also with the option on; tested).

## Special rules and compatibility
- **Parry is its own skill:** EP and ranks work as before (the skill value is used).
- **Weapon qualities (stored texts of the compendium), only in the optional mode:** Balanced +10 (once), Defensive +15, Unbalanced −10 on the Parry number; **Unwieldy** cannot Parry (Parry is not offered, Dodge stays). Applied only when exactly **one** melee weapon is wielded;
  with several melee weapons nothing is guessed, the card says the GM decides which weapon parries. The DH2 mode does not apply these (unchanged).
- **Flexible** weapons cannot be Parried (stored text): Parry is not offered against them in the optional mode (Dodge stays).
- **Unarmed against armed:** the −20 of the Unarmed Attack feature stays (an unarmed defender parrying an armed attacker; a −20 on the attack against an armed target).
- Defences that are not allowed are not offered, and the answer is checked again on the GM side (a defence that is not on the card is refused). Several clicks and several GM clients: the existing single-application guard of the card (a row that is `done` is never resolved again, the answers
  are queued, only the active GM resolves) is unchanged and used.
- **A running card keeps its mode:** each row stores the mode of its creation; switching the setting later does not change a card that is already there (old cards without a mode are DH2).
- The card shows the mode, both tests, the degrees, the comparison and the remaining hits (`Attack 21 vs 60 (2 degrees) · Parry 14 vs 45 (2 degrees) → defence wins (tie: the defender wins) · 2 of 3 hits parried or dodged, 1 remain`).
- No character data is changed or migrated.

## Not decided here: GM decisions
- **Frenzy** ("cannot Parry"), **Surprise / incapacitated defenders**, other conditions: the system has no state for them, so the defence is not blocked automatically; the GM chooses *Take the Hit* for the target.
- **Talents that grant extra Dodge/Parry per round** or Parry while Frenzied: in the optional mode the defence is free anyway, so these have no counting effect; whether they should still matter is open.
- **Several wielded melee weapons** (which one parries, which modifier): decided by the GM at the table.
- **Feint** ("cannot be Evaded") and Defensive Stance / All Out Attack beyond the given-up Reaction: unchanged (text only in the DH2 system).
- **Natural Weapons** cannot Parry (text only, not enforced).

## Untested in Foundry
The setting, the card (rows, comparison line, the missing choices), the free defence with a real combat (reaction state of the combatant), the players' answers by socket and a change of the setting while a card is open.
