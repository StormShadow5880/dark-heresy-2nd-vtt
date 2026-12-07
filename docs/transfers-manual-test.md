# Manual test list: Solar and giving items (Foundry)

Set up: Ana (player), Bor (player), Cai (NPC), GM logged in. Ana has 100 Solar (type it in the sheet or book an income), a Stub Revolver (not equipped), and a stack "Stimm" with quantity 3.

| # | Starting point | Do | Expected |
|---|---|---|---|
| 1 | Ana, Gear tab, panel Solar | Earn 50, note "Pay" | balance 150, log "Income Ana ... +50 = 150" |
| 1b | same | Spend 200 | refused "Not enough Solar", balance 150 |
| 1c | same | Spend 0 / -5 / 2.5 / empty | refused "whole number above 0" |
| 1d | same | open Spend, click the button twice fast | booked once |
| 2 | Ana | Give 40 to Bor (as player Ana) | chat card "Ana gives Solar to Bor"; Ana 110, Bor +40; both logs have the entry; GM only logged out: warning "No GM is here" and nothing booked |
| 2b | Ana | Give 1000 | refused, nothing changed |
| 2c | Ana | Give to herself | not offered in the list |
| 3 | Ana | give the Revolver to Bor, quantity 1 | chat card; the revolver is on Bor's sheet (unequipped, not in backpack), gone from Ana |
| 3b | Ana equips the Revolver | try Give | no Give button; equip it away first |
| 3c | Ana, Stimm x3 | give 2 to Bor | Ana has Stimm x1, Bor has Stimm x2 (new entry); weights follow the quantity (encumbrance bar) |
| 3d | give the last 1 Stimm to Bor | | Ana has none, Bor's stack is x3 (merged) |
| 3e | quantity 0 / 4 / 1.5 | | refused, nothing changed |
| 3f | double click the Give confirm | | moved once |
| 4 | a weapon with installed modification | give it | arrives with its modification (check!) |
| 5 | Ana gives an item to Cai (NPC) as GM | | works; a player may give to Cai only if allowed to see Cai |
| 6 | as GM: Solar and items | all of the above as GM on Ana's sheet | same results |
| 7 | Language Deutsch | repeat 1, 2, 3 | German labels and cards |
| 8 | Item sheet | field "Quantity" and "Price (Solar)" | both editable |

Report what differs, with the card text.
