# Elite Advances after the creation

Source of the rules: Dark Heresy 2E Core Rulebook (Inquisitor p. 89, Psyker p. 90, Untouchable p. 91), as given for this feature. **Not checked against the
book in this environment.** Code: `rules/elite-purchase.mjs` (rules, pure), `actions/elite-manager.mjs` (request, decision, application), panel "Elite Advances" in the
Development tab. Tests: `test/elite-purchase.test.mjs`, `test/elite-creator.test.mjs`.

## Flow
1. The player opens the advance in the Development tab: cost, every prerequisite with its status (✓ met, ✗ missing, **GM** = decided by the GM), what it gives and what stays manual.
2. "Ask the GM" (owner of the character; a GM too): the request is stored on the character (flag `eliteRequests`: actor, requester, advance, cost, choice, note, status).
   **Nothing is spent and nothing changes until the GM approves.** The GMs get a whispered message. The requester or a GM can cancel a pending request.
3. The GM approves or declines (only a GM; the application runs only on the GM's client), or buys directly ("Grant (GM)", the same path with a request record).
4. At the approval all prerequisites and the XP are checked **again**.
5. Applied once: items first (deleted again on any failure), then **one** actor update books the XP, the values, the advancement log entry (advance, cost, time, GM, choice, corruption roll),
   the request status and the owned advance (flag `eliteAdvances`). A failure leaves the request pending, nothing half-finished; a stored corruption roll is reused, never rolled again.
6. Repeated clicks / double messages / two GM clients: the request is claimed (status `applying`, token) before anything happens, and an owned advance blocks a second purchase (best effort:
   Foundry has no atomic compare-and-set across clients).

## The advances
| Advance | Cost | Automatic prerequisites | Grants | By hand / notes |
|---|---|---|---|---|
| **Inquisitor** | 1000 | Influence 75, choice of a Forbidden Lore speciality | Peer (Inquisition), the chosen Forbidden Lore at rank 1, aptitude Leadership | GM line: the appointment (edict or event) is a decision of the story. Exclusive talents are not free. |
| **Psyker** | 300 | Willpower 40; not an Untouchable; no existing Psyker trait / Psy Rating (conflict, nothing is reset) | trait Psyker, aptitude Psyker, Psy Rating 1 (**2 with the Sanctioned trait**); unsanctioned: **1d10+3 Corruption**, rolled once and stored | no free power; kind of psyker (Bound/Unbound) not changed; Adepta Sororitas Corruption → Insanity is not offered here |
| **Untouchable** | 300 | no Psyker trait, not a Psyker | talent Resistance (Psychic Powers); **Fellowship counts as half, rounded up** (calculated, the stored value stays) | Fellowship 1 for Psy Rating/Psyniscience interaction, no positive psychic effects, Phenomena ignored, +30 vs Perils: **manual**. Not immune to Corruption (FAQ). |
Sister of Battle and Astropath are shown but **not bought here**: their effects and prerequisites are not stored reliably.

- **Sanctioned:** only the real `Sanctioned` trait counts. The background Adeptus Astra Telepathica without the trait is a *conflict* (add the trait first); a character without the background is not sanctioned.
- **Duplicates:** an owned talent / aptitude / known speciality is not given twice (stated at the purchase). A free Forbidden Lore speciality at rank 0 is raised to 1.
- **Wizard:** the free grant (Mystic role, Psyker choice) is unchanged: no cost, no consent. A character made that way (`bio.elite`) counts as owning the advance.
- **Old characters:** nothing is migrated or rewritten; the old `bio.elite` text is read as an owned advance.
- **Aptitudes:** items granted by an approved advance carry `eliteGranted` and pass the aptitude lock.

## Not automatic (documented, shown at the purchase)
Untouchable: Fellowship 1 for psykers' interaction, no positive psychic effects, Psychic Phenomena ignored, +30 against Perils of the Warp (no hook in the current rules). Psyker: powers, kind of psyker,
Sororitas conversion. Inquisitor: the exclusive talents. **Untested in Foundry:** the panel, the dialogs, the whispered request, the chat card, the Untouchable Fellowship display, two GM clients at once.
