# Treasure board

Shared loot of a scene: all players and the GM see ONE board live; players only **mark** what they want, the GM decides disputes and closes the board, only then items and Solar are handed over. (Quality of life of the system, no rule of the core rulebook.)

## Flow

1. **GM** selects the tokens of the defeated enemies on the scene, opens the treasure board (scene tools, token tools, sack icon; or `game.dh.loot.open()`), clicks *New treasure board* and *Add from selected tokens*. The board shows the real equipment of the tokens grouped by token; money is added as an amount (*Add amount*). Until the GM clicks *Open for everyone* the board is a **draft** only the GM sees.
2. **Open for everyone**: the board opens at every connected client. A player who joins later gets a notice and the sack icon.
3. **Players** choose their character (only their own; characters of players that are not connected cannot take part) and **mark** lines (*Mark* / *Withdraw*). Several marks on one line = *disputed*. For money every character enters what it takes (*You take* / *Enter*); the sum of all entries never exceeds the pool; the rest stays on the board.
4. **GM** decides disputed lines (*GM decides*: choose the character), can **split** a stack (e.g. 5 grenades into 2 + 3), remove lines, change the pool. *Close the board* is only possible when no line is disputed.
5. **Close**: items are copied into the inventories of the winners, the money is booked as income on the Solar account, a **summary card** goes to the chat (who got what, what nobody took) and the board is stored in the GM-only journal **Dark Heresy: loot log (GM only)** as the protocol (also shown in the window, GM only).

## What is on the board

- Physical item types only (weapons, armour, modifications, ammunition, gear, tools, consumables, drugs, force fields, backpacks). Traits, talents, powers, injuries, implants and the like never. Weapons that are no goods (`market.tradable = false`, e.g. Improvised, Unarmed) are skipped.
- A **loaded weapon** becomes two lines: the weapon (with its modifications, **without** ammunition, clip set to 0) and an own **ammunition line** under it ("n rounds loaded"). Nothing is counted twice; the weapon and its ammunition can go to different characters.
- The items are a **snapshot** taken when the tokens are added; the source tokens are **not changed** (nothing is removed from the enemies); they get the flag `looted` so the GM is warned before looting them twice.
- No lines without an item (clues, tasks): not allowed.

## Safety

- The open board is one world setting; only the executor GM writes it (`gm-executor`). Players send requests (mark, withdraw, money); the executor checks that the sender owns the character and that the board is open.
- Handing over is **idempotent**: every handed-over item carries the flag `lootLine` and every delivered line / payment is saved at once; closing again after a failure never gives anything twice (Solar bookings have an id).
- Module switch *Treasure board* in the system settings; an open board stays stored when it is off.

## Random loot per enemy type

- Compendium **Loot tables** (RollTables, folder *Tables*): eleven types (Human, Soldier, Gang, Noble, Adept, Mutant, Chaos cultist, Daemon, Machine, Xenos, Beast; d100). The content is in [`docs/loot-tables.md`](loot-tables.md), generated together with the pack by `scripts/loot/gen.mjs` (checks that every item exists in its compendium; odds follow the availability of the item). Every result carries `flags.dark-heresy-2nd.loot` (`none` | `money` formula | `item` pack, name, quantity formula). **House rule**: the rulebook has no loot tables; the amounts are a proposal of the project.
- **Loot type of an NPC**: field `system.lootTypes` (several allowed), set by the GM in the NPC sheet (overview, below the GM notes). While nothing is chosen the **suggestion** counts: from traits (*Daemonic*, *Machine*, *Bestial* / *Quadruped* / *Natural Weapons*) and the faction (xenos, cult / chaos), else *Human*.
- **Roll random loot** (board, GM): for every selected token the tables of its types are rolled; **Troop 1, Elite 2, Master 3 rolls** per type (the role of the NPC); items are lines of their own (*<token> (random)*), money is added to the pool.

## Not yet (planned)

Room loot per scene (one table per scene), damaged loot (markers; still to be decided).

## Window (redesign)

- One window for GM and players; the view comes from Foundry (GM / player with a fixed character / watcher). No demo switch.
- **Fixed character**: a player acts only as `game.user.character` at the moment the board is opened (frozen in `board.players`). Late joiners are added by the executor; existing seats never change.
- All changes go through `applyOp` (`rules/loot/board.mjs`, pure, tested): players may only `claim`, `unclaim`, `money` (for their own seat); everything else is GM-only; the executor GM writes.
- The window is built once from five regions (`loot-html.mjs`, pure, tested); only changed groups / rows are replaced, so scroll, focus, folded groups and typed input stay. Animations come from `diffBoards` (never from a repaint) and are off with Reduced Motion.
- A closed board keeps its lines (without the item data) and shows the seal *VERTEILT* until the GM starts a new board.
- Not verified without Foundry: multi-client live play, GM handover, read-only item sheet for players, tooltip look. Fixture screenshots (rendered from the real HTML builder and CSS, not from Foundry) were compared with the supplied design.

## Damage of the loot (house rule)

When enemies are salvaged, every item gets one stored D100 roll by the cause of death (intact / damaged / destroyed). The old *wear* system (craftsmanship steps) is replaced; markers of old boards stay readable and can still be taken back by the GM. See [`rules/loot-damage-and-critical-npcs.md`](rules/loot-damage-and-critical-npcs.md).
