# Spielerübersicht (SL)

Szenenwerkzeug „Player overview“ (Token-Leiste, nur SL). Nur lesend.

- **EP:** je Charakter gesamt/ausgegeben/frei, Aufschlüsselung nach Kategorie, Einzelkäufe. „Nicht im Protokoll“ = Differenz zwischen „ausgegeben“ am Bogen und der Summe des EP-Protokolls (von Hand geänderte Werte).
- **Solar:** Kontostand, Einnahmen, Ausgaben (Marktkäufe / sonstige), Überweisungen, Buchungen. Das Solar-Journal hält nur die letzten 60 Buchungen; bei voller Liste weist die Übersicht darauf hin.
- **Ausrüstung:** nach Typ gruppiert. Startgegenstände sind markiert (Item-Flag `startItem`, gesetzt von der Charaktererschaffung); bei früher erstellten Charakteren fehlt die Markierung.
- **Kopieren:** Text der Übersicht in die Zwischenablage.

Quellen: `xpLog`, `solarLog`, Items, `creator.startSolar`. Berechnung: `src/module/rules/overview.mjs` (getestet).
