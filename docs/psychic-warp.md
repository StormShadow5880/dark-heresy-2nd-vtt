# Psychic Phenomena, Perils of the Warp, Unnatural traits of powers

**Phenomena and Perils** (`rules/warp-tables.mjs`, `actions/warp-manager.mjs`)
- A push (or a double) puts the button "Roll Psychic Phenomena" on the power card. One click per cast (the flag `phenomenaDone` disables it).
- The result comes as a card in the style of the other chat cards: title, d100, text with the dice as inline rolls. The tables are read from the compendium and not changed.
- A Phenomena result "Perils of the Warp" rolls the Perils table at once (second card). The sheet buttons for both tables use the same cards.
- Tests that the text demands ("Hard (-20) Willpower Test") are buttons; they roll for the selected token, else the character of the card, with the modifier of the book.
- **Favored by the Warp** (talent): the Phenomena are rolled twice (both with the same modifier, e.g. Warp Conduit +30). One card shows both results with a button each; the player takes one (once, the buttons are then disabled, flag `warpChosen`), the chosen result gets its normal card, and a Perils result rolls the Perils table at once. The Perils table is not rolled twice.
- The consequence (damage, stun, possession, destruction) stays with the GM; nothing is applied automatically.
- **Warp Conduit** (`rules/warp-conduit.mjs`): with the talent the psychic dialog has a box "Warp Conduit (Fate Point)". The player chooses the Psy Rating as usual (the dialog shows the push and the limit of the kind of psyker, e.g. Bound +2). On "Roll" the system rolls the 1d5, adds it to the rating that is really used (the effective rating) and only then determines the result: push, Phenomena trigger, range and damage use the effective rating. The limit is checked for the chosen rating, the d5 is what the talent grants (decision). The Fate Point is spent only when the power is really manifested (cancelled targets or a refused guard cost nothing, the rating is reset). The card shows a Warp Conduit line and the Phenomena button rolls with +30.

**Wounds and Unnatural** (`documents/acolyte.mjs`): the wound bonus is the tens digit plus the unnatural bonus (only fatigue is left out). The earlier exclusion was removed.

**Powers with Unnatural traits** (`rules/psychic-effects.mjs`): Iron Arm, Warp Speed, Time Warp (self) and Possession (Unnatural Strength PR/2) switch on a real Active Effect while sustained. Not automated: Hammerhand and the target option of Time Warp (other characters), Unnatural Senses (no characteristic), the Daemonic trait.
