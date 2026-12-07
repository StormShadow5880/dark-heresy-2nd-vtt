# Jams and overheating (weapon state)

Source: GRW p. 148-150, 224. Implemented in `rules/weapon-trouble.mjs` (pure, tested) and `combat/weapon-state.mjs` (Foundry part, not run in Foundry yet).

- Jam on an unmodified d100 of a ranged attack: 96-100; semi-auto, full auto, suppressing fire 94-100; Reliable only 100; Unreliable 91-100 (also in auto fire). A jam is an automatic miss and the weapon cannot fire until cleared.
- Reliable and Unreliable together is a data conflict: noted on the card, not decided.
- Spray has no attack roll: it jams when a damage die shows a natural 9 (Reliable: never). Assumption: all rolled damage dice count, also dice a Tearing weapon discards.
- Overheats: from 91 the weapon overheats; other jams of that weapon become an overheat. Never both from one event. Own state, not removed by clearing a jam. Locked in round n+1, fires again from round n+2 (without a running combat: "Cooled" button on the weapon row).
- Overheat damage stays manual, the card spells it out (energy damage = weapon damage, Pen 0, arm: weapon arm or random for two-handed; drop the weapon as a free action to avoid it). No ammunition loss.
- Clearing a jam (weapon row button): full action (action account, when active) + Ballistic Skill test. Success: jam gone, ammunition in the weapon lost, reload afterwards. Failure: still jammed, next try next round. Cancelling the dialog costs nothing; the weapon row is the only place that charges.
- Re-rolling or refunding an attack removes the state that attack caused.
- Stun tie: 1 Fatigue, calculated duration 0 rounds, no stun state; the GM may correct it by hand. Head armour total = Toughness Bonus (once) + armour on the head + Machine/Natural Armour trait level (the larger one), which are armour points.
