# Manufactorum 2.0: test checklist

## Automated (run in this repository: `npm test`, `npm run build`)
Pure rules and flows are unit-tested: quality table and prices, stage shifts and clamping, allowed variants, effects, trade-mode matrix and exceptions, market-change reset, order cleaning / budget / conflicts / retention, journal states / recovery / reversal, transaction flow with failures (rollback, manual review, duplicate, gift), requisition modifiers and bound releases, Mechanicus rule by id, merchant prices / limits / stock / duplication, queue migration, language key parity.

## Simulated only (no Foundry): these are *not* proof of live behaviour
Handlebars-free template strings compile (`node --check`); service code paths with real Foundry documents were not run.

## To check by hand in a real Foundry world (multi-user)
1. Open the Manufactorum as GM and as a player: header, quality table, filters, cart. 2. Clock: switch closed/orders/open; watch the player window update; change the place → closed. 3. Player places an order with the GM online and offline; GM *Check all*, *Run all valid* (count + sum shown); verify Solar, items, journal. 4. Two players order the last piece: both conflict; *Serve* one. 5. Price changed by the GM → player accepts → runs. 6. Kill the GM window during a purchase; restart: transaction ends rolled back or in *Needs review*. 7. Reverse a purchase. 8. Merchant: create, drag items, random assortment preview, bind a token, distance check, open for selected characters, buy as a player, stock/limit, duplicate (independent stock), close. 9. Requisition at quality Good: modifier −20 against the *original* availability; Mechanicus cybernetics two stages easier. 10. Open an old world: migration report, backup in the GM journal, waiting orders carried over. 11. Two GM windows open at once: only one executes.
