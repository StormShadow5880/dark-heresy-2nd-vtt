# Conditions with source and ending (Burning, Bleeding, Stunned, Unconscious)

Rules as handed over by the project (GRW p. 243; p. 149 Shocking; p. 224 Stun), no rulebook text is kept here. Code: `rules/conditions.mjs` (pure), `combat/condition-flows.mjs` (duties and tries, no Foundry inside), `combat/conditions.mjs` (Foundry side), `combat/condition-list.mjs` (list for the sheet), `ui/condition-dialogs.mjs`. Texts: `lang/en.json`, `lang/de.json` (`DH2.Conditions.*`).

## Model
A condition is an Active Effect with the flag `condition = { id, source: { kind, label, ref }, end }`.
- `id` is stable: `burning`, `bleeding`, `stunned`, `unconscious` (not the translated name). It is read from the flag, then from a core status of the effect, last from the old hand-typed English name ("Burning", "Bleeding", ...). Once at the first start the GM client stamps the flag onto such hand-typed effects.
- `source`: what caused it (weapon, power, critical damage, Stun Attack, fatigue, by hand, other) and a free text.
- `end.type`: `fixed` (a number of own turns, or minutes on the game clock), `test` (ends by a test or an action: Burning, Bleeding), `manual` (the GM or the player removes it). Nothing ends "after one round" by itself.

## Rules in the system
- **Burning**: no duration. At the start of the own turn, once per round and character, however many Burning effects there are: Willpower test (+0) shown on the card (failure: only flailing, a full action), 1d10 Energy damage to the body that ignores armour but not the Toughness Bonus, and 1 Fatigue. Put out: lie down + Agility test (-20) as a full action (button in the condition list): one try per round, charged once in the action account, success ends all Burning effects.
- **Bleeding**: no duration. 1 Fatigue at the start of the own turn, once per round and character, however many Bleeding effects there are. Several Bleedings do not add up (a second one is refused). One Medicae test (-10) per round as a free action by the character or another character of the combat (button in the list): success ends all Bleeding effects; no action charged.
- **Stunned**: no actions and no reactions (shown on the card; the system does not block the dice). The duration always comes from the cause: a Stun Attack that stuns for N rounds creates the condition for N turns of the target (implementation choice: the own turns of the target are counted; at the start of each of its turns one is lost, after the last one the condition ends). A tie in the Stun Attack gives 1 Fatigue and no condition. If the duration is unknown the GM or player chooses a duration or "by hand" when adding it; a Stunned condition without duration stays open and is marked. Several stun effects run side by side; the turn is lost once.
- **Unconscious**: duration of the cause; without one 10 minutes on the game clock (the world time, same as the healing timers). The condition ends by itself when the time is over. The fatigue unconsciousness keeps its own timer and rules (docs/fatigue.md); no second condition is created for it.
- The Stunned attack bonus (+20 for Weapon Skill/Ballistic Skill attacks against the character) is only shown in the hint, not calculated into attack rolls.

## Protection against double application
- The duties at the turn start run on the active GM client only. Each duty is claimed once per round and character in the combat flag `conditionClaims` before it is applied; a turn that is entered twice (turn moved back and forth) or a second GM client finds the claim taken. Old rounds are dropped from the claims.
- Treating and putting out are asked of the GM through the socket and run one after the other (queue); each is claimed once per round and character, and protected against a double start by a busy lock. A cancelled dialog changes nothing. The extinguish attempt that is made costs the full action once, whatever the roll brings.
- Limit: the claims are a flag write, not a database transaction. Two active GM sessions at the very same instant are not a supported case; the active GM (the first active one) alone does the work.

## Corrections
The GM can change the source and the ending of every condition (pen button) and end it (hourglass button) at any time. Players can add conditions to their own character and use the Treat and Put out buttons.

## Not automated
Shocking and other effects that stun (the Toughness test and the number of rounds from degrees of failure): the card text stays a hint, add the condition by hand with the duration. Critical damage texts that say "Stunned" or "Blood Loss" are texts only. The Medicae mechadendrite, the talent The Hard and the Stun Attack through the simple (non-targeted) roll are not wired. Stunned does not stop the character from rolling, and Unconscious does not remove the token.
