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

## Not yet (planned)

Random loot tables per enemy type (compendium), room loot per scene, damaged loot (markers). See the concept in the session notes.
