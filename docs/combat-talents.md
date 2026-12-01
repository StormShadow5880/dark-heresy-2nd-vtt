# Combat talents and weapon restrictions

Sources: the rules as given for this feature (Core Rulebook p. 132 and 228 for two-weapon combat) and the stored texts of the compendium; **nothing was checked against the printed books in this environment.** Code: `rules/talent-query.mjs`, `rules/combat-talents.mjs`, `rules/talent-rules.mjs`, `combat/talent-gating.mjs`, `combat/two-weapon.mjs`. Tests: `test/combat-talents.test.mjs`, `test/talent-rules.test.mjs`. The regular DH2 mode keeps its rules; what changes in it is named below.

## 1. Action talents and weapon restrictions
- World option **Combat Actions Need Their Talent** (on by default; off = the old behaviour for existing characters). Switching it on lists the characters that used Swift or Lightning Attack in the chat history without the talent (a notice, nothing is changed or deleted).
- **Swift Attack** needs the talent Swift Attack; **Lightning Attack** needs the talent Lightning Attack (a separate talent, Swift Attack is its prerequisite). **Unbalanced** forbids Lightning Attack but not Swift Attack; **Unwieldy** forbids Lightning Attack and Parry but not Swift Attack. The weapon qualities count with the option on or off.
- The old filter that hid Lightning Attack is replaced: not choosable actions **stay in the list, disabled, with the reason** ("needs the talent Lightning Attack", "not with an Unwieldy weapon").
- **Unwieldy and Parry (changes the DH2 mode on purpose):** a defender whose wielded melee weapons are all Unwieldy cannot Parry (the stored text of the quality); with another suitable weapon or none he can. Dodge is not affected.
- Audit of the other actions with the project data: Standard Attack, All Out Attack, Called Shot, Charge, Stun, Feint, Knock Down, Grapple and the like are basic actions of the list and have no talent requirement there; Disarm, Takedown, Whirlwind of Death, Hip Shooting and others are talents without an action definition in the system (not part of this work).

