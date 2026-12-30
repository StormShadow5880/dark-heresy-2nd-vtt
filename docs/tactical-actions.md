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

## Phase 3 (Kernregel-Korrekturen) – Stand
- **Killing Strike:** umgesetzt. Im Kampf wird es einmal am Zugbeginn deklariert (1 Fate, nur solange noch keine Aktion gebucht ist), gilt dann für alle eigenen Nahkampfangriffe der Runde ohne weiteres Kästchen und ohne weiteres Fate (Flag `killingStrike` am Combatant, Re-Roll gibt Fate und Flag zurück). Schutzfelder bleiben wirksam. Außerhalb eines Kampfes verhält es sich wie bisher.
- **True Grit, Hammer Blow:** gegen den Code geprüft, entsprechen bereits der v3-Vorgabe (nur neuer kritischer Schaden um TB, min. 1; halber StB aufgerundet als Durchschlag plus Concussive 2). Keine Änderung.
- **Combat Master:** im Code gibt es keine Überzahlboni, die man unterdrücken könnte; nichts zu ändern, bis solche Boni existieren.
- **Takedown, Whirlwind of Death:** nur als reine, getestete Regelmodule (`rules/tactical/melee-talents.mjs`), **nicht** an Dialoge angeschlossen.
- **Waffenausbildung (nur Hinweis):** Im Waffen-Angriffsdialog erscheint eine Zeile, wenn die Gruppe (z. B. Las), bei Heavy zusätzlich Heavy, bei Exotic die konkrete Ausbildung fehlt („−20 einmalig, nichts angewendet“). Es wird nichts verändert. Unbekannte Waffentypen und unbewaffnete Angriffe zeigen nichts. Erkennung nur über die Talentnamen (Übergang).
- **Nicht umgesetzt:** Frenzy-Details, Daemonic/Undying, Warp Lock, Unnatural global in `rollCheck`, Sheet-Ableitungen. Die 37 Erweiterungstalente sind unverändert.
