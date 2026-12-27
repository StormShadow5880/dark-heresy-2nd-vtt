# Manufactorum 2.0: architecture

Branch `claude/manufactorum-2`. Pure rules live in `src/module/rules/market/*` (no Foundry code, unit tested); services in `src/module/market/*` talk to Foundry.

## Modules added
| Module | Purpose |
|---|---|
| `rules/market/craftsmanship.mjs` | The one table of qualities (price ×, availability shift, requisition modifier). Everything else reads it |
| `rules/market/quality-variants.mjs` | Which qualities a catalogue entry offers (`qualityPlan`), validation (`chosenQuality`, `withQuality`), tooltip text |
| `rules/quality-effects.mjs` | Mechanical effects of a quality, derived from the stored craftsmanship (melee WS/damage, Reliable/Unreliable, armour AP/Max Agility) |
| `rules/market/trade-mode.mjs` | `closed / orders / open`, the permission matrix, effective mode, per-character exceptions |
| `rules/market/orders.mjs` | Order request model (`cleanRequest`), budget, `analyse()` (verdicts and conflicts), batch plan, retention, queue migration |
| `rules/market/txn-journal.mjs` | Transaction record, states, `recoveryPlan`, `canReverse` / `markReversed`, retention |
| `rules/market/merchants.mjs` | Local merchant record, prices, purchase plan, sale/undo, random assortment |
| `market/trade-service.mjs` | `modeFor(actorId)` and `may(action)` on the client and the executor |
| `market/journal-service.mjs` | GM-only journal (`market-journal`), recovery at start, manual resolution, pruning |
| `market/orders-service.mjs` | Player side (place / cancel / confirm price) and GM side (check, run, approve, reject, price, conflict, prune) |
| `market/market-admin.mjs` | GM window "Market administration" (tabs) |
| `market/merchant-service.mjs`, `merchant-admin.mjs`, `merchant-window.mjs` | Local merchants: storage, GM editor, player window |
| `market/reversal-service.mjs` | GM-only reversal of a committed purchase |
| `market/migration2-service.mjs` | One-time migration with backup and report |

## The central transaction path
All bookings (direct purchase, order processing by the GM, local merchant purchase) go through **`runOrder` → `orderFlow`**:
validate → (reserve stock) → book Solar once under the order id → create items → commit. Every step is written to the journal *before/after* the write (`pending → validating → prepared → stockApplied → debitApplied → inventoryApplied → committed`; failures: `rollbackPending → rolledBack`, or `manualReview` when something cannot be undone). The executor serialises everything in ONE queue (`market/intake.mjs enqueue`) and runs each operation id once (`runOnce` + ledger). A merchant passes its own stock hooks (`given`/`hooks`) and uses the same flow.

## Data
| What | Where | Who can write |
|---|---|---|
| Trade mode + exceptions | public `market-state.trade` | GM only (`change()` is a GM door) |
| Quality availability / stock | existing `market-availability`, `market-stock` keyed `<uuid>|<variant>` per market area | executor GM |
| Order requests | actor flag `marketOrders` | the owner (untrusted) |
| Order records (authoritative) | GM journal `market-orders` | GM |
| Order status mirror | actor flag `marketOrderStatus` | GM (display only; never read back by the GM) |
| Transaction journal | GM journal `market-journal` | executor GM |
| Merchants | world setting `market-merchants` | GM only (world setting) |
| Migration backup/report | GM journal `market-backup-v2`, `market-migration-report` | GM |

## Quality variants (no item copies)
The stored result key already is `<itemUuid>|<variant>` per market area (`standard` = Common, otherwise `poor|good|best`). The catalogue lists an item once; `qualities` says which variants exist. A variant has its own price, stage, stock and found/not-found result; the results are rolled once (pre-roll rolls all variants once) and never re-rolled by switching quality, reloading or switching characters.
