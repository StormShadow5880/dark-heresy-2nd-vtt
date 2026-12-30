# Taktische Aktionen (Hausregeln) – Stand der Umsetzung

Branch `claude/combat-actions`. **Nichts davon wurde in einem echten Foundry geprüft**; geprüft sind nur Regelmodule (Tests), Syntax und Build.

## Einstellungen (Welt)
`Tactical Actions: Interaction Attack`, `…: Analysis`, `…: Binaric Screech for player characters`, `…: the GM checks the plausibility` (alle standardmäßig an). Die NPC-Fähigkeit Binaric Screech hängt nicht am Spieler-Schalter.

## Ablauf
1. Eintrag unter „Halbe Aktionen“ (HUD-API `actions(actor)` / Blatt-Liste) – startet den Dialog, bucht nicht nur Kosten.
2. Optional SL-Karte **Allow / Adjust / Refuse** (Schwierigkeit bzw. Modifikator, Begründung), Antwort geht nur an den Anfragenden.
3. **Genau eine** Buchung (`bookAction`, Operations-ID): Halbe Aktion, Unterarten Attack **und** Concentration. Harte Konflikte (zweite Attack-/Concentration-Aktion, taktisch + Attack/Aim) sperren Spieler in beide Richtungen; die SL kann mit Begründung eine Ausnahme setzen (im Log vermerkt).
4. Wurf, Unnatural-Grade (nur bei Erfolg, ⌈X/2⌉), Infused Knowledge (+1 bei Scholastic/Common Lore, nicht Forbidden Lore), Stufe 1–2 / 3–4 / 5+.
5. Ausführung nur im aktiven SL-Fenster (`runOnce`): Wirkung wird einmal je Ziel in `Combat`-Flag `tactical` gespeichert; Chatkarte nennt die Regel.
6. Wirkung: Angriff (`roll-data.mjs`, Eintrag `tactical: …`), Verteidigung (Angriffskarte, Hinweis + Bonus auf Dodge/Parry), Durchschlag (`damage-data.mjs`, flach je Treffer).
7. Ablauf: beim Zugbeginn der Quelle in einer späteren Runde (`sweepTactical`); Entfernen von Quelle/Ziel beendet sofort; Kampfende löscht das Flag mit dem Kampf.

## Binaric Screech
Punktwahl per Klick (≤ 30 m, Sichtlinie, Szeneneinheit muss Meter sein, sonst Platzierung von Hand), Radius = INT-Bonus in m, ein d10 für das Feld, Zerfall Dead → Major → Minor am Initiativeplatz des Nutzers, Region auf der Szene, Abklingzeit 1d5 Runden ab dem Versuch („Ready from round N“), SL-Knöpfe *Check affected / Correct level / End field*. Das Talent ist ein Hausregel-Talent (Stufe 3, INT 45, Tech-Use +20, Mechanicus Implants).

## Bekannt offen / nicht verifiziert
- Argon-HUD-Adapter nicht im Repo: die API liefert die Einträge, der Adapter muss `actions(actor)` und `takeAction` nutzen.
- Haywire-Malus auf Tests/Bewegung und Fatigue werden über `fieldAt()` angeboten, aber **nicht** in alle Würfe eingehängt; bestehende Haywire-Waffen sind nicht auf den gemeinsamen Resolver umgestellt.
- Die 37 Erweiterungstalente sind unverändert gesperrt.
- Weitere Kernregel-Einträge der v3-Matrix (Takedown, Killing Strike, Whirlwind …) sind in dieser Version **nicht** umgesetzt.
