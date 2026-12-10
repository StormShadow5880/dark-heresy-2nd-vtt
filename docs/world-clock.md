# Imperial clock (floating window)

A slim dark red and gold bar shows date, time and the mission day with all clock controls in menus. It is **not fixed to the top of the screen any more**: it floats, the player drags it where it covers nothing. Code: `src/module/rules/world-clock.mjs`
(pure, tested), `src/module/ui/world-clock.mjs` (bar, GM dialog), `src/scss/ui/_clock.scss`.

## Time base
**Foundry's world time (`game.time.worldTime`, seconds) is the only clock.** The bar is calculated from it, and the healing timers
(`flags.dark-heresy-2nd.healingTimers.<key>`, Endurance / Invigourate 12 h; First Aid and Seal Wounds work per long rest, see healing.md) store and compare the same value. There is no second clock.
The bar redraws on the `updateWorldTime` hook, which Foundry fires on every connected client (Foundry v14, the project's verified version);
the time jumps use `game.time.advance()`, which only a GM may call, so players cannot change the time.

## Calendar configuration (GM)
The format `145.024.M41` of the design is only a placeholder: no official Imperial calendar is calculated. The GM configures (gear button of the bar):
- the year number, day of the year and time that the **current** world time stands for (it is fixed to the current world time; "anchor"),
- the millennium text (`M41`), days per year (default 365) and the template (`{year}.{day}.{mil}`, numbers padded to 3 digits),
- optionally the mission day: name, text (`Tag {n} der {name}`) and "the mission starts today"; the day counts calendar days from the mission start.
Everything is stored in the world setting `clock-config`.
Without the date dialog the defaults 145 / 24 / M41 at 08:00 apply (world time 0).

## The slim bar (per client)
One dark red and gold capsule (pure CSS and Font Awesome icons, no image files). Left to right:
**Row 1:** hourglass icon · large time · status dot · play/pause · **mode menu** ("RP 1:3 ⌄") · **"+ Zeit" menu** · **rest button** (moon) · gear · « collapse · × close. **Row 2:** the imperial date and the mission with its day ("Tag 12 der Eisencodex"). Players see the time, the status dot and row 2 only.
- **Mission (row 2):** a click opens the context ("An Bord der Eisencodex"); the GM can edit it there.
- **Play/pause:** starts and stops the automatic clock; the dot is green while it runs (or a rest runs), amber when halted.
- **Mode menu:** Normal time (1:1), Roleplay (1:N) and Pause. N is set in the gear dialog (*Roleplay factor*, 2–60, default 3, world setting `clock-roleplay-factor`).
- **+ Zeit menu:** +10 minutes, +1 h, +8 h, +24 h.
- **Rest menu:** short rest (1 h), long rest (8 h), "plan rest …" (opens the rest dialog). While a rest runs, a progress line shows under the bar and the same button handles pause, resume, skip, cancel and the GM decision after an encounter or interruption.
- **Gear:** date, time, millennium, days per year, template, mission day name and text, roleplay factor.
- **Collapse («/»):** reduces the bar to one row: icon, time, dot and the expand button (remembered in `clock-compact`). When a rest needs a GM decision the GM's bar expands by itself.
- **Close (×), scene control hourglass button, Alt+K, setting *Show the imperial clock*:** switch the clock on and off for this client only.
- **Drag** it by any part that is not a button; the place is remembered (`clock-place`) and kept on screen (`rules/clock-dock.mjs`).
- Narrow windows: below 560 px the mission drops out of row 2. *Clock: hide during combat* still works.
- Menus close on outside click and Escape; every button is a real `<button>` with a label or `aria-label`.

## Healing and time
- A time jump **never heals** and never triggers Extended Care: nothing listens to the world time except the display. Rest still happens in the GM's "24 h rest" dialog and First Aid is still rolled.
- The Combat tab of the sheet lists the existing timers with their remaining time (`Endurance (12 h) 5 h 10 min`, ready, or a warning). First Aid and Seal Wounds no longer run on the clock: the Healing panel shows "free" or "tended" per long rest (healing.md).
- Timer states (`timerStatus`): no stored time → ready, nothing shown; **invalid** stored time → shown as "timestamp invalid, ignored", the action may go on with a notice; **set-back clock** (stored time later than the world time) → stays **locked**, labelled "world time was set back", a GM can override; stored times are never rewritten.
- When the world time is set back, the GM gets a warning that lists the characters whose timestamps lie in the future; nothing is healed or changed.

## Manual tests
1. GM and a player: the bar shows the same date/time; only the GM sees the buttons. 2. Press each jump on the GM client: all clients update.
3. Cast Endurance, jump +8 h (still locked, remaining time on the sheet), +12 h (ready). A First Aid stays used until a long rest is finished in the "24 h rest" dialog, however far the clock jumps.
4. Set the world time back (e.g. Simple Calendar or `game.time.advance(-3600)` in the console): warning, locks stay, flags unchanged.
5. Jump time with injured characters: nobody is healed. 6. Narrow window / phone width: bar stays readable. 7. Open each menu (mode, + Zeit, rest, mission day) and use every entry; change the roleplay factor in the gear dialog. 7b. Hide the clock (×, Alt+K, scene control button): it disappears and comes back at the same place. 8. Drag it, reload: it stays. 9. Reduce / open it; start a rest in the pill: the green dot shows.
