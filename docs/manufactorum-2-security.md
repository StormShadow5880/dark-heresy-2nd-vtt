# Manufactorum 2.0: security boundaries

**Foundry has no server-side validation of module logic.** The system runs in every client; the only authority is a GM client. The design therefore is: *never trust a player client, re-check on the executing GM client.* This is a mitigation, not authentication.

## What is enforced
* Every player request reaches the executor through ONE door (`market/intake.mjs`): form cleaning (`guard.mjs`), module on, **trade mode checked again**, same market stamp, one serial queue, each operation id once.
* The executor re-reads item, quality, price, right to buy, stock and Solar. Quantity, item uuid and quality are the only things taken from a request. A quoted price is only compared (price changed → the player must agree again).
* Order requests (flag `marketOrders`) are cleaned by `cleanRequest`: a client-written status, price, release, stock or transaction field is dropped. The authoritative status lives in the GM journal; the mirror on the actor is display-only and never read by the GM.
* Merchant records are a **world setting**: only a GM can write them. Players only send `{merchantId, rowId, quantity}`.
* Transactions are journaled step by step; recovery at start never repeats a booking by itself; unclear cases go to `manualReview`. Reversal is GM-only with pre-checks.
* Players never receive other players' orders, the GM journal or private market modifiers (private halves live in a GM-only journal).

## What cannot be enforced
* A player with a modified client can forge the `userId` of a socket message. The executor checks that the claimed user owns the character, but a user id is not a login. Treat this as protection against accidents and casual tampering, not against a determined cheater at the table.
* A player can change their own `marketOrders` / `marketOrderStatus` flags. The GM ignores the mirror and re-checks every order, so this changes nothing but their own display.
* Without a GM window nothing can be executed (by design): orders wait, merchants are read-only.
