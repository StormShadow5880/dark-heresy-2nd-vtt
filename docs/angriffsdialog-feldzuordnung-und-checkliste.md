# Angriffsdialog · Feldzuordnung und manuelle Checkliste

Stand: erste Stufen der kompakten Ansicht. Nichts davon wurde bisher in Foundry ausgeführt; die Checkliste ist dafür gedacht.
Datei: `src/templates/prompt/weapon-roll-prompt.hbs`, Klasse `WeaponAttackDialog` (`src/module/prompts/weapon-prompt.mjs`).
Rückkehr zur alten Ansicht: Einstellung „Classic attack window“ (nur lokal). Der Wurf-Weg (`_rollAttack` → `_performAttack`) ist in beiden Ansichten derselbe.

## 1. Feldzuordnung alt → neu

Jedes Feld hat genau eine Eingabe (das Originalfeld, im Panel-Reiter „Options“). Kacheln, Schnellleiste und Listen sind Schalter ohne eigenen Wert; sie setzen das Originalfeld und lösen dessen `change` aus. Ein Test (`test/attack-template-fields.test.mjs`) prüft, dass jeder Feldname genau einmal vorkommt.

| Feldname (Formular) | Wert / Typ | Sichtbar wenn | Neu: Schnellzugriff (nur Schalter) | Original |
|---|---|---|---|---|
| `action` | Text, Angriffsart | immer | Kacheln (bis 4, gewählte bleibt sichtbar), „More attack types“ | Options |
| `{weapon.id}` (Kästchen) | Waffenwahl | mehrere Waffen | Hinweis auf der Karte, Panel öffnet sich | Options |
| `calledShotLocation` | Text | Gezielter Schuss | – | Options |
| `lasMode` | Text | Las-Waffe | – | Options |
| `eyeOfVengeance` | Ja/Nein | Talent verfügbar | – | Options |
| `armedChoice` | auto / yes / no | unbewaffneter Angriff | – | Options |
| `visibility` | Text | immer | Auswahl „Visibility“ | Options |
| `targetStunnedManual` | Ja/Nein | immer (bei automatisch erkanntem Zustand gesperrt) | – | Options |
| `braced` | Ja/Nein | schwere Waffe | – | Options |
| `intoMelee` | Ja/Nein | Fernkampf | – | Options |
| `outnumbering` | Ja/Nein | Nahkampf | – | Options |
| `twoWeaponChoice.enabled` / `.weaponId` / `.action` | Ja/Nein, Text | Zweiwaffenangriff möglich | Der Block steht einmal; in der kompakten Ansicht wird er direkt unter die Waffenkarte verschoben (nicht kopiert), mit zweiter Karte „Off hand“ | unter der Waffenkarte |
| `talentSelected.<tick>` | Ja/Nein je Talent | passendes Talent | Talent-Schalter (Leiste und Reiter „Talents“) | Options |
| `modifiers.difficulty` | Zahl | immer | – | Options |
| `modifiers.aim` | Zahl 0/10/20 | Zielen erlaubt (nicht bei All Out Attack) | Segmente „Aim“ | Options |
| `modifiers.modifier` | Zahl (auch negativ, 0) | immer | – | Options |
| `distance` | Zahl | Fernkampf | – | Options |
| `#forget-memory` | Knopf (Reset der übernommenen Werte) | Werte übernommen | – | Options |
| `#attack-roll` / `#attack-cancel` | Knöpfe | immer | Fuß: „Roll attack · Zielwert“ | unverändert |

Nur Anzeige (keine Felder): Waffenkarte, Zifferblatt und Zusammenfassung (aus `result`), Warnzeilen (Waffenausbildung, Reichweite, Sicht), Reiter „Modifiers (N)“.
Versteckte Felder: keine. Ausgeblendet gegenüber früher: die Kopfzeile „Weapon Attack“ im Inhalt (Fensterkopf bleibt).

## 2. Manuelle Checkliste

Vorbereitung: Szene mit zwei Tokens (SC und NSC, Ziel mit T anvisiert), SC mit Nahkampfwaffe (z. B. Power Sword) und Pistole, im Kampf. Für Talentfälle Testfiguren mit 0, 1, 6, 7, 12 Talenten.

