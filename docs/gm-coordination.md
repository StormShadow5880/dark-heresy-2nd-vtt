# Several GM windows: who executes, and never twice

Shared work (Solar and item transfers, trades, automatic condition effects, timers, opposed exchanges, healing cards, damage undo,
migrations) runs on exactly one GM window, not on "the active GM user". Two browser windows of the same GM are two clients.

## Who executes
Every GM window announces itself (`presence`, every 5 s, `hello` at the start, `bye` when closing). From the windows heard of in the last
15 s every window computes the same executor: smallest (user id, start time, window id). A window that is not heard of any more drops out.
`isExecutor()` (actions/gm-executor.mjs) replaces the old "active GM" test everywhere. Before the coordination runs (start of the world) it falls back
to Foundry's active GM.

## Exactly once
- Every operation has an id (transfer id, trade id, request id). A world setting (`operationLedger`) holds the state per id: started, done, failed.
- `done` → a repeated request does nothing. `started` → another run waits; after 30 s without an end it is **unclear**.
- Players (and a second GM window) send requests with their id; the sender sends again (up to 3 times, every 4 s) until the executor confirms,
  so a request that arrived while the executor window was reloading is not lost. The ledger makes the repeats harmless.
- A refused or cleanly failed run is marked `failed` and may be used again with the same id; a thrown error too.
- Inside one window the operations run one after the other (queue) and the same id is never run in parallel.

## When the executor disappears in the middle
The operation is **not repeated blindly**: it may already have been booked. After 30 s it is shown as "unclear" (warning at the start of a GM window and in the Party overview), the GM looks
at the character and chooses "It was booked" or "It was not booked" (the latter allows a new request).

## Limits
- The ledger is a world setting written by the executor. Two windows that wrongly both believe to be executor (messages lost) are only
  stopped by the ledger when its write has reached the other one; the transfers additionally keep their own once-per-id marks in the documents.
- Not run in Foundry; tested on a fake network (`test/gm-executor.test.mjs`).

## Manual test in Foundry
1. Open two windows as GM (same user). Only one works as executor: give Solar from a player → booked once, the chat card appears once.
2. Reload the executor window while a player sends Solar → after a few seconds the request is confirmed and booked once.
3. Close the executor window right after clicking (hard to hit): the next window shows the request as unclear after 30 s or books it once; never twice.
