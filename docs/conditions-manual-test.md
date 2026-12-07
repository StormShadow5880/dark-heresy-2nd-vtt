# Manual test list: conditions (Foundry)

Set up: combat with Ana (player, Toughness Bonus 3, Willpower 40, Agility 40, Medicae 40), Bor (GM) and a third character Cai. "Active Effect Processing" is ON. Force dice with `CONFIG.Dice.randomUniform = () => 0.2` (d100 gives 21, d10 gives 3) and `delete CONFIG.Dice.randomUniform` afterwards.

| # | Starting point | Do | Expected |
|---|---|---|---|
| 1 | Ana's sheet, Combat tab, list "Conditions" | plus, choose Bleeding, add | one Bleeding, ending text "Medicae (-10)...", token shows the bleeding icon |
| 1b | same | add Bleeding again | refused: "already bleeding" |
| 2 | Bleeding on Ana, round 1, start Ana's turn (GM advances) | | one card "bleeding", +1 Fatigue (with Undo card). Move the turn back and forward in the same round: nothing again. Next round: again once |
| 3 | Bleeding on Ana twice (add a hand-made effect named "Bleeding" besides) | Ana's turn | still only 1 Fatigue |
| 4 | Bleeding, Ana's sheet | click Treat, choose Cai as treater, roll fails (random 0.9) | card "bleeding goes on", the claim is used: clicking again says "already tried this round"; next round works. Success (random 0.2): all Bleeding gone, no action charged |
| 5 | Add Burning on Ana | Ana's turn | Willpower roll on a card, fire damage 1d10 ignoring armour (Toughness Bonus still reduces), 1 Fatigue, once per round even with two Burning effects |
| 5b | Burning, action account on | Put out, cancel the dialog | nothing charged, nothing rolled |
| 5c | same, confirm, roll fails | | full action charged once, "still burning", second click in the same round refused (no second charge). Success: all Burning gone |
| 5d | double click the confirm | | one roll, one charge |
| 6 | Add Stunned without duration (leave "As the condition says") | | refused or open marker: "Duration open"; add with "For a number of turns" 2 | 
| 6b | Stunned for 2 turns, Ana's turn comes in round 2, then round 3 | | each turn a card "stunned": turn lost, 1 left, then "last stunned turn", condition gone |
| 7 | Stun Attack by Bor against Ana through the targeted card (stun roll 9 vs head 6+... see below) | roll so that stun roll exceeds defence by 2 | Ana gets Stunned for 2 turns (source: Stun Attack by Bor), 1 Fatigue. With a tie: text "Tie: 1 Fatigue; calculated stun duration 0 rounds", 1 Fatigue, no condition |
| 8 | Unconscious added with default | | ending "10 minute(s) on the game clock"; advance world time by 10 minutes: condition gone and a chat note |
| 9 | GM: pen on a condition | change turns, source | list shows the change; player has no pen and no hourglass button |
| 10 | Player Ana clicks Treat/Put out | | works through the GM client (nothing happens when no GM is logged in: warning) |
| 11 | Hand-typed effect "Burning" from before the update | first GM start after the update | flag stamped, appears in the list with "Ends when the fire is put out" |
| 12 | Language Deutsch | repeat 1, 4, 5 | all labels and cards in German |

Report what differs, with the card text.