### A. Grundfunktion und Parität
1. Dialog öffnen (Waffensymbol im Kampf-Reiter). Soll: Waffenkarte, Kacheln, Zifferblatt mit Zielwert, Fuß „Roll attack · N“.
2. Zielwert im Zifferblatt = Zielwert in „Modifiers (N)“ = Zielwert im Chat nach dem Wurf. Dasselbe in der alten Ansicht (Einstellung) ergibt denselben Zielwert.
3. Kachel wechseln (Standard → Swift). Soll: Feld „Attack Type“ in Options zeigt dieselbe Wahl, Zielwert ändert sich wie in der alten Ansicht, nichts wird gewürfelt.
4. Gesperrte Kachel (Talent fehlt, z. B. Lightning ohne Talent) anklicken. Soll: nichts geschieht, Grund steht im Tooltip.
5. Modifier +10, −10, 0 im Feld „Modifier“. Soll: Zielwert +10/−10/±0; Wert über 60: Zeile „Limit ±60“ erscheint.
6. Aim-Segment „Half“, „Full“, zurück „None“. Soll: Wert in Options gleich, bei All Out Attack keine Segmente.
7. Sicht „Darkness“ mit und ohne Blind Fighting (Nahkampf vs. Fernkampf). Soll: −20 / 0 im Nahkampf mit Talent, Fernkampf bleibt −20.

### B. Nahkampf
8. Standard, Swift, Lightning, All-Out jeweils mit Talent und ohne. Soll: gesperrt ohne Talent.
9. Fehlendes Waffentraining: Warnzeile „Weapon training: … missing“; kein Abzug eingerechnet (wie bisher).
10. Ziel betäubt: automatischer Haken in Options, +20 in der Liste, kein zweiter Bonus.
11. Überzahl-Haken (+10); mit Double Team zusätzlich die Talent-Schalter (+10, +10).
12. Ziel weiter als 3 m: Warnzeile Reichweite, Angriff bleibt möglich.
13. Force-Waffe / Power Field: Wurf wie in der alten Ansicht; Folgekarte erscheint wie bisher.

### C. Fernkampf
14. Einzel, Semi-Auto, Full Auto, Suppressing: Kacheln zeigen nur angebotene Modi; nicht unterstützter Modus (Waffe ohne Salve) ist nicht gewählbar.
15. Leeres Magazin: Meldung „The magazine runs dry. Reload!“, kein Wurf. Letzte Patrone, Ladehemmung, überhitzt: Meldung wie in der alten Ansicht.
16. Entfernung ändern (Options): Reichweitenstufe und Bonus in Options passen zum Zielwert.
17. Spezialmunition, Spray, Blast, Accurate: Zielwert und Chatkarte gleich wie in der alten Ansicht.
18. Schwere Waffe: „Braced“-Haken, Zielwert und gesperrte Salvenmodi wie bisher.

### D. Talente
19. 0 Talente: keine Leiste. 1 und 6: alle als Schalter. 7 und 12: fünf plus „+N“ (+2 bzw. +7). „+N“ öffnet den Reiter „Talents“.
20. Schalter in der Leiste an/aus: Haken in Options spiegelt es, Zielwert ändert sich, Reihenfolge bleibt.
21. Reiter „Talents“: Aktive oben, Status Active/Automatic/Available/Locked mit Grund (z. B. kein Schicksalspunkt), Filter nach Name und Status.
22. Automatische/gesperrte Talente lassen sich nicht umschalten.

### E. Panel
23. Panel öffnen/schließen (Link „options“, ×). Fensterbreite ca. 520 → 860. Soll: Hauptbereich bleibt an derselben Stelle, Fenster bleibt im Bildschirm (bei 1366×768 prüfen).
24. Reiter wechseln: „Modifiers“ (nur Anzeige), „Talents“, „Options“. Eingaben in Options bleiben beim Wechsel erhalten.
25. Escape: aktuell schließt es das Fenster (Unterreiter-Schließen ist noch nicht umgesetzt).

### F2. Tags und Zweiwaffen
- 31a. Waffe mit 9 Modifikationen: Fenster schmaler/breiter ziehen, Panel öffnen, UI-Skalierung ändern. Soll: so viele Tags nebeneinander wie passen, „+N“ stimmt, keine zweite Zeile; „+N“ anklicken zeigt alle.
- 31b. Zwei Nahkampfwaffen mit Two-Weapon Wielder: Schalter unter der Karte, an: zweite Karte „Off hand“, Waffe und Angriffsart wählbar, Abzug −20 (−10 mit Ambidextrous). Aus: Layout wie vorher.
- 31c. Ohne Talent: kein Schalter. Wurf: Hauptangriff sofort, zweiter wartet im Kampf-Reiter wie bisher.

