# Manufactorum – status of the implementation

Order: shop browser "Manufactorum" plus a location management in the Imperial clock. This page tracks what is built and what is still open.
Rule origin per datum: `RAW` (core book), `HOUSE_RULE` (ours), `CUSTOM` (GM), `DISABLED`. The page numbers come from the order; the German core book
was not available to the author, so they were not checked against it.

## Phase 1 – what already exists (reused, not rebuilt)
| Need | Existing |
|---|---|
| Solar balance and log | `rules/solar.mjs`, Solar account dialog, `actions/trade-flow.mjs` (one booking service, ids, rollback to "failed" / "inconsistent") |
| Plain buy / sell maths | `rules/trade.mjs` (quantity × confirmed unit price) |
| Prices | `src/data/item-prices.yml` → `system.price` of the pack items (items without a price cannot be bought) |
| One executor for shared work, exactly-once ledger | `actions/gm-executor*.mjs`, `rules/operations.mjs`, `docs/gm-coordination.md` |
| Time | world time in seconds (`game.time.worldTime`), `rules/world-clock.mjs` (`DAY`), clock UI `ui/world-clock.mjs` |
| Undo of hits | `rules/damage-undo.mjs` (pattern for a financial undo, not reusable as is) |
| Stack rule | creator equipment: stackable items → `quantity`, items with their own state → separate items |

Found while analysing:
- **Items carry the Dark Heresy availability (11 stages: Abundant … Near Unique, `system.availability`)**, the market rules work with four tiers
  (widespread, scarce, rare, exotic). There was no mapping. `rules/market/availability.mjs` holds a **proposal** (`DH2_AVAILABILITY_TIER`,
  marked CUSTOM) – it has to be confirmed. An item whose text is not in the table cannot be traded ("item data missing"); a GM flag can override a tier.
- Craftsmanship values of items are `Poor / Common / Good / Best`. The core book rule for flaws (price halved rounded up, availability one tier easier,
  exotic unchanged) is implemented for `Poor`. The counter rule for good qualities was not available: **not implemented**.
- No trade tags exist on the items yet. The tag keys are defined (`worlds.mjs` `TRADE_TAGS`); the classification of the compendium is open.

## Done (pure rules, tested in `test/market-rules.test.mjs`)
- Phase 3: the six official profiles (24 combinations tested), 31 world types with origin and pages, location kinds, reference worlds, `tradeStatus` (no location = no trade, nothing is assumed).
- Phase 4: modifier modes, priority 1–8, conflicts, the specialisation templates of the order as modifiers (origin world type = rank 8).
- Phase 5 (maths only): effective availability, market status table, d100 roll, retry after one week of in-game time with open routes, new visit logic, countdown parts.
- Phase 15 / 18 (maths only): buy price chain, flaw, whole-Solar rounding per piece, sell offer, pushing the price.

## Not done yet
Phase 2 (location data model, world settings, clock extension), 5 (persistent store, chat card), 6 (catalog / compendium index), 7 (UI), 8 (cart and booking),
9 (selling flow, buyer search), 10 (GM releases), 11 (chat cards, history, undo), 12 (authoritative executor), 13 (settings, performance, localisation).
Nothing of the Foundry side runs yet; everything above is pure logic.

## Open decisions
1. Mapping DH2 availability → four tiers (proposal in the code).
2. Counter rule for good craftsmanship (Good / Best): price and availability.
3. Sell price order: here list → flaw → half → pushes → location factor. Check against the book.
4. Trade tags: some terms of the specialisations (tools, devotionals, data slates, stationery, mass goods) are not in the tag list of the order; they were added as keys.
5. The concept graphic mentioned in the order did not arrive.
