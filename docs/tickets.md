# Tickets

A ticket system for the table inside Foundry: bugs, rules questions, wishes and tasks, with history and smart tracking.

- **Who may what** (one tested reducer, `rules/tickets/store.mjs`): everybody creates and comments; the author edits title, text, type and labels of their own tickets and may close (Done) or reopen them; the GM edits everything, sets status, priority and assignee, archives and deletes any comment. The executor GM writes; players only send wishes.
- **Tracking**: *Mine* = created, assigned or watched. Authors, assignees and commenters watch automatically. *Unread* is personal (client setting `ticketSeen`); tickets that already existed when you first opened the system count as read. Notices: new comment, new status, assignment (the GM also gets every new ticket).
- **Data**: one world setting `tickets` (state `{ v, next, tickets }`, each ticket with its `events`). All of it is readable by every client: there is no private ticket and no GM-only note. Limit 2000 tickets; archive keeps a ticket but hides it.
- **Context**: a new ticket carries system and Foundry version, scene, character and active modules (editable only by looking at the ticket, not by the player).
- Texts: plain text with `**bold**`, `` `code` `` and `#12` links; everything else is escaped.

## Without a GM online
A new ticket or a comment is kept on the player's own character (flag `ticketOutbox`, at most 20 wishes, `rules/tickets/outbox.mjs`; the character assigned to the
user, else the first owned character). The player is told that it waits. As soon as a GM client is there (a GM window starts, or a GM logs in) the executor takes
the wishes out of every outbox (they leave the outbox first: nothing runs twice) and puts them through the same reducer as live wishes, with the time they were made.
So who may do what is decided at that moment. The player sees the entry in the tickets only after that. Orders of the Manufactorum wait the same way (docs/manufactorum.md).
