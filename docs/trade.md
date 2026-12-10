# Buying and selling for Solar

Project rules of this software, not Dark Heresy rules. Solar is a whole-number balance on the character (see transfers.md).

- **Buy** (shopping-cart button in the Solar account dialog, opened from the Solar panel of the Gear tab): choose an item with a price from the equipment compendia, a quantity and see the unit price. Players pay the price of the price list; only the GM can confirm another unit price. A summary shows item, quantity, unit price, total price and the balance before → after; only then it is booked.
- **Sell** (coin button on an unequipped item): quantity (at most what the character has) and the price per piece. Players sell at the price of the item; the GM can enter another price. Nothing is deducted for selling.
- Total = quantity × the confirmed unit price. Numbers must be whole and positive; the balance never goes below 0.
- One booking service (`actions/trade-flow.mjs`) for both. The check is made again with fresh data right before the booking. Buy: Solar first, then the items; sale: Solar first, then removal. If the second half fails the Solar booking is taken back ("failed"); if even that fails the status is "inconsistent" and the booking id is shown so the GM can check the Solar log.
- Every booking has an id made when the dialog opens: pressing twice books once (log of the account + in-process lock). The log entry keeps the id, character, item, quantity, unit price, amount and user.
- Items that carry their own state (weapons, armour …) are created as separate items, stackable ones as one item with `quantity` (same rule as the creator, rules/creator-equipment.mjs).
- **Starting equipment** of the creator is free: no Solar is booked (tested).

## Limits
- The buying list is the set of compendium items with a price (src/data/item-prices.yml); items without a price cannot be bought.
- The trade is executed on the client of the user who confirms (it only touches that character); it does not go through the GM executor.
- Not run in Foundry; logic tested in `test/trade.test.mjs`.

## Manual test in Foundry (100 Solar)
1. Buy 3 of an item that costs 20 → 40 Solar, one stack with quantity 3; log shows the entry.
2. Buy 3 of an item that costs 40 → refused, nothing changes.
3. Sell 2 of 5 at the price of the list (15) → +30, quantity 3 left. Try to sell 6 → refused.
4. Double-click "Buy" in the summary → booked once.
5. As GM change the unit price in the dialog → used.
