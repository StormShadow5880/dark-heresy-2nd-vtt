# Manufactorum 2.0: GM guide

Everything below is GM-only. Menu path: **Imperial Clock → trade switch / scales button**, or **Manufactorum → "Market administration"**.

* **Open / close trade:** on the clock, next to the place line, pick *Trade closed / Orders only / Trade open*. It belongs to the active place and falls back to *closed* when you change the place or start a new visit.
* **Orders only:** pick *Orders only*. Players can browse and place orders (nothing is booked). *Trade open* without a GM window counts as orders-only automatically.
* **Process all orders:** Market administration → **Orders** → **Check all** (dry run, writes statuses only) → **Run all valid**. A dialog shows how many orders and the total Solar; each order is checked again right before it is booked. Conflicting, price-changed and approval orders are skipped.
* **Resolve conflicts:** **Conflicts** tab. Several orders for the same limited stock or more Solar than a character has: there is no priority by order or time. Press *Serve <name>* for the one you choose (the others stay conflicts and can be rejected with *Reject all*), or leave them for later.
* **Requisition requests:** **Special requests** tab (or Manufactorum → Requests): *Approve* makes the character roll Influence (original availability + quality modifier); success issues a one-time release for that character, item, quality, quantity and visit.
* **Adjust a price:** *Adjust price* on an order names a new unit price; the player sees "Price changed" and must accept it before it can run.
* **Exceptions:** **Overview** → pick a character and a mode → *Grant exception*; *Withdraw* removes it. It ends with the place change.
* **Create a local merchant:** **Local merchants** tab → *New merchant*, set name, portrait, price factor, access (all / selected characters), optional budget, distance check and token binding (select a token on the scene, *Bind selected token*).
* **Add items:** drag items into the assortment box (compendium, item browser, Manufactorum, sheets), or *+ Item*; per row set quality, quantity / unlimited, price (automatic / fixed final price / free), per-character limit, note; *Random assortment* shows a preview first; *Save*.
* **Open for selected players:** set *Access* to *Selected characters*, pick them, *Save*, then *Open for players*. *Close trade* closes it; *Preview for players* shows the player window without buying. A merchant works while the global trade is closed, needs a GM window to sell, and has its own independent stock.
* **Correct a failed transaction:** **Transactions** tab. *Needs review* entries show their steps; after fixing the data by hand press *Corrected by hand* (or *Is fine*). A committed purchase can be *Reversed* (items out, Solar back, stock back) if the items are still unchanged.
* **Data cleanup:** **Settings** → *Data cleanup* shows what would be removed (finished orders after 30/7 days, finished transaction details after 30 days) and asks first. Open orders, conflicts and unclear transactions are never removed.
* **Max open orders per character:** Settings tab (default 20).
