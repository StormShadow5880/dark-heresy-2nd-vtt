# Jams and overheating (weapon state)

Source: GRW p. 148-150, 224 (rules as handed over by the project; no rulebook text is kept here). Code: `rules/weapon-trouble.mjs` (pure), `combat/weapon-clear-flow.mjs` (clearing a jam, no Foundry inside), `combat/weapon-state.mjs` (the Foundry side). Texts: `lang/en.json`, `lang/de.json` (`DH2.WeaponTrouble.*`, `DH2.Stun.*`).

## Rules
- Jam on an unmodified d100 of a ranged attack: 96-100; semi-auto, full auto, suppressing fire 94-100; Reliable only 100; Unreliable 91-100 (also in auto fire). A jam is an automatic miss; the weapon cannot fire until the jam is cleared.
- Reliable and Unreliable together is a data conflict: noted on the card, no jam decided.
- Spray has no attack roll: it jams when a damage die shows a natural 9 (before any modifier); Reliable + Spray never jams.
- Overheats: from 91 the weapon overheats; other jam triggers of that weapon become an overheat. Never both from one event. Own state, not removed by clearing a jam. Overheat in round n: locked in round n (right after the shot) and n+1, fires again from round n+2. Without a running combat: "Cooled" button on the weapon row.
- Overheat damage stays manual; the card spells it out (energy damage = weapon damage, Pen 0, weapon arm or a random arm for a two-handed weapon, drop the weapon as a Free Action to avoid it). No ammunition loss.
- Clearing a jam (weapon row): full action (action account, if on) + Ballistic Skill test without extra modifier. Success: jam gone and the ammunition in the weapon is lost (clip 0), reload afterwards. Failure: jam stays, a new try is possible next round (in the same round: refused, nothing charged). Cancelling the question costs nothing; the tried attempt costs the full action once, whatever the roll brings; the weapon row is the only place that charges.

## Interpretation (not a confirmed special rule)
"Any damage dice" for the Spray jam is read as every die that was actually rolled, so dice that a Tearing weapon discards count too. Only the natural die results count (never a total with constants or modifiers).

## Re-roll, refund, undo
- A re-roll (Fate) first releases the state that the old attack set, then the new result decides anew.
- The refund button of the card (ammunition, Fate) takes back the attack's resources and the state that attack set. The state carries the id of the attack that set it; a state of a later attack, or a jam that was cleared meanwhile, is not touched. A failed clearing try counts as a later change: the jam then stays even if the first attack is refunded afterwards.
- A pure action refund in the action account (dossier) does not touch the weapon state; a test guards that the action account does not know the weapon state. Undo of damage on targets (hits) does not touch it either.
- A weapon that is already held by another event keeps its state; a second event cannot overwrite it.
- Limit: the state is a flag on the weapon item; two clients that click at exactly the same moment are protected only by re-reading the state after the question (and by the busy lock on one client), not by a server-side lock.

## Stun Attack
- Tie: 1 Fatigue, calculated duration 0 rounds, no stun state, no invented minimum; the GM may correct it by hand.
- Compared value (GRW p. 224: Toughness Bonus + armour points on the head), built from its parts and shown on the card: Toughness Bonus (once), worn armour on the head (highest piece), Machine / Natural Armour level (the larger of both, they do not stack), other armour points (worn cybernetics). The two traits are counted as head armour by the existing armour calculation (`_computeArmour` adds the level to every location). Only the Natural Armor text names "all locations"; the Machine text names no location, so for the head this is an OPEN question (see docs/stunned-and-shocking.md). Whether the printed rulebook says the same for the head is not checked here (no rulebook text in the repository); the GM can change the trait values.
