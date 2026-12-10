# Solar and giving items (project rules, not Dark Heresy rules)

These are project decisions. They are not rules of the Dark Heresy core rulebook and are not documented as such.

## Solar
- The money of a character is one whole number, `system.solar` (player characters only). No coins as inventory items.
- The log of the last 60 bookings is kept in the actor flag `solarLog`: id, kind (income, expense, given, received), amount, who/note, balance after.
- Amounts are positive whole numbers; the balance never goes below 0 (a booking that would do that is refused, nothing changes).
- Every booking has an id that is made when the dialog opens. A booking whose id is in the log is refused, so a double click, a repeated request or a second client cannot book twice.
- Income and expense of the own character are written by the owner (balance and log in one write). A transfer to another character always runs on the active GM client (the player asks through the socket); the GM checks that the asking user may act for the giver. The giver is booked first, then the receiver; if the second half fails, the first is taken back. A retry after a crash between the halves does not credit the receiver twice (their log has the id).
- Sheet: Gear tab, panel "Solar" shows only the balance and one account button; the dialog behind it holds the recent bookings and the buttons Earn, Spend, Buy, Give.

## Items
- `system.quantity` (default 1) on all physical items: a stack of identical pieces. The weight counts the quantity (nested items such as modifications once). The old way (one entry per piece) keeps working.
- Giving: button "Give" in the gear row. Only unequipped pieces of kit change hands (weapons, armour, ammunition, gear, tools, consumables, drugs, force fields, modifications, backpacks). Cybernetics, talents and other non-kit items cannot. The receiver is any player character or NPC the user may see (GM: all).
- Quantity: a whole number from 1 up to what is there. The whole stack moves, or a part is split off. Equal, unequipped items without nested items (same type, name and price) merge into the stack of the receiver; everything else becomes a new entry. The item copy carries its data, flags and nested contents as `toObject()` gives them (equipped is reset, backpack flag reset).
- Order: the receiver gets the pieces first, then the giver loses them; if the second step fails, the first is taken back and the transfer id is released. The id of every item transfer is kept on the giver (last 50), so a repeated request moves nothing.
- Runs on the active GM client like the Solar transfer.

## Limits
- Not run in Foundry; the logic is tested without Foundry with stand-ins for the documents.
- The flag writes are not database transactions; the queue on the active GM client and the ids are the protection. Two active GM sessions at the same instant are not a supported case.
- Whether nested items travel with a copied weapon depends on how the item container stores them (inside the item data, as far as the code shows); check with a modified weapon in Foundry.
- The character creation still names bought equipment "Name (×3)" as separate text; it does not set `quantity` (unchanged).
- Prices (`system.price`) are not used for buying or selling yet.
