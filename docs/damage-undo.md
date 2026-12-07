# Taking a hit back

A hit that was applied to a character can be taken back from its chat card.

- **Where:** the **Undo** button on an answered row of the attack card (a row that carries damage) and on the card of hand-assigned damage ("Assign Damage" and the damage tool).
- **Who:** the GM and the owner of the character that was hit. The click goes to the active GM client by socket, like every other answer of the combat cards.
- **What:** the wounds, critical damage and Fatigue of exactly that hit are given back. The change is **relative to the character as it is now**: a healing or a second hit that came in between stays. Wounds never exceed the maximum, critical damage and Fatigue never go below 0.
- **Once:** the row (or card) is marked as taken back *before* the character is changed, so a repeated click, a repeated message or a second client finds it taken. If the character cannot be changed, the mark is removed again.
- **Not undone:** the text effects of a hit (critical effect, Righteous Fury, conditions) and Fate or Reaction use. The confirmation names what is given back.
- **Ammunition and Fate (roll card):** the Refund button works once per roll; Re-roll after a Refund does not return the resources a second time. This part is still remembered by the client only (after a reload the card says "That moment has passed").

Code: `rules/damage-undo.mjs` (pure: change, patch, permission), `actions/damage-undo.mjs` (assign-damage card), `actions/combat-resolution-manager.mjs` (`undoTarget`, attack card), tests in `test/damage-undo.test.mjs`.
