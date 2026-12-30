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
- **Haywire (angebunden):** Im Feld erhalten Waffenangriffe mit klar technischer Waffe (Las, Bolt, Plasma, Melta, Power, Chain, Shock, Flame, Launcher, Solid Projectile) und Tech-Use-Proben −10 (leicht) bzw. −20 (stark), einmal je Wurf, als eigene Zeile `haywire`. Tote Zone: nur ein Hinweis, die SL entscheidet. Unbekannte Waffentypen (Force, Exotic …) zeigen nur eine Zeile; Primitive/Low-Tech/Granaten/Sprengstoff sind unberührt; ein Flag `haywire` (`affected`/`unaffected`) am Item überschreibt die Einstufung. Fatigue: In der Toten Zone erhält ein Träger von Kybernetik zu Beginn seines Zuges 1 Fatigue, höchstens einmal je Runde. **Offen:** Servo-Bewegung (−1/−3/1) ist als Regel vorhanden, aber nicht an die Bewegung angeschlossen; bestehende Haywire-(X)-Waffen und Granaten erzeugen noch kein Feld (nur ihren bisherigen Chattext).
- **Deutsche Texte:** `tactical/texts.mjs` übersetzt bei deutscher Oberfläche alle Ausgaben der taktischen Aktionen (Einstellungen, Dialoge, Chat, Hinweise); unbekannter Text bleibt englisch. Die Namen der Aktionen in den Listen (z. B. „Analysis“) bleiben als Schlüssel englisch.
- Die 37 Erweiterungstalente sind unverändert gesperrt.

## Phase 3 (Kernregel-Korrekturen) – Stand
- **Killing Strike:** umgesetzt. Im Kampf wird es einmal am Zugbeginn deklariert (1 Fate, nur solange noch keine Aktion gebucht ist), gilt dann für alle eigenen Nahkampfangriffe der Runde ohne weiteres Kästchen und ohne weiteres Fate (Flag `killingStrike` am Combatant, Re-Roll gibt Fate und Flag zurück). Schutzfelder bleiben wirksam. Außerhalb eines Kampfes verhält es sich wie bisher.
- **True Grit, Hammer Blow:** gegen den Code geprüft, entsprechen bereits der v3-Vorgabe (nur neuer kritischer Schaden um TB, min. 1; halber StB aufgerundet als Durchschlag plus Concussive 2). Keine Änderung.
- **Combat Master:** im Code gibt es keine Überzahlboni, die man unterdrücken könnte; nichts zu ändern, bis solche Boni existieren.
- **Takedown (angeschlossen):** Im Angriffsdialog erscheint bei einem Nahkampf-Standardangriff oder Charge ein Kästchen (nie vorgewählt). Auf der Angriffskarte wird nach der normalen Abwehr der hypothetische Schaden nach Rüstung/Durchschlag und Widerstandsbonus berechnet: bleibt bei einem Treffer ≥ 1 übrig, entstehen **keine Wunden** (auch keine Fatigue/kritischen Schaden dieses Treffers), das Ziel würfelt Toughness ±0; bei Misserfolg Stunned (1 Runde) und Prone. Bei 0 Rest-Schaden wirkt der Treffer normal, keine Probe. Die Karte nennt Rest-Schaden und Probe. Der −20-Malus der regulären Stun-Aktion bleibt davon getrennt (unverändert). Die Seitenzahl der Quelle ist im Regeltext nicht belegt und steht daher als „Core Rulebook“.
- **Whirlwind of Death (angeschlossen):** Eintrag in der Aktionsliste (nur mit dem Talent). Die als Ziel markierten Feinde gelten als gebunden (die Nähe wird nicht gemessen, die SL prüft); bei mehr als WSB Zielen wählst du vorab. Die Halbe Aktion wird einmal gebucht; die Einzelangriffe (Standardangriff, dieselbe Nahkampfwaffe, je Feind einer) laufen im normalen Angriffsdialog und kosten nichts mehr (Flag `whirlwind` am Combatant, am Zugende wertlos).
- **Waffenausbildung (nur Hinweis):** Im Waffen-Angriffsdialog erscheint eine Zeile, wenn die Gruppe (z. B. Las), bei Heavy zusätzlich Heavy, bei Exotic die konkrete Ausbildung fehlt („−20 einmalig, nichts angewendet“). Es wird nichts verändert. Unbekannte Waffentypen und unbewaffnete Angriffe zeigen nichts. Erkennung nur über die Talentnamen (Übergang).
- **Nicht umgesetzt:** Frenzy-Details, Daemonic/Undying, Warp Lock, Unnatural global in `rollCheck`, Sheet-Ableitungen. Die 37 Erweiterungstalente sind unverändert.
