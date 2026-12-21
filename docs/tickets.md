# Tickets

A ticket system for the table inside Foundry: bugs, rules questions, wishes and tasks, with history and smart tracking.

- **Who may what** (one tested reducer, `rules/tickets/store.mjs`): everybody creates and comments; the author edits title, text, type and labels of their own tickets and may close (Done) or reopen them; the GM edits everything, sets status, priority and assignee, archives and deletes any comment. The executor GM writes; players only send wishes.
- **Tracking**: *Mine* = created, assigned or watched. Authors, assignees and commenters watch automatically. *Unread* is personal (client setting `ticketSeen`); tickets that already existed when you first opened the system count as read. Notices: new comment, new status, assignment (the GM also gets every new ticket).
- **Data**: one world setting `tickets` (state `{ v, next, tickets }`, each ticket with its `events`). All of it is readable by every client: there is no private ticket and no GM-only note. Limit 2000 tickets; archive keeps a ticket but hides it.
- **Context**: a new ticket carries system and Foundry version, scene, character and active modules (editable only by looking at the ticket, not by the player).
- Texts: plain text with `**bold**`, `` `code` `` and `#12` links; everything else is escaped.
