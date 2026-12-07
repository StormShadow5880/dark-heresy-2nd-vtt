# Critical effects with conditions

The critical table (`src/module/rules/critical-damage.mjs`) is free text. Every entry now has a stable id `<type>.<location>.<number>`
(`energy.arm.5`, `rending.leg.10`; sides folded, number capped at 10; `criticalEntryId`). The id is stored on the damage card
(`criticalId` of the assign-damage flag and of every hit of an attack card).

## What is structured

`src/module/rules/critical-effects.mjs` holds, per entry id, only the consequences the entry names itself and that always happen:

- Fatigue levels ("suffers 2 levels of Fatigue"), Stunned rounds ("Stunned for 1 round"), Bleeding ("suffers Blood Loss").
- A die in the entry (`[[1d5]] levels of Fatigue`) is **not rolled for the user**: the preview asks for the result (1–99). Without it nothing is applied.
- Nothing is found by searching words in descriptions. `test/critical-effects.test.mjs` checks, only in the test, that every structured consequence
  is written in the text of its entry.

Not structured (stays text): consequences that depend on a test ("must make a Toughness test or ..."), on survival ("if he survives"), per metre,
and everything that is not a condition of this system (Prone, Blinded, Deafened, Useless limbs, lost limbs, characteristic damage, Movement, catching fire,
Unconscious). Where an entry mixes both (e.g. `energy.arm.8`: Fatigue always, Stunned only on a failed test) only the unconditional part is structured.

## Flow

1. A card with a structured entry gets the button "Apply effects" (GM and the owner of the target; not for undone hits).
2. The preview lists every consequence (condition, amount/duration), asks for open dice results, and shows the full entry text; the rest is not automated.
3. The request runs once on the GM executor (operation id `critical:<message>:<hit>`, ledger, see gm-coordination.md).
4. The result is stored in the message flag before anything is applied, with a marker per consequence: a repeated or resumed run applies only what is open.
   Stored amounts win over a later request.
5. Fatigue: `applyFatigue`; Stunned: `addCondition` with `end = {fixed, turns, n}`; Bleeding: `addCondition` (Bleeding does not stack: an existing one is reported, not duplicated).
   Source of the conditions: kind `critical`, ref = operation id.

Nothing of the critical table was applied automatically before (checked: no code applies the entry text), so there is no double application with other automation;
Shocking uses its own operation (source weapon).

## Limits

- Not run in Foundry (dialog, button, executor, card flags).
- Bleeding has no duration in this system (until treated).
- No correction function for an applied critical effect (the GM edits the conditions/fatigue by hand).
- Entries with a die for Stunned/Fatigue: the amount is entered, not rolled.
