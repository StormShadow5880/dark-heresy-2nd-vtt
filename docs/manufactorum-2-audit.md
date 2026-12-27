# Manufactorum 2.0: audit of the starting state

Stand: `main` at `6c1406d`, feature branch `claude/manufactorum-2`. Read from the code; nothing was run in a Foundry.

## Existing architecture (what is reused, not rebuilt)
| Area | Where | Facts |
|---|---|---|
| Stages | `rules/market/stages.mjs` | 11 stages `ubiquitous … unique`, chance matrix per profile (6 profiles), `moveStage`, `normalizeStage` |
| Availability | `rules/market/availability.mjs` | `evaluate()`: base stage → fixed stage → craftsmanship shift → local modifier → clamp 0..10 → access rules → chance. **`CRAFTSMANSHIP` here is the old house rule: Poor ×0.5 / −1, Good ×2 / +2, Best ×4 / +4.** Original Unique stays Unique |
| Prices | `rules/market/pricing.mjs` | `listAfterCraft()` by halvings/doublings (cannot express ×5), `buyPrice()` (craft → location factor, ceil per piece → qty), `sellOffer()` (craft → half → pushes → location → condition) |
| Stored results | `rules/market/availability-store.mjs` | State `{ areas: { areaId: { "<itemKey>|<variant>": entry } } }`, a result belongs to the market AREA and the variant, never to a character. Variant today = the stored craftsmanship of the item (`standard` for Common) |
| Pre-roll | `rules/market/preroll.mjs` | rolls the whole catalogue once per visit; found stays found |
| Stock | `rules/market/stock.mjs`, `market/stock-service.mjs` | modes simple / rules / custom, reservations per area+variant+visit |
| Locations | `rules/market/location*.mjs`, `market/location-store.mjs` | public half in world setting `market-state` (+`rev`), private half (GM modifiers, releases, locks) in a GM-only JournalEntry; one door for changes; `tradeEnabled` per location; `visit.visitId` changes with a visit |
| Acquisition | `rules/market/acquisition.mjs`, `market/acquisition-service.mjs` | Influence test, `AVAILABILITY_MODIFIER` (DH2 table 5-1) + `CRAFTSMANSHIP_MODIFIER` (table 5-2: Poor +10, Common 0, Good −20, Best −30; **already the book values**), "Replace the Weak Flesh" for `background == "adeptus mechanicus"` and type `cybernetic` (2 stages) |
| Releases | `rules/market/release.mjs` | block / release (permanent or once, per actor) / authorisation |
| Request guard | `rules/market/guard.mjs`, `market/intake.mjs` | `cleanRequest()` forms, stamp (location + visit) must match, ONE serial queue, `runOnce(opId)` |
| GM executor | `actions/gm-executor*.mjs` | one active GM window runs shared work, operation ledger in world setting `operationLedger`, heartbeat, unclear operations are reported, never repeated |
| Orders | `market/order-service.mjs`, `actions/market-order-flow.mjs`, `rules/market/order-queue.mjs` | client sends keys + quantities only, the executor reloads items, decides status / price / stock / Solar again, books with rollback; **without a GM an order waits in the character flag `marketQueue` (max 15 lines), the GM approves in a dialog when he arrives** |
| Sale | `market/sale-service.mjs`, `rules/market/sale.mjs` | search buyer, pushes, condition factor |
| History | `market/history-service.mjs` | purchases / sales log |
| UI | `market/manufactorum-window.mjs` (533 lines), `ui/world-clock.mjs`, `market/location-window.mjs` | one window, filters, cart |
| Tests | 19 `test/market-*.test.mjs` + `clock-dock`, `world-clock` | pure rules |

## Gaps against the order
1. Quality is not selectable: a catalogue row is one item with its stored quality. No per-quality price table, no per-quality availability row in the window.
2. Factors: Best ×4 / +4 (order: ×5 / +3), Good +2 (order: +2, unchanged), Poor −1 (unchanged). `listAfterCraft` has no rational factor.
3. No global trade mode: only `tradeEnabled` per location. No closed / orders / open, no per-character exception, no clock dropdown.
4. Orders: only a queue of lines without status model, no budget display, no player-visible order list, no GM board, no conflict detection, no cancel by status, no retention.
5. No transaction journal with step states and recovery. (`market-order-flow` rolls back inside one run; `operationLedger` records that an operation ran or is unclear.)
6. No local merchants.
7. No data cleanup tool.
8. Mechanical quality effects (DH2 p. 142) are **mostly not implemented**: only force-field overload (`rolls/force-field-data.mjs`) and the cybernetic `quality` filter of item effects (`rules/item-effects.mjs`). Melee WS −10 / +5 / +10 and Best +1 damage, ranged Unreliable / Reliable / no jam, armour max Agility and Best +1 AP are not derived anywhere. (`armour.maxAgility` exists as a data field; "feudal world ignores max Agility" is a background text only.)
9. The Mechanicus rule keys on the text `bio.background`, not on an id (known weakness, already reported in ticket #8).

## Dependencies to keep
Heavy (X), bracing, item effects as data, containers (own containers, backpack capacity), weapon modifications, loot condition (intact / damaged / destroyed), `item-copy.mjs` (cloneItemData), ammunition stacks (`ammo-supply.mjs`), IM equipment flags (`flags.dark-heresy-2nd.im`).
