# Taking back EP purchases

**This is a rule of this software, not a rule of the rulebook.** Nothing here is quoted from the Dark Heresy rules.

## What it does

In the Advancement Log of the Development tab the GM has a "take back" button for every purchase.

- **Allowed** when no later (not yet refunded) purchase depends on it. The paid EP (the cost stored in the log) are refunded, the advance (characteristic, skill, speciality) is lowered by one and its stored cost reduced, a bought talent or power is removed from the character. All in one write; if it fails the item is restored and nothing else changes.
- **Blocked** when something depends on it. A dialog lists the purchases in the way; take those back first (newest first), then try again.
- The original log line stays, marked "Refunded", and a refund entry (+EP) is added: nothing disappears from the history.
- A refunded purchase cannot be refunded twice. Two rollbacks at the same time on one character are refused.

## What counts as "depends"

Only what can be proven from stored data:

1. A later advance of the same characteristic / skill / speciality (taken back from the top).
2. A later talent whose stored prerequisite text was not unmet before and would be unmet without this purchase (characteristic values, skills, owned talents/items, Psy Rating).
3. A later psychic power whose way through its discipline tree was open and would not be open without this purchase.

Prerequisites the software cannot read (status "manual", e.g. "Weapon Training (any melee)") never block: the GM decides.

## Old entries and other entries

- Entries from before this feature have no purchase record. **No refund is estimated.** The button then opens a manual correction: the GM enters the EP to refund (at most the cost of the entry) and a note. Only the EP and the log change; advances, skills and items have to be corrected by hand.
- Awards, refunds, Elite Advances, creator start entries and the "Other" manual entries are not taken back automatically (an Elite Advance has its own flow). Manual EP entries can be corrected with the manual refund; the trash button still only removes a log line.

## Limits

- Only the GM can take back (project decision).
- Not run in Foundry; the logic and the process (with stand-ins) are covered by `test/xp-rollback.test.mjs`.
- The power dependency uses the discipline tree data only (not the explicit prerequisite text of the power). It is tested with the real project data (`test/xp-rollback-tree.test.mjs`: Manipulate Flame → Spontaneous Combustion, and Inferno with its two alternative ways).
- A purchase whose item was deleted by hand before: the rollback continues and only refunds/lowers.

## Manual test in Foundry

1. Player buys Dodge advance (Skill, e.g. 100 EP) and Agility advance. Note EP used.
2. As GM press "take back" on the Dodge entry: confirm → EP used −cost, Dodge advance −1, entry struck through "Refunded", new refund line.
3. Buy Dodge twice (A, B). Take back A → blocked, dialog lists B. Take back B, then A: both work.
4. Buy a talent that needs Agility 40+ with Agility just reaching it by an advance. Take back the Agility advance → blocked. Take back the talent first (item disappears), then Agility.
5. Take back as a player: button not visible; no change.
6. Old entry (no purchase record, e.g. before update): button opens the manual dialog; 0, empty, a value above the cost are refused; valid amount refunds EP only.
7. Press the button twice quickly / refund the same entry again: second time "already taken back".
