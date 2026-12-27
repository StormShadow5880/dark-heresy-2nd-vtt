# Manufactorum 2.0: migration

Runs once per world, on the executing GM ~6 s after `ready` (setting `marketMigration2`, version 1). **Idempotent and non-destructive.**
1. **Backup** of the stored market state, availability results and stock into the GM journal (`market-backup-v2`, keyed by time).
2. The stored market state gets `trade: { mode: 'closed', exceptions: [] }` (readers add it anyway; this writes it down). After the update **the trade is closed** until the GM opens it.
3. Waiting orders of the old queue (actor flag `marketQueue`) become unbinding orders (`marketOrders`), one per line, quality kept (else Common). The old flag stays untouched; an id is migrated once.
4. A report is stored in the GM journal (`market-migration-report`) and written to the console.

**Not migrated, not needed:** stored availability / stock results (their keys already are `<uuid>|<variant>`), items (quality stays in `system.craftsmanship`), Solar logs, history.
**Behaviour change to know about:** item prices/stages for Best items are now ×5 / +3 (was ×4 / +4). Stored results for Best variants keep the stage that was rolled; re-roll the market (GM "Roll market") to get the new stages.
Re-run manually: `game.dh2Market.migrate2({ force: true })` (takes a new backup first).
Startup also looks at unfinished transactions once (`recoverPendingTransactions`) and silently checks open orders (no booking, no pop-up).