## 2. Talent rules (data table `rules/talent-rules.mjs`)
Declarative rules, one evaluator. Every rule belongs to a talent the character really has; there is no general bonus box. Boxes are **never ticked by default**; "Target is a Daemon" is certain when the target has the Daemonic trait.
| Talent | Rule | Mode |
|---|---|---|
| Hatred (group) | +10 to the melee Weapon Skill test when the target belongs to the group | box per group |
| Purity of Hatred | Vengeful (9) against the Hatred group (the same box as Hatred) | box |
| Daemonhunter | Proven (3) against Daemons | certain with the Daemonic trait, else box |
| Instrument of His Will | after a successful attack against a Daemon: +2 × Willpower Bonus damage to the **first hit**, ignores armour and Toughness Bonus | box, **Fate Point only after a success** |
| Marksman | no range penalty at long or extreme range (ranged) | automatic |
| Precision Killer | no Called Shot penalty (melee and ranged) | automatic |
| Weapon-Tech | +Intelligence Bonus damage and penetration for Melta, Plasma, Power, Exotic weapons; "once per encounter, until the end of the round" is **not counted** by the system | box |
| Killing Strike | the melee attack cannot be avoided: DH2 mode: no Evasion offered; optional mode: Parry and Dodge locked on the card (the GM locks stay) | box, **Fate Point when the attack is made (hit or miss)** |
| One-on-One | extra degrees = half the Weapon Skill Bonus (rounded down) on a successful melee attack | box |
| **Inescapable Attack (Melee / Ranged)** | after a **successful** attack with All Out Attack, Called Shot, Charge, Standard Attack or Stun: every Dodge and Parry against it gets −10 per degree of success (rule degrees). **Both modes**; in the optional mode it lowers the target number of the defence test (our house rule: the comparison uses the lowered test). Swift Attack and Lightning Attack are not in the list (no rule basis). | automatic |
- **Fate:** the time depends on the talent (above); one Fate Point per chosen use, spent through `Acolyte#spendFate` (Shrine World's d10 applies) with the attack and the talent as request id, so a repeated call spends nothing more. A re-roll gives the talent Fate Points back. No Fate Point left: the box is disabled.
- **Inescapable Attack needs the specialisation:** the talent item must be called "Inescapable Attack (Melee)" or "(Ranged)" (the compendium talent has none; it is bought with the choice now, like Two-Weapon Wielder). An old item without it does not apply: add the specialisation to its name.
- **Existing effects** (Crushing Blow, Mighty Shot, Deathdealer, Hammer Blow, Blademaster, Eye of Vengeance, True Grit) are **unchanged**; they move into the table only after parity tests (not part of this step).
- Not included, text not safe enough: Double Tap, Hard Target, Target Selection, Blind Fighting, Nowhere to Hide.

## 3. Two-weapon combat (Core Rulebook p. 132 and 228)
- Two one-handed weapons can be wielded; **without Two-Weapon Wielder there is no additional attack**.
- **With Two-Weapon Wielder:** an allowed **Half Action attack** (Standard Attack, Semi-Auto Burst, Full Auto Burst, Swift Attack, Lightning Attack: derived from the action data: type Half, subtype Attack; Feint, Knock Down, Stun and Grapple have their own tests) is followed by a **free** Half Action attack with the other weapon. Both count as the **same Half Action: the action account is charged once** (tested).
- **Both attack rolls −20; Ambidextrous −10; Two-Weapon Master 0** (stored text "No penalties when fighting with two single handed weapons"). Two-Weapon Master is bought per discipline like the Wielder: Master (Melee) needs Wielder (Melee), Master (Ranged) needs Wielder (Ranged) (the catalog replaces the listed choices of the prerequisite by the chosen one). It only removes the penalty for the disciplines it covers; an old entry without a choice covers both. It does not replace Two-Weapon Wielder (the extra attack needs it); its own prerequisites are those of the talent and are not checked again.
- **Specialisations:** two melee weapons need Two-Weapon Wielder (Melee), two one-handed ranged weapons (Ranged), a melee and a ranged weapon both. A talent "(Melee, Ranged)" counts for both. No identical weapon type is required.
- **One-handed** (the project has no field for the hands, so this is derived): melee without the Two-Handed quality; ranged only the class Pistol (Basic and Heavy are two-handed).
- The attack action is chosen separately for each weapon (the second weapon only offers the Half Action attacks it and the character can do, including the talent rules above and the burst fire rates).
- Each attack has **its own roll and its own attack card** and goes through the normal flow (target, defence, hit zone, damage, ammunition of its own weapon). In the optional melee mode this works unchanged: nothing assumes that a hit needs an individually successful attack roll.
- The free attack carries only the two-weapon penalty: no other modifier of the first attack is copied and none is invented.
- Not done: the unarmed attack is not a weapon for this; no rule for an off-hand penalty beyond the above exists in the data.

### Hands and the Attack action (added)
- **Primary Hand / Off Hand** in the Combat tab (actor flag `hands`). A two-handed weapon occupies both hands (no Off Hand weapon next to it); only equipped weapons count. Two-Weapon Attack uses the weapon of the other hand; a character with no hand chosen keeps the old behaviour (the other equipped weapons are offered).
- The attack dialog asks **"Attack with both weapons?"** (a switch; the attack type is chosen per weapon).
  - **No:** a normal attack with the chosen weapon, no two-weapon penalty, the action and the Attack action are charged as always.
  - **Yes:** weapons, hands and talents are checked, the penalty (−20 / Ambidextrous −10 / Two-Weapon Master 0) applies to the first attack, and **one Half Action and the Attack action of the turn** are charged **once**. After the first attack the second one is stored as a **pending attack** (actor flag: it is synchronised to all clients and survives a reload) and shown in the Combat tab ("Second attack ready").
  - **The second attack** is started from the Combat tab with a target chosen then (the normal target rule applies): own roll, own card, own defence and damage, the same penalty, the stored action, **no further action**. Weapon, hands, talents and action are checked again before the roll. The pending attack is **removed before the roll**, so a double click or a second window cannot make another one; a stale id cannot claim a newer pending attack. **Discard** removes it, the first attack stays as it was.
  - **Expiry:** the pending attack carries the turn key (round:turn) of the combat; when the turn is over it no longer counts and disappears. Without a running combat it does not expire by itself (discard it).
  - Limit: Foundry has no atomic compare-and-swap for flags; two clients that claim in the very same moment are narrowed by an in-flight guard and the re-read, not excluded completely.
  - The second attack keeps the action chosen for it; the action list of its dialog is locked to it.
- **One Attack action per turn** (rule as given for this feature): the action account marks Attack-subtype actions; a second one asks "Do it anyway?" (soft warning like a missing Half Action, never a hard block). Free actions and reactions are not Attack actions of the account.
- Untested in Foundry: the Hand selects of the Combat tab, the warning dialog.

## 4. The optional melee mode: the open rule decision (isolated)
The translation of the Imperium Maledictum comparison to DH2 degrees and the number of hits of a failed Swift / Lightning Attack are **not decided by the owner of the project**. The code contains these assumptions, all in one place each, so that they can be changed or replaced:
- `testLevel` and `opposedOutcome` in `rules/opposed-melee.mjs`: the signed level (tens of the target minus tens of the roll, 01 at least 0, 100 at most −1), the tie goes to the defender, a defence that wins prevents at least one hit.
- `keepsPreliminaryHit` in `rolls/action-data.mjs`: a failed attack carries one preliminary hit (no extra hits from Swift / Lightning Attack, which need degrees of success).
- `resolveRow` in `rules/combat-resolution.mjs`: Take the Hit after a failed attack is a miss.
These stay documented as one decision (see `docs/opposed-melee.md`, "Decisions made here"). Two-weapon combat, the talent rules and the weapon restrictions do not depend on them.

## Untested in Foundry
The attack dialog (disabled actions, the talent boxes, the two-weapon section), the second attack and its card, the Fate spending in a real attack, the damage with direct damage on a real target, the world option and its notice, Inescapable Attack and Killing Strike on a real card in both modes.
