# Healing

Central code: `src/module/rules/healing.mjs` (pure rules, tested in `test/healing.test.mjs`) and
`src/module/actions/healing-manager.mjs` (chat card, GM socket, First Aid, Fate, Endurance, Invigourate, rest dialog).

## How it works
Every healing is **one healing card** in the chat. It is applied by the **GM client** (socket, like the attack card), exactly once:
the card state goes `pending → working → done/rejected`, a second request finds it taken (no double application). Players never
change another character directly. Critical damage is healed **before** normal damage where the source allows it; wounds never rise
above the maximum; points that cannot be used are shown as "could not be used".

Data model: `wounds.value` = remaining wounds, `wounds.max`, `wounds.critical` = critical damage (kept apart from normal damage).

## Injury states (reading)
- **Lightly Damaged**: damage up to 2 × Toughness Bonus (the same zone the sheet's wound bar already uses)
- **Heavily Damaged**: more damage than that, no critical damage
- **Critically Damaged**: critical damage > 0
This is the project's reading; compare it with page 244 and tell us if it differs.

## First Aid (Combat tab, "First Aid (Target)" / "Treat myself")
- Needs Medicae trained and a patient (Target, or yourself). No patient → message, **no roll**.
- **Range:** only in an active combat (`game.combat.started`) the patient must be within **1.5 m** of the healer (centre to centre); outside of combat there is no limit, and treating yourself is always possible. Too far or no token in combat → message, no roll.
- Challenging (+0); −10 for Heavily Damaged; −10 per critical point for Critically Damaged; free extra modifier in the dialog.
- Healing = Intelligence Bonus + degrees of success. **Degrees = rule count (`ruleDos`)**: the success itself is the first degree, every
  further tens digit one more; the card shows the shown value (+0 for a plain success) and the rule count. The first success is not counted twice.
- **One attempt per patient until the next long rest** (see "Attempts and the long rest" below), successful or not. The GM can lift a used attempt (dialog).
  The former 24 h world-time limit and the setting *First Aid: what starts the 24 hour limit* are gone; old `healingTimers.firstAid` stamps are ignored.
- Hardy is **not** automated (HARDY_NOTE on the card).

## Fate: Heal 1d5
The GM client spends exactly one Fate Point, rolls 1d5 and heals **normal damage only**. No fate point → nothing happens.

## Biomancy
- **Endurance** (after a successful manifestation, effective Psy Rating = the PR of that manifestation): the psyker plus up to PR allies within
  3 m × PR (picked on the map), each heals ⌈PR/2⌉ (critical first), Pinning is shown as overcome (no Pinned condition exists in the system),
  12 h recovery per healed character. Allies out of range/not healable are listed as skipped.
- **Invigourate**: allies within 1 m, dialog distributes up to PR fatigue levels in total, no wound healing, 12 h recovery.
- GM decision: the 12 h recovery is stored **per recipient** (not per psyker). Tell us if the rulebook means it per psyker.

- **Seal Wounds** (after a successful manifestation, effective Psy Rating = the PR of that manifestation): touch, the patient is the targeted token or the psyker
  (a choice if both are possible; in an active combat within 1.5 m). Heals **PR + degrees of success** (rule count), critical damage first. It does **not** stop Blood Loss (that is Cauterise; the Bleeding effect stays). Maiming injuries and lost body parts are not touched, no fatigue. Needs a wounded patient (Blood Loss alone is no reason). One attempt per patient
  until the next long rest, kept apart from First Aid. A **failed** manifestation uses the attempt only if the target was chosen before the roll (`targetActor`).
- **Shape Flesh** (after a successful manifestation): a dialog asks whether a lost body part is restored. If yes, the patient (target or psyker) rolls Toughness (+0). Failed:
  the patient collapses from the pain, the part is restored anyway. Fatigue goes just over the limit (normal unconscious state and timer, 10 − Toughness Bonus minutes), the
  timer carries `wakeTo`; on waking (as after exhaustion) fatigue = **Fatigue Threshold − Toughness Bonus**. The body part itself is a note for the GM (no limb data in the system).
  If the writing user is not the GM the collapse goes through the socket (`pain-faint`).

## Attempts and the long rest
- World setting `rest-epoch` (hidden): the number of long rests. Raised by the GM's **"24 h rest" dialog** when at least one ticked character has *full rest* or *bed rest*
  (a long rest for the whole group); with nobody hurt the dialog asks whether to count a long rest anyway.
- The patient keeps `flags.dark-heresy-2nd.healingAttempts.<firstAid|sealWounds> = { epoch, success, amount, healer, self, at }`. The attempt is **used** while `epoch` equals
  the current counter and **free** once the counter has moved on: nothing is written per character at the rest, and characters who were not in the dialog are freed too.
- The Combat tab (Healing panel) shows both kinds, "free" or "tended, N healed" with a line of flavour text. The GM can reset the flag in the Module state window.
- Players cannot write another character: their attempt is noted by the GM client through the socket (`attempt`).
- Not changed: Endurance and Invigourate keep their 12 h recovery on the world clock.

## 24 hours of rest (GM, Actors directory button)
Never heals because the clock advanced. The GM ticks the characters, confirms the rest type (none / full / bed rest) and enters the
natural healing and Extended Care amounts. Critically damaged characters roll a Toughness test; a failed test removes the natural healing.
**Open:** the rule values of p. 244 (amount per state) and p. 109 (Extended Care with healer/assistants/days) are not stored in the system
data, so the GM enters the amounts; once they are supplied they can be calculated.

## Manual tests
1. Target a token → First Aid; without target → warning, no roll. 2. Heavily/Critically damaged patient: check modifiers on the card.
3. First Aid twice on one patient without a rest between → refused (GM can override); finish a "24 h rest" with full rest, then it works again. 4. Fate: Heal with 0 fate / with critical damage.
5. Cast Endurance / Invigourate with tokens inside/outside the range. 5a. Seal Wounds on a critically hurt, bleeding target (critical first, Bleeding gone, attempt shown on the Combat tab); a second cast on the same target is refused. 5b. Shape Flesh with "Restore a body part": pass and fail the Toughness test (fail: unconscious banner, wakes with Fatigue Threshold − Toughness Bonus). 6. Press "Apply now" twice → second does nothing.

## Cauterise (Pyromancy)

Half Action, touch, Willpower +20. After a successful manifestation a card removes the **Bleeding** (Blood Loss) effect from the psyker or from a character he can touch (a choice when both are possible; in a running combat within 1.5 m). Nothing else is healed. No Psy Rating is needed for the effect, there is no attempt limit and no fatigue. A target without Blood Loss gets a notice and nothing is booked. Staunch Bleeding (a different power) is not automated.
