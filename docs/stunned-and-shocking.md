# Attacks against stunned characters and Shocking

## Stunned: +20 on attacks
Rule as given: an attack with Weapon Skill or Ballistic Skill against a stunned character gets +20.
- The state is recognised by the stable condition id `stunned` of the target's conditions (never by a name or description).
- One modifier "target stunned" (+20) in the attack: several Stunned effects count once; a detected stun and the manual switch never add up.
- The bonus is computed from the target of THIS attack. Another target that is not stunned gets nothing.
- Without a selected target the attack dialog has the switch "Target is stunned (+20)". If the target is detected as stunned the switch shows "Detected on the target".
- The card and the dialog name it: "Target is stunned: +20". Knock Down (Strength) and psychic tests are not Weapon Skill / Ballistic Skill attacks: no bonus. Suppressing Fire ignores all modifiers but its own.
- Acceptance: BS 40, Standard Attack +10, stunned target → 70 (`test/stunned-bonus.test.mjs`).

## Shocking
Rule as given: after at least 1 damage actually suffered from a Shocking weapon (after armour and Toughness Bonus; critical damage counts as suffered) the target makes a Toughness test (+0). Success: nothing more. Failure: 1 Fatigue and Stunned for ceil(degrees of failure / 2) rounds (degrees = rule degrees: a plain failure is 1).
- The offer is tied to the damage that was really applied: the Shocking hit is marked structurally (`specials: ['shocking']` of the hit, set where the weapon special is evaluated) and the card of the applied damage (attack card, "assign damage" card) shows the button "Resolve Shocking" only for a hit with wounds + critical ≥ 1 that was not taken back.
- The test is rolled for the target that was hurt. Fatigue goes through `applyFatigue`, the stun through `addCondition` (condition `stunned`, source = weapon, reference = operation id, end = N turns).
- One operation id per hit (`shocking:<message>:<row>:<hit>`): the GM executor runs it once; the result is stored in the message first and each effect is marked as applied, so a repeat or a resume never applies twice (and does not roll again).
- GM correction: "Correct" on the result sets Fatigue (0/1) and the stunned rounds by hand; the old Stunned of that operation is removed, the Fatigue difference given back or added.
- **Open (not decided here): several hits.** The existing damage cards list the Shocking effect on every hit, so every hit with damage offers its own test. Whether the rules call for one test per attack or per hit is not decided by this change.

## Limits
- Not run in Foundry. Logic and flow: `test/stunned-bonus.test.mjs`, `test/shocking.test.mjs`.
- Cards made before this version have no Shocking mark: no button.
- The dialog switch is saved with the roll data only for the roll; the card shows the result.

## Manual test in Foundry
1. Target gets Stunned (stun attack or by hand). Attack it with a ranged weapon: the dialog shows "Detected on the target: +20"; target number +20. Change to another target: the bonus disappears.
2. Attack without a target: tick the switch: +20, once.
3. Shock Maul hit that does 0 wounds: no button. Hit with damage: button on the card; click twice quickly: one roll.
4. Fail with 1–2 degrees: 1 Fatigue and Stunned 1 round; 3 degrees: 2 rounds. Source of the condition: weapon name. Pass: nothing.
5. GM "Correct": set 0 / 0 → Fatigue given back and Stunned removed.
