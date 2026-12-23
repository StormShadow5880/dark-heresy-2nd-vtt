# Source audit: psychic powers (Chrono and others)

**Method and limit.** The audit reads the data of this repository (`system.source`, git history, docs). The official books are not available in this environment: **no page number could be checked against a book.** What follows is what the data proves, and what it does not.

## Chrono (Time Shift, Temporal Stasis, Chronological Removal, Stop Time, Slow Time, Chrono Shield, Chrono Shift, Time Warp, Temporal Crush, Chronosphere)
- All ten have an **empty `source`**, XP cost 0 and a generic icon. Every confirmed power of the compendium has a book and a page (DH2 core: Biomancy pp. 200-202, Divination 203-205, Pyromancy 206-208, Telekinesis 209-211, Telepathy 212-214; the other sources are listed below).
- The core rulebook's disciplines in the data are exactly those five; "Chrono" is not among them. No rulebook and page for the Chrono powers is known to the project: **they are unconfirmed.** (An earlier remark that Time Warp came from "DH2" was wrong; the data never said so.)
- They were added in one commit (`eaecf21`, message "Clock pill: ...", unrelated to psychic powers) without a source note. The wording of Time Warp is a copy of Warp Speed (core rulebook p. 202) with a second option added; that points to a house or fan-made list, not to a book. This is an inference, not a proof.

**What was done:** `system.source` is now `UNCONFIRMED: no official rulebook and page found`. For such powers (`rules/source-status.mjs`, rule: source starts with "UNCONFIRMED") nothing is automated: no Active Effect, no sustained accounting, no targeting plan, no damage roll; the power card says so. The test of the power is still rolled, the text stays, the GM decides. The Time Warp effect entry was removed. Items stay in the compendium (nothing is deleted); a GM can allow them as a house rule by replacing the source text.

## Other content that is not an official DH2 rule
- `Seal Wounds` (Biomancy): source "House rule" (labelled correctly, origin `house`).
- Psychic power sources that are **not DH2**: DH 165-175 (probably first edition: the data cannot say), RT 165-172 (Rogue Trader), ITS 193-196, TNP 93-95, ToF 57-61. The pack builder does not take them as `dh2` (origin `unknown`).
- **Inferred, not proven:** "EWI n" and "EBY n" (Enemies Within / Enemies Beyond, DH2) are read as DH2 from the abbreviation only (`scripts/item-origin.cjs`, `docs/macharian-requisition-guide.md`). Please confirm.
- Talents and weapons carry "PG n CB/EI/EO/EB" sources: these were not checked against the books either.
- No source at all (origin `unknown`, nothing claimed): armour, tools, traits, weapon modifications, cybernetics, ammunition (59 ammo entries are generated from the weapon data). The Imperium Maledictum items carry their IM page in `docs/im-equipment.md`, the Macharian Requisition Guide items the guide.