### F. Wurf und Robustheit
26. „Roll attack“ einmal klicken: genau ein Wurf, eine Chatkarte, Aktion genau einmal gebucht.
27. Doppelklick schnell: weiterhin nur ein Wurf.
28. Abbrechen / X: nichts gebucht, nichts gewürfelt.
29. Zwei Dialoge (zwei Figuren) gleichzeitig offen: Eingaben in einem verändern den anderen nicht.
30. Ziel während des Dialogs löschen/ändern: Verhalten wie in der alten Ansicht (bestehende Prüfung).
31. Zweiter Angriff (Zweiwaffen) und freier Folgeangriff: Dialog öffnet mit festgelegter Aktion, Kacheln der anderen Aktionen gesperrt.
32. Übernommene Werte (Sicht, Schwierigkeit, Modifier): Hinweiszeile mit „Reset“ beim zweiten Angriff im selben Kampf.

### G. Layout
33. 1024×768, 1366×768, 1920×1080, UI-Skalierung 125 %: nichts abgeschnitten, Zielwert im Würfelknopf sichtbar.
34. Lange deutsche Namen (Waffe, Talent): abgeschnitten mit vollem Namen im Tooltip.
35. Fehlendes Waffenbild: Ersatz-Symbol (range/standard).
36. Reduzierte Bewegung (Systemeinstellung): keine Animation.
37. Rückkehr: Einstellung „Classic attack window“ an → alte Ansicht, gleiche Zielwerte.

## 3. Stand der Lücken

Geschlossen (automatisiert geprüft, soweit ohne Foundry möglich; Live-Prüfung offen, siehe Checkliste):
- Situationsschalter (Betäubt, Überzahl, In den Nahkampf schießen, Gestützt, Auge der Rache). Ein automatisch erkannter Zustand erscheint als „(auto)“ und ist nicht schaltbar, wird also nicht doppelt gezählt.
- Öffnungszustand und letzter Reiter: Einstellung `attack-panel` (Scope client, also je Benutzer und Browser; nur `{open, tab}`).
- Platzierung rechts, nach links versetzt oder Überlagerung: `panelPlacement` (Sidebar-Breite und UI-Skalierung gehen ein).
- Escape schließt zuerst das Panel und gibt den Fokus an den Auslöser zurück; danach schließt Escape das Fenster.
- Talentfilter und Scrollposition bleiben beim Neuzeichnen erhalten (Zustand je Fenster).
- Waffen-Tags nach gemessener Breite (ResizeObserver, `fitCount`): so viele wie nebeneinander passen, Platz für „+N“, kein Abschneiden, keine zweite Zeile; „+N" hat Tooltip und klappt die Liste aller Tags auf. Neuberechnung bei Fenstergröße, Panelwechsel und UI-Skalierung.
- Zweiwaffenkampf: Schalter „Attack with both weapons“ direkt unter der Waffenkarte (nur wenn die bestehende Logik ihn anbietet), bei Aktivierung zweite Karte (Bild, Name, Schaden, PEN, Magazin, Angriffsart, Abzug aus dem bestehenden Plan), Haupt-/Nebenhand-Kennzeichnung, Waffen- und Angriffsartwahl direkt darunter. Eigene Zielwerte je Waffe gibt es im System nicht, deshalb stehen dort nur der Plan-Abzug und ggf. der Grund, warum es nicht geht.
- Fernkampf-Karte: Magazin, Munitionsart, Waffenstatus, Entfernung, Reichweitenstufe (nur vorhandene Werte).
- Animationen: Ring läuft vom alten Stand, Panel gleitet ein, geänderte Modifikatorzeile leuchtet einmal, Kacheln/Schalter blenden über, Würfelsymbol kippt beim Klick; `prefers-reduced-motion` schaltet alles ab. Nichts davon wartet der Wurf ab.

Weiter offen / Abweichungen:
- „Aktive Kachel“-Animation ist ein Überblenden der Kontur (kein eigener Effekt).
- Kein Vergleichstest mit echten Würfen und Foundry-Ereignissen; die Vergleichstests prüfen die erzeugten Formularwerte, die Einmaligkeit des Wurf-Einstiegs und dass die Schnellzugriffe nichts außer dem Originalfeld anfassen.
- Die Screenshots zeigen die echte Vorlage und das echte `ui.scss`; `dark-heresy-2nd.scss` ist im Harness nicht geladen (die eigenständige Sass-Kompilierung meldet dort einen alten, nicht von dieser Arbeit stammenden Selektorfehler; der Gulp-Build läuft).
