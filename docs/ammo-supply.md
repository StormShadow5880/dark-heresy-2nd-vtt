# Ammunition supply

Ammunition is bought as a stock of **rounds**, assigned to **one weapon**, and every attack takes its rounds from the clip of that weapon.
Reloading refills the clip from the stock. Rounds only move between stock and clip: none are lost or doubled (tested, `test/ammo-supply.test.mjs`).

- **Buying (Manufactorum):** one purchase unit is a **pack**: `system.pack` rounds, else the magazine size of the item, else 10. The price is per pack.
  A first purchase creates a stock item (`system.stack = true`, `system.stock` = rounds); a later purchase of the same type adds to it.
  The inventory shows the rounds ("24 rounds").
- **Assigning:** reload button of the weapon (sheet or HUD) -> *Assign <ammunition>*. Only stocks that fit the weapon are offered (the compatibility of the
  ammunition item: weapon name, type, name part). Changing the assignment returns the rounds of the clip to the old stock first.
- **Shooting:** the existing clip count goes down per attack (burst and full-auto take their rounds as before). The loaded type is a copy of the stock item,
  so its effects (damage, penetration, specials) apply as before.
- **Reloading:** *Reload from the supply* fills the clip up to its size from the stock, as much as the stock has (a message tells if the stock is empty).
  *Unload* puts the clip back into the stock. Another type loaded in the weapon goes back first (to its stock, or an old magazine to the inventory).
- **Old characters:** nothing is rewritten. Old magazines work as before. A character that owns a stock can no longer refill the clip for free (only the GM keeps
  "refill the clip"); a character without any ammunition item keeps the former free refill.
- **Damaged or destroyed** ammunition (item condition) cannot be loaded.

Not in this step: selling ammunition back by rounds, splitting a stock between two weapons, a limit of the weight of ammunition.
