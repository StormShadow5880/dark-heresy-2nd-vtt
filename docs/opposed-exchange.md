# Opposed tests on one card

One opposed test is one exchange on one chat card (`src/module/rules/opposed-exchange.mjs`, `src/module/actions/opposed-exchange.mjs`).

**Flow:** the initiator rolls (or the roll already made by the action is shown) and confirms; then the opponent gets the roll button on the same card, may use a Fate re-roll and confirms; then the result is evaluated. Every roll stays on the card (replaced rolls are struck through), the last roll of the current round is the valid one.

**Switched to the card:** opposed psychic powers (e.g. Dominate), Feint, Knock Down (when a player owns the target; otherwise the target is rolled at once as before) and the new general skill/characteristic test (Combat tab, "Opposed Test (Target)").

**Not switched (own flow, unchanged):** the optional opposed melee mode (its attack card with Parry / Dodge / Take the Hit and its house rules), the regular DH2 attack with evasion.

**Rules:** the general test uses the DH2 order (core rulebook p. 24, no rule text here): one success wins, then degrees, characteristic bonus, lower roll; both failed or a complete tie: the GM decides (no result, both roll again – not for a roll made by an action itself – or, for a complete tie, a winner). Feint and Knock Down keep their own rule (the target wins ties); the variant is stored when the exchange starts.

**Authority:** only the active GM client changes the card. Clicks of players (and of a second GM) arrive by socket; permission, state, revision (double click, repeated messages) and the Fate cost are checked there. The exchange is stored in the flag `flags.dark-heresy-2nd.exchange` of the chat message, so a reload continues where it was. A finished exchange has no buttons.

**Timeouts:** the client that started the action asks the GM client to roll for an absent player after 90 s, or to confirm after 30 s (the GM client checks the clock).

**Known limits:** after a reload while a power waits for the test the effect is not applied automatically (the card says so, the GM applies it). The roll of a power test made by the action itself has no Fate re-roll on this card (the action's own Re-roll button stays). Not tested in Foundry yet.
