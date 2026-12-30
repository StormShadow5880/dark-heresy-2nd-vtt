# Talente und Merkmale: wie ich jeden Eintrag umsetze

Grundlage: `docs/talents-traits-audit.md` (Bestand), der Katalog v2 vom 30.12.2026 (Prüfstand, Priorität, Korrekturen) und der Auftrag für die drei Kampfaktionen. **Nichts davon ist hier bereits gebaut.** Dies ist das Umsetzungskonzept, das du freigeben oder ändern kannst. Die Regeltexte stammen aus dem Katalog und den Kompendien. Gegen die gedruckten Bücher habe ich nichts geprüft, die 37 Erweiterungstalente (EB/EI/EO, Katalog „Offen“) baue ich erst nach deiner Textprüfung.

## Grundsätze

1. **Anzeigen vor Automatisieren.** Greift eine Regel, steht sie als Zeile „Quelle: Wirkung“ im Dialog (vorher) und auf der Chatkarte (nachher). Das gilt für jede Wirkung, auch für die automatischen.
2. **Automatik nur, wenn sie einfach ist und Klicks spart** und der Wert eindeutig ist (Größe, Unnatural, Daemonic, abgeleitete Werte). Sie zeigt immer ihre Herkunft.
3. **Alles Situative ist ein Angebot**: ein Kästchen oder Knopf, der nur erscheint, wenn der Charakter das Talent hat und der Kontext passt. Nie vorab angekreuzt, außer eindeutig passiv.
4. **Kosten erst bei Bestätigung.** Fate, Ermüdung und Zähler werden gebucht, wenn der Spieler bestätigt, nicht beim Anzeigen.
5. **Wiederholungen hängen am Originalwurf**, sind einmal möglich und mit Fate-Kosten, Verbrauch und Ergebnis zusammen protokolliert. Doppelklick und Wiederverbinden mit derselben Vorgangs-ID bewirken nichts Zweites.
6. **Hausregeln getrennt schaltbar**, Quelle „Dark Maledictum“. Bei ausgeschalteten Hausregeln laufen die DH2-Fälle unverändert.
7. **Wo ich nicht sicher bin, steht „SL entscheidet“** statt einer erfundenen Zahl.

## Gemeinsame Bausteine

| Kürzel | Baustein | Stand im Code |
|---|---|---|
| R | **Regelzeile**: einheitliche Zeile im Dialog und auf der Karte („Marksman: kein Reichweitenabzug“), dedupliziert nach Quellen-ID | Für die Angriffs-Talente vorhanden (`applied` der Talent-Regeln), für alles andere neu |
| P | **Probe-Angebote** im Probe-Dialog (Kästchen aus Daten, Ersatz-Charakteristik, „ungeübt erlaubt“) | Testboni gibt es (`item-effects.yml`), das Pack `talents` ist nicht angeschlossen; neue Operationen: Ersatz, ungeübt, Wiederholung |
| W | **Wiederholungsknopf** nach der Probe, am Originalwurf | Neu (nur Blademaster wiederholt im Angriff) |
| Z | **Frist-Zähler** (Zug, Runde, Begegnung, Sitzung, Tag) am Kämpfer oder Actor | Teilweise: das Aktionskonto gilt je Zug; Rest neu |
| A | **Aktionsliste** mit Talent-Voraussetzung und Kosten | Vorhanden (`talent-gating`, `action-account`) |
| K | **Kampfkarte, Reaktionsknopf** (Parade, Ausweichen, Schaden) | Vorhanden (`combat-resolution-manager`) |
| S | **Charakterbogen-Ableitung** mit Herkunft im Tooltip | Teilweise (Merkmale Natural Armor, Machine, Unnatural) |
| N | **Hinweis an die SL** (private Karte oder Tooltip) | Vorhanden als Muster |

## Die drei Kampfaktionen (Auftrag Interaction Attack, Analyse, Binaric Screech)

**Befunde aus dem Code vor dem Bau**
- Das Aktionskonto (`rules/action-account.mjs`) bucht **halbe Aktionen** und merkt sich **Attack**. **Concentration wird nicht geführt.** Die Regel „je eine Attack- und eine Concentration-Aktion“ braucht also eine kleine Erweiterung des Kontos (zweites Kennzeichen), bevor die drei Aktionen gebucht werden können.
- Der Katalog der Aktionen führt Unterarten (Attack, Concentration, Melee, Ranged, Movement, Miscellaneous) in `rules/combat-actions.mjs`. Neue Aktionen gehören dort hin, nicht in einen zweiten Mechanismus.
- Das Argon-HUD ist im Repo nur als **API** vorhanden (`api/hud-api.mjs`, `rules/hud-actions.mjs`), das Argon-Modul selbst liegt nicht im Workspace. Die HUD-Buttons kann ich hier nicht live prüfen: Ich liefere API und Bogen-Fallback und beschreibe den Adapter-Schritt, das HUD gilt dann nicht als abgenommen.
- Flächen gibt es (Region/MeasuredTemplate beim Blast-Treffer in `combat-resolution-manager`), nicht aber eine Haywire-Zone mit Stufen und Dauer.
- Der Unterschied zwischen angezeigten EG (`dos`) und Regel-EG (`ruleDos` = angezeigt + 1 bei Erfolg) ist vorhanden (`rules/degrees.mjs`), die Tabellen im Auftrag rechnen mit `ruleDos`.

**Phasen** (jede mit Tests der reinen Regeln, danach Integration)
1. **Konto**: Concentration führen, Sperren für Attack/Concentration, Test A01 bis A03.
2. **Regelmodul Interaktion und Analyse** (rein): Stufen aus Regel-EG, Netto-EG beim Vergleich, Tabellen 1–2 / 3–4 / 5+, Test A04 bis A06, A11, A12.
3. **Zustand und Auflösung**: ein Datensatz je Kampf (Quelle, Ziel, Empfänger-UUIDs, Wirkung, Startanker), Ablauf vor dem nächsten Zug des Anwenders, nur ein Effekt je Gegner, SL als einziger Schreiber, Test A07 bis A10, A13, A14, F01, F02.
4. **Dialoge** (Interaktion und Analyse): Auswahl Fertigkeit und Wirkung, „Anfragen“, „Würfeln“, „Effekt anwenden“, Karte „Zulassen/Anpassen/Ablehnen“ für die SL.
5. **Haywire-Resolver** (rein): W10-Tabelle, Dauer-Zeitmodell (Dead, Dead, Major, Minor), Überlappung nach stärkster Stufe, Technikklassifikation aus strukturierten IDs, Test B03 bis B09.
6. **Binarischer Schrei**: Punktwahl auf dem Canvas (Sicht, 30 m, Maßstab), Vorschau-Kreis, eine Region je Feld, Cooldown 1W5 (bei Einsatzversuch), Talent im Kompendium (Tier 3, INT 45, Tech-Use +20, Mechanicus Implants) mit Kaufprüfung, Test B01 bis B02.
7. **Einstellungen, SL-Handbuch, Checkliste für zwei Clients**, Wiederherstellung und Doku.

**Ehrlich dazu:** Das ist die größte einzelne Funktion des Projekts bisher. Ohne echtes Foundry kann ich Regelmodule, Persistenz und Tests liefern, nicht die Live-Abnahme (zwei Clients, Region, HUD). Das weise ich im Abschlussbericht getrennt aus (automatisierte Tests, simulierte Integrationsfälle, echte Sitzung = offen).

## Zusammenfassung der Arten

| | Bestand | Automatik | Angebot | Bogen | Anzeige | SL |
|---|---:|---:|---:|---:|---:|---:|
| Talente (122) | 28 | 1 | 67 | 2 | 22 | 2 |
| Merkmale (41) | 9 | 6 | 9 | 1 | 13 | 3 |

**Art:** Bestand = läuft schon, ich ergänze Regelzeile und Prüfung · Automatik = rechnet ohne Klick, mit Herkunft · Angebot = Kästchen oder Knopf, der Spieler bestätigt · Bogen = abgeleiteter Wert im Charakterbogen · Anzeige = Text im Dialog oder Tooltip · SL = Hinweis an die SL.

## Talente (122)

| Eintrag | Art | Bausteine | So setze ich es um | Aufwand | Katalog |
|---|---|---|---|---|---|
| Ambidextrous | Bestand | R | Läuft (−10 statt −20 beim Zweiwaffenangriff). Ergänzt: die Zeile "Ambidextrous: −10 statt −20" im Angriffsdialog und auf der Karte. | S | Basis |
| Blind Fighting | Angebot | P,R | Kästchen "Eingeschränkte Sicht" im Nahkampf-Angriffsdialog; nur sichtbar, wenn der Charakter das Talent hat. Ist es angekreuzt, entfällt der Sichtabzug (Wert von Hand, den die SL festlegt; beim Merkmal Blind −30 → −15). | S | Basis |
| Bodyguard | Anzeige | K | Hinweiszeile auf der Angriffskarte gegen einen Verbündeten in 1/2 Bewegung Reichweite des Trägers: "Bodyguard möglich". Die Umleitung macht die SL (Ziel der Karte wechseln), keine Automatik. | M | Offen |
| Catfall | Angebot | P,R | Athletik-/Akrobatik-Probe (Springen): Kästchen +20. Sturzschaden: Hinweiszeile "−AgB m Fallhöhe" im Sturzdialog, falls es einen gibt, sonst nur Anzeige im Talent-Tooltip. | S | Basis |
| Clues from the Crowds | Angebot | W,Z | Wiederholungsknopf nach einer misslungenen Informationsprobe (Fellowship, Gather Information), 1× je Tag. Der Tageszähler liegt am Actor, die SL setzt ihn zurück ("Neuer Tag"-Knopf bei der 24-h-Rast). | M | Basis |
| Die Hard | Anzeige | R | Blutverlust-Dialog (Heilung): Hinweiszeile "Die Hard: Willenskraftprobe (+0) statt Ermüdung". Der Spieler würfelt die Probe selbst, kein Automatismus. | S | Basis |
| Disarm | Angebot | A | Eintrag in der Aktionsliste "Entwaffnen" (Voll), nur mit dem Talent wählbar; öffnet die vorhandene vergleichende WS-Probe. Ab 3 EG Hinweiszeile "Waffe darf genommen werden". Kein automatischer Waffenwechsel. | M | Basis |
| Double Team | Angebot | P,R | Kästchen "Überzahl" im Angriffsdialog: +10 WS zusätzlich zum regulären Überzahlbonus; haben beide Überzähligen das Talent +20 (Zähler im Kästchen). Ob Überzahl herrscht, entscheidet der Spieler/die SL. | S | P1 |
| Enemy | Angebot | P,R | Beziehungsprobe: Hinweiszeile und Kästchen "−10 × X" bei einem Gegner der betroffenen Gruppe (Wert aus dem Beziehungs-Item, wenn vorhanden). Kein Automatismus. | M | Basis |
| Ferric Summons | Anzeige | N | Nur Text im Tooltip (2 kg je WpB, 40 m). | S | Basis |
| Flagellant | Angebot | A | Aktion "Geißelung" (Voll): würfelt 1d5−2 Schaden und setzt +10 WP als Zustand bis Rundenende; Würfel und Wirkung stehen im Dialog zur Bestätigung. Erweiterungsband ohne Buchfreigabe: erst bauen, wenn der Wortlaut geprüft ist. | M | Offen |
| Frenzy | Angebot | A,Z,R | Aktion "Raserei" (eine Runde Vorbereitung), danach Zustand "Raserei" ab der Folgerunde: WS/S/T/WP +10 und BF/Int/Fel −20 (Minimum 1) als sichtbare Zeilen in allen Dialogen; unterdrückt Furcht, Pinning, Betäubung und Ermüdungswirkung. Kein Parieren ohne Battle Rage (Sperre mit Grund), kein Psi, kein Rückzug. Der Zustand endet durch die SL. | L | P1 |
| Grenadier | Angebot | R | Streuungskarte: Regler "Streuung verringern um bis zu ½ BF-Bonus Meter", die Karte zeigt die ursprüngliche und die verringerte Streuung. Quelle: Erweiterungsband, vorher prüfen. | S | Offen |
| Iron Jaw | Anzeige | R | Hinweiszeile im Betäubungs-Dialog: "Iron Jaw: Zähigkeitsprobe (+0) zum Überwinden". Der Spieler würfelt selbst. | S | Basis |
| Jaded | Anzeige | R | Hinweiszeile im Furcht-/Wahnsinnsdialog "Jaded: banale Schrecken zählen nicht". Ob der Schrecken banal ist, entscheidet die SL. | S | Basis |
| Keen Intuition | Angebot | W | Wiederholungsknopf nach misslungener Wahrnehmungsprobe: Wiederholung mit −10, einmal je Probe, Knopf wird mit Quelle auf der Karte gesperrt, wenn benutzt. | M | Basis |
| Leap Up | Anzeige | A | Aktionsliste "Aufstehen": Kosten 0 mit dem Talent, sonst halbe Aktion. Eintrag zeigt den Grund. | S | Basis |
| Leaping Dodge | Angebot | K,R | Ausweichdialog gegen Waffen mit Spray: Auswahl "Dodge (Ag) statt Ag-Charakteristik" als Kästchen. Erweiterungsband, vorher prüfen. | S | Offen |
| Mounted Warrior | Anzeige | R | Hinweiszeile im Angriffsdialog bei Angriff von Reittier/Fahrzeug: "−10 je Vorstoß weniger". Die Zahl der Vorstöße trägt der Spieler im Feld ein. | S | Offen |
| Nowhere to Hide | Angebot | K,R | Schadenskarte: Zeile "Deckungs-RK −EG des Angriffs" als Vorschlag, den die SL oder der Spieler übernimmt, wenn der Ziel in Deckung ist. | S | Basis |
| Peer | Angebot | P,R | Fellowship-Probe: Kästchen "+10 × X" bei passender Gruppe (Wert aus dem Beziehungs-Item Peer). Der Einflussbonus beim Kauf bleibt im Kaufdialog. | M | Basis |
| Quick Draw | Bestand | R | Läuft (freies Ziehen). Ergänzt: Einschränkung nur Pistole/Basic/einhändig Nahkampf (Heavy und zweihändig nicht) und Anzeige auf dem HUD-Knopf. | S | P1 |
| Rapid Reload | Automatik | R | Nachladedialog: Dauer halbiert und abgerundet (volle → halbe, halbe → frei), ausgewiesen als Zeile "Rapid Reload". Wird nicht bei jedem Rendern erneut halbiert, sondern einmal je Nachladevorgang gerechnet. | M | P1 |
| Resistance | Angebot | P,R | Widerstandsprobe: Kästchen +10 nur, wenn die Spezialisierung zur Probe passt (Furcht, Gift, Psi, Kälte, Hitze, …). Passt sie nicht, wird das Kästchen nicht angeboten. Fehlt die Spezialisierung im Namen, einmal Auswahl beim Wechsel. | M | Basis |
| Skilled Rider | Anzeige | R | Hinweiszeile im Fahrzeugsturz-Fall (Ag +10). Erweiterungsband, nur Text. | S | Offen |
| Sound Constitution | Bogen | S | Max. Wunden +1 je Kauf, Kaufgrenze 2×TB, abgeleitet aus der Zahl der gekauften Talente mit Herkunft im Tooltip. Bereits von Hand eingetragene Wunden werden nicht doppelt addiert: Der Bogen zeigt die Differenz und bietet "Übernehmen" statt es zu ändern. | M | P1 |
| Takedown | Angebot | A | Aktionsliste "Takedown": ruft die vorhandene Betäubungsaktion (Stun) mit Zielprobe auf, nur mit dem Talent wählbar. | M | Basis |
| Technical Knock | Angebot | A,Z | Aktion "Ladehemmung beheben" (halbe Aktion), 1× je Runde, Berührung nötig (Hinweiszeile). Es gelingt nicht automatisch: Probe über den Probe-Dialog. | M | P1 |
| Warp Sense | Anzeige | R | Psinik-Probe: Hinweiszeile "als freie Aktion möglich". Kein Aktionsabzug im Aktionskonto. | S | Basis |
| Weapon Training | Angebot | P,R | Angriffsdialog: Abzug −20 ohne Training der Waffengruppe, mit dem Talent (passende Gruppe) kein Abzug. Zeile "Waffentraining: Gruppe" statt stiller Wirkung. Gruppe und Spezialisierung getrennt gespeichert. | M | Basis |
| Weapon-Tech | Bestand | R,Z | Läuft als Kästchen. Ergänzt: an die Waffen-ID binden, 1× je Kampf verbrauchen (Frist am Kämpfer), wirkt bis Rundenende, zweite Aktivierung gesperrt mit Grund. | M | P1 |
| Ambassador Imperialis | Angebot | P,W,Z | Interaktionsprobe gegen Xenos/Nicht-Imperiale: Abzug −20 entfällt als Kästchen, Wiederholung einmal je Begegnung (Knopf). Erweiterungsband, erst nach Textprüfung. | M | Offen |
| Archivator | Angebot | W | Wiederholungsknopf nach misslungener Scholastic-/Forbidden-Lore-Probe mit Quellen, mit −10. Quellenkästchen "Quellen vorhanden" muss der Spieler ankreuzen. | M | Offen |
| Armor-Monger | Bogen | S | Rüstungsblatt: Eingabefeld "Zusätzliche AP" (Summe höchstens IntB) für tatsächlich bedeckte Zonen, Tageskontrolle als Kästchen "Pflege heute". Rechnet nur, was der Spieler verteilt, mit Herkunft. | M | P1 |
| Battle Rage | Angebot | K,R | Zusammen mit Frenzy: Parade bleibt erlaubt, im Parade-Dialog die Zeile "Battle Rage: Parieren erlaubt", und Wiederholungsknopf für die Probe zum Beenden/Widerstehen. | M | Basis |
| Bulging Biceps | Bestand | R | Läuft (keine Abstützung nötig). Ergänzt: gilt auch für Salve/Dauerfeuer, kein −30 dafür, und +20 Athletik nur bei "Heft" als Kästchen; Anzeige im Angriffsdialog. | S | P1 |
| Bulwark of Faith | Anzeige | R | Furchtkarte: bei bestandener Probe gegen einen Dämon Hinweiszeile "Schaden je EG am Dämon"; die SL verteilt den Schaden. Erweiterungsband. | S | Offen |
| Combat Master | Angebot | R | Überzahlbonus der Gegner entfällt: Kästchen "Gegner in Überzahl" erscheint im Verteidigerdialog mit Hinweis, dass dafür kein Bonus gilt. | S | Basis |
| Constant Vigilance | Angebot | R | Initiativewurf: Kästchen "Int/Per statt Ag" (je nach beim Erwerb gespeicherter Voraussetzung, keine freie Wahl), zwei Würfel, der höhere zählt. Beide Würfe stehen auf der Karte. | M | P1 |
| Contact Network | Angebot | P | Beschaffungsdialog: Wahlkästchen "Fellowship statt Influence". Zeigt beide Zielwerte. | S | Basis |
| Coordinated Interrogation | Angebot | P,R | Verhörprobe: Kästchen +10, Zähler für Mitstreiter mit Talent (+5 je). Die Zahl der Mitstreiter wählt der Spieler. | S | Basis |
| Counter Attack | Angebot | K,Z | Nach erfolgreicher Parade (nicht Dodge) Knopf auf der Parade-Karte: freier Standardangriff −20 WS, dieselbe Waffe, dasselbe Ziel, 1× je Zug (Zähler). Keine Rekursion. | M | P1 |
| Cover-Up | SL | N | Nur Hinweis an die SL: Influence −1 gegen 1d5 Subtlety. Kein Knopf. | S | Basis |
| Daemonhunter | Bestand | R,W | Proven (3) läuft. Ergänzt: Wiederholungsknopf für Wahrnehmung/Psinik beim Aufspüren von Dämonen. | S | Offen |
| Daemonologist | Angebot | P,R | Psi-Dialog: Kästchen +10, wenn das Ziel ein Dämon ist (Fokus-Probe); bei Rituale nur auf Entscheidung der SL (Hinweiszeile). | S | Offen |
| Deny the Witch | Angebot | K,R | Ausweichdialog gegen psionische Angriffe: Wahl "Willenskraft statt Ag". | S | Basis |
| Devastating Assault | Angebot | A,Z | Nach abgewickeltem treffenden All Out Attack Knopf "Zweiter All Out Attack" (kostenlos, 1× je Zug, dasselbe Ziel, dieselben Modifikatoren, keine Rekursion). | M | P1 |
| Double Tap | Angebot | P,Z | Zweiter Fernkampfangriff im selben Zug auf dasselbe Ziel: Kästchen +20 nur, wenn der erste Angriff mindestens einen Treffer erzielte (Zähler am Kämpfer prüft das; Salventreffer zählen nicht als eigene Angriffe). | M | P1 |
| Exotic Weapon Training | Angebot | P,R | Wie Weapon Training für Exotik, je gewählten Typ. | S | Basis |
| Face in a Crowd | Angebot | P | Probe-Dialog beim Beschatten: Wahl "Fellowship statt Agility". | S | Basis |
| Field Vivisection | Angebot | P | Gezielter Schuss gegen Xenos mit Forbidden Lore (Xenos): Wahl "Medicae (WS/BF) statt WS/BF-Probe". Erweiterungsband. | M | Offen |
| Hard Target | Angebot | Z,R | Zustand nach Charge oder Run: −20 auf gegnerische BF-Fernangriffe bis zum Beginn des nächsten eigenen Zuges (nicht Nahkampf). Als sichtbare Zeile im Angriffsdialog des Angreifers. | M | P1 |
| Harden Soul | Angebot | R | Verderbnis-Dialog: Kästchen "halbieren und Wahnsinn in gleicher Höhe". Erweiterungsband. | S | Offen |
| Hardy | Anzeige | R | Läuft als Hinweis. Ergänzt: Heilungsdialog setzt den Wert auf "wie leicht verwundet" und nennt die Quelle. | S | Basis |
| Hatred | Bestand | R | Läuft als Kästchen je Gruppe. Ergänzt: gilt auch bei passender Parade, Rückzugsprobe als Hinweiszeile (WP ±0). | S | P1 |
| Hip Shooting | Angebot | A | Aktion "Hüftschuss" (Voll): Bewegung bis Full Move und ein Schuss; Aktionsliste mit Voraussetzung. | M | Basis |
| Hotshot Pilot | Angebot | W | Operate-Probe: Knopf nach der Probe "1 Ermüdung für +½ AgB EG (Erfolg) / −EG (Fehlschlag)". Kostet erst beim Klick. | M | Offen |
| Independent Targeting | Angebot | R | Zweiwaffendialog: erlaubt zwei Ziele über 10 m Abstand; Hinweiszeile statt Automatik. | S | Basis |
| Inescapable Attack | Bestand | R | Läuft. Ergänzt: Zeile "−10 je EG auf Dodge/Parry" auf der Angriffs- und der Verteidigungskarte; gilt nicht bei Swift/Lightning/Salven. | S | P1 |
| Inspiring Aura | Anzeige | N | Tooltip: Command (Terrify) auf Verbündete. Nur Text. | S | Offen |
| Iron Resolve | Angebot | W | Wiederholungsknopf nach misslungener Furcht- oder Pinning-Probe mit −10. | S | Offen |
| Killing Strike | Bestand | R | Läuft (Fate, Nahkampf nicht vermeidbar). Ergänzt: Anzeige der Fate-Kosten im Dialog. | S | Basis |
| Lexographer | Angebot | P | Linguistik-Probe: Option "ungeübt versuchen" erlaubt, obwohl Spezialistenfertigkeit. | S | Offen |
| Luminen Shock | Angebot | A,R | Virtuelle Nahkampfwaffe in der Waffenliste (nur Anzeige, kein Item): 1W10+WpB Energie, DS 0, Shocking, trainiert; nach dem Angriff Zähigkeitsprobe als Knopf, Fehlschlag = 1 Ermüdung. | L | P1 |
| Maglev Transcendence | Anzeige | N | Nur Text im Tooltip (Schweben). | S | Basis |
| Marksman | Bestand | R | Läuft. Ergänzt: Zeile "Marksman: kein Reichweitenabzug" im Angriffsdialog. | S | Basis |
| Mechadendrite Use | Anzeige | N | Nur Text; Mechadendriten sind Ausrüstung. | S | Basis |
| One-on-One | Bestand | R | Läuft als Kästchen. Der Wortlaut des Erweiterungsbands ist nicht geprüft, daher unverändert lassen, nur Zeile ergänzen. | S | Offen |
| Penitent Psyker | Angebot | R | Psi-Dialog: Zähler "Ermüdungsstufen für +10 je Stufe" auf die vergleichende Probe. Kostet erst bei Bestätigung. | M | Offen |
| Precision Killer | Bestand | R | Läuft. Ergänzt: Zeile im Dialog. | S | Basis |
| Prosanguine | Angebot | A,Z | Aktion "Autosanguinator" (10 Minuten): Tech-Use-Probe, Erfolg heilt 1W5, Wurf ab 96 sperrt eine Spielwoche (Frist am Actor). Heilung läuft über den Heilungsdialog. | M | P1 |
| Purity of Hatred | Bestand | R | Läuft (Vengeful 9 gegen die Hatred-Gruppe). Ergänzt: Zeile im Dialog. | S | Offen |
| Rites of Banishment | Anzeige | N | Tooltip. Wirkt gegen Dämonen im Umkreis 2×WpB m; SL entscheidet. | S | Offen |
| Strong Minded | Angebot | W | Wiederholungsknopf nach misslungener WP-Probe gegen eine psionische Kraft. | S | Basis |
| Swift Attack | Bestand | R | Läuft. Ergänzt: Zeile "Treffer: 1 + je 2 EG ab 3, höchstens WSB". Testfall: 5 EG bei WSB 4 → 3 Treffer. | S | P1 |
| Tainted Psyker | Angebot | R | Psi-Dialog: Regler "Verderbnis bis PR" für +10 je Punkt; Phänomenwurf +5 je Punkt, sichtbar auf der Karte. Erweiterungsband. | M | Offen |
| Two-Weapon Wielder | Bestand | R | Läuft. Ergänzt: Zeile mit dem Abzug (−20 je Angriff, Ambidextrous −10, Master 0). | S | Basis |
| Unarmed Specialist | Bestand | R | Läuft. Ergänzt: Zeile "Wiederholung des Schadens" im Schadensdialog. | S | Basis |
| Warp Conduit | Bestand | R | Läuft (Fate, +1d5 PR, +30 auf Phänomene). Ergänzt: Hinweis "kein automatischer Phänomenwurf", nur beim Push. | S | P1 |
| Whirlwind of Death | Angebot | A | Aktion "Wirbelwind" (halbe Aktion): ein Standardangriff gegen jeden im Nahkampf engagierten Gegner; Zielliste im Angriffsdialog, jeder Angriff eigene Probe. | L | Basis |
| Witch Finder | Angebot | P | Psinik-Probe: Fertigkeit gilt als bekannt (Rang 1), auch ohne Training. | S | Offen |
| Xenosavant | Angebot | P | Forbidden-Lore-(Xenos)-Probe: ungeübt erlaubt. | S | Offen |
| Adamantium Faith | Angebot | R | Furchtkarte: bei misslungener Probe Zeile "GF −WpB"; ≤0 gilt als bestanden mit 1 EG. Die Zahlen stehen sichtbar auf der Karte, die Entscheidung bestätigt der Spieler. | S | Basis |
| Aegis of Contempt | Anzeige | R | Verderbnis-Dialog: Hinweiszeile "−1 für dich und Verbündete im Umkreis 10 m", Fate-Option "0 statt". Nicht automatisch auf Verbündete. | S | Offen |
| Assassin Strike | Angebot | W | Nach Nahkampfangriff Knopf "Akrobatik (+0) für halbe Bewegung", 1× je Runde. | S | Basis |
| Bastion of Iron Will | Angebot | P,R | Vergleichende Probe gegen psionische Kräfte: Kästchen +5 × PR, mit Zeile. | S | Basis |
| Blademaster | Bestand | R,Z | Läuft. Ergänzt: Zeile "Blademaster: Wiederholung genutzt" und Zähler 1× je Runde. | S | Basis |
| Crushing Blow | Bestand | R | Läuft. Ergänzt: Zeile im Schadensdialog. | S | Basis |
| Daemonic Disruption | SL | N | Hinweis an die SL: Warp-Instability-Probe des Angreifers nach dem Treffer. | S | Offen |
| Dark Soul | Angebot | R | Verderbnis-Dialog: Wahl "Mutation automatisch bestehen" mit Folgen (Malignancy, +1d10 Verderbnis) sichtbar. Erweiterungsband. | S | Offen |
| Deathdealer | Bestand | R | Läuft. Ergänzt: Zeile im Schadensdialog. | S | Basis |
| Delicate Interrogation | Anzeige | R | Hinweiszeile beim Verhör: Subtlety-Verlust −1d5. SL würfelt. | S | Basis |
| Divine Protection | Anzeige | N | Hinweis: Spray trifft nur Feinde. Keine Automatik. | S | Offen |
| Eye of Vengeance | Bestand | R | Läuft. Ergänzt: nur Fernkampf-Standardangriff, keine Salven, Fate vor dem Wurf, Zeile. | S | P1 |
| Favored by the Warp | Bestand | R | Läuft (zwei Phänomenwürfe). Schreibweise Favoured/Favored werden beide erkannt. | S | Basis |
| Flash of Insight | Angebot | R | Knopf "Fate für Hinweis": bucht 1 Fate, Karte an die SL. Kein Inhalt vom System. | S | Basis |
| Halo of Command | Anzeige | N | Tooltip: Reichweite 100 × FelB m. | S | Basis |
| Hammer Blow | Bestand | R | Läuft. Korrektur laut Katalog: halber StB aufgerundet als DS (nicht Schaden) plus Concussive (2), nur einzelner Nahkampfangriff mit All Out Attack. Das gegen den Code testen. | S | P1 |
| Hull Down | Anzeige | N | Hinweis: Größe −1 bis zum nächsten Zug. Erweiterungsband; erst mit Fahrzeugzustand. | M | Offen |
| Indomitable Conviction | Anzeige | R | Wahnsinns-Dialog: Hinweiszeile −1 für dich/Verbündete. Erweiterungsband. | S | Offen |
| Infused Knowledge | Angebot | P | Probe-Dialog: Common/Scholastic Lore gelten ungeübt als Rang 1. | S | Basis |
| Instrument of His Will | Bestand | R | Läuft (Fate nach Erfolg). Ergänzt: Zeile. | S | Offen |
| Into the Jaws of Hell | Angebot | R | Furchtkarte: Zeile "GF −FelB". Erweiterungsband. | S | Offen |
| Iron Faith | Angebot | R | Probe-Dialog: Baneful Presence wird nicht angeboten. Erweiterungsband. | S | Offen |
| Lightning Attack | Bestand | R | Läuft. Ergänzt: Zeile "Treffer = EG, höchstens WSB, WS −10". Testfall: 5 EG, WSB 4 → 4 Treffer. | S | P1 |
| Luminen Blast | Angebot | A,R | Wie Luminen Shock als virtuelle Pistole (10 m, Einzelschuss, 1W10 + 2×WpB Energie, DS 0, Shocking, trainiert), danach Zähigkeitsprobe. | L | P1 |
| Mastery | Angebot | P,R | Probe-Dialog: Knopf "Fate: Probe gelingt, EG = Charakteristikbonus", nur wenn der Endmodifikator ≥ +0 ist; sonst gesperrt mit Grund. | M | Basis |
| Mighty Shot | Bestand | R | Läuft. Ergänzt: Zeile im Schadensdialog. | S | Basis |
| Never Die | Angebot | R,Z | Knopf auf dem Bogen/Zustand "Never Die" (1 Fate): unterdrückt die Wirkung von Verletzungen, Ermüdung und Betäubung bis Kampfende; Schaden wird weiter erfasst, sofortiger Tod bleibt. Nach dem Kampf wendet die SL die Folgen an. | L | P1 |
| Preternatural Speed | Anzeige | R | Bewegungsdialog Charge: Hinweiszeile "doppelte Bewegung". | S | Basis |
| Push the Limit | Angebot | P,Z | Operate-Probe: Kästchen +20, einmal je Runde; ab 4 GF Hinweis auf Tabelle 7-32 (SL würfelt). | M | Offen |
| Sanctic Purity | Angebot | R | Knopf auf der Phänomen-Karte (Sanctic Daemonology), 1 Fate: Ergebnis aufheben. Erweiterungsband. | S | Offen |
| Shield Wall | Angebot | W,Z | Wiederholungsknopf nach misslungenem Parierversuch mit Schild, 1× je Runde. | S | Offen |
| Sprint | Angebot | R,Z | Bewegungsdialog: Full Move +AgB m; Run optional doppelt, bei Wiederholung in der Folgerunde 1 Ermüdung (letzter verdoppelter Run gespeichert). | M | P1 |
| Step Aside | Angebot | K,Z | Zusätzliche Reaktion je Runde nur für Dodge oder Parry; je Angriff nur ein Versuch. Zähler am Kämpfer. | M | P1 |
| Superior Chirurgeon | Angebot | P,R | Medicae-Probe: Kästchen +20. Heilungsdialog: Abzug bei kritischem Schaden nur −10. | M | Basis |
| Target Selection | Bestand | R | Läuft (kein Abzug in Nahkampf). Ergänzt: vorheriges Aim verhindert Treffer auf Freunde, Aim an den Angriff gebunden. | M | P1 |
| Thunder Charge | Angebot | A | Aktion "Donnernder Sturm": Charge mit vergleichender Stärkeprobe gegen jeden Gegner im Weg; Verlierer liegen am Boden, danach regulärer Angriff gegen das ursprüngliche Ziel. Mehrere Würfe, Zielliste. | L | P1 |
| True Grit | Bestand | R | Läuft. Korrektur: nur neu zugefügter kritischer Schaden wird um TB gemindert (mindestens 1). Das gegen den Code testen. | S | P1 |
| Two-Weapon Master | Bestand | R | Läuft. Ergänzt: Zeile. | S | Basis |
| Warp Lock | Angebot | R,Z | Knopf auf der Phänomen-Karte: 1× je Sitzung, 1d5 Energie auf den Kopf (ohne AP/TB), kein Focus Power bis zum eigenen Zugbeginn. Zähler am Actor, manuell zurückgesetzt. | M | P1 |
| Binaric Screech | Angebot | S | Hausregel-Talent (Stufe 3, INT 45, Tech-Use +20, Mechanicus Implants): Knopf unter „Halbe Aktionen“, Punktwahl auf der Karte, Feld mit Region, Abklingzeit 1d5 Runden; Schalter getrennt von der NPC-Fähigkeit. | – | P2 |
| Weapon Intuition | Angebot | P,R | Angriffsdialog: ungeübter Abzug 10 geringer, zusammen mit Weapon Training angezeigt. | S | Offen |

## Merkmale (41)

| Eintrag | Art | Bausteine | So setze ich es um | Aufwand | Katalog |
|---|---|---|---|---|---|
| Amorphous | Anzeige | N | Tooltip: Größe ±1 als freie Aktion; Crawler wird abgeleitet. Eintrag im Bogen, kein Dialog. | S | P1 |
| Amphibious | Anzeige | N | Nur Text. | S | Basis |
| Auto-stabilized | Automatik | R | Wie der Item-Effekt "braced" auch für das Merkmal: Heavy-Waffen gelten als abgestützt, Zeile im Angriffsdialog. | S | Basis |
| Baneful Presence | Angebot | P,R | Probe-Dialog Willenskraft: Kästchen "−10, im Umkreis X m"; Iron Faith blendet es aus. Ob der Träger im Umkreis ist, entscheidet der Spieler/SL. | S | Basis |
| Bestial | SL | N | Hinweis an die SL (Überleben gelingt, WP-Probe bei Furcht). | S | Basis |
| Blind | Angebot | R | Angriffsdialog: WS −30, mit Blind Fighting −15; Seh- und BF-Proben scheitern, SL klärt Ersatzsinne. Hinweiszeile, Abzug als Kästchen. | M | P1 |
| Brutal Charge | Angebot | R | Schadensdialog: Kästchen "Sturmangriff": +X Schaden je Treffer. | S | Basis |
| Burrower | Anzeige | N | Nur Text. | S | Basis |
| Crawler | Automatik | S | Bewegungswert: Grundbewegung halbiert (aufgerundet), kein Abzug im schwierigen Gelände, Tooltip mit Herkunft. | S | P1 |
| Daemonic | Automatik | R | Schadensrechnung: Zähigkeitsbonus +X zusätzlich zu Unnatural, gilt nicht gegen Force, Psi, heilige Angriffe oder Angreifer mit Daemonic (dort entfällt nur X). Zeile auf der Schadenskarte. Testfall: Daemonic (3) + Unnatural T (2) bei TB 4 → 9 gegen gewöhnlichen Schaden, 6 gegen Force. | M | P1 |
| Dark-sight | Angebot | R | Angriffsdialog: Sichtkästchen "Dunkelheit": kein Abzug. | S | Basis |
| Deadly Natural Weapons | Bestand | R | Läuft. Ergänzt: Zeile. | S | Basis |
| Fear | Angebot | R | Furchtprobe der Spieler: Dialog mit Tabelle 4-5 (Stufe 1: 0, 2: −10, 3: −20, 4: −30) als vorgeschlagener Abzug, Immunitäten (From Beyond, Jaded, Iron Resolve …) vorher geprüft und angezeigt. | M | P1 |
| Flyer | Anzeige | N | Nur Text. | S | Basis |
| From Beyond | Anzeige | R | Furcht-/Pinning-Dialog: Hinweis "immun"; Probe nicht angeboten. | S | Basis |
| Hoverer | Anzeige | N | Nur Text. | S | Basis |
| Incorporeal | Bestand | P,R | +30 Stealth läuft als Probenangebot. Immunität gegen gewöhnliche Waffen (Dämonen, Psi, Warp-Kreaturen, Force-Waffen bleiben wirksam) als Hinweiszeile auf der Schadenskarte, nicht als stilles Aufheben. | M | P1 |
| Machine | Bestand | R | Läuft (X Rüstung, nicht zusammen mit Natural Armor). Ergänzt: Hinweise auf Atem, Vakuum, extreme Kälte und geistbeeinflussende Psikräfte als Zeilen, kein pauschaler Schutz gegen Psi. | M | P1 |
| Mechanicus Implants | Anzeige | N | Nur Text, keine freie Technikklasse (siehe Haywire). | S | Basis |
| Mind Lock | Anzeige | R | Hinweiszeile für die SL: Int +20, Fehlschlag eine Runde Betäubung; die SL entscheidet, wann. | S | P1 |
| Multiple Arms | Bestand | P,R | +10 Athletik (Klettern, Schwimmen) läuft. Zusatzangriffe je volles Armpaar: Hinweis im Zweiwaffendialog, nicht automatisch. | M | P1 |
| Natural Armor | Bestand | R | Läuft. Ergänzt: Zeile in der Rüstungsübersicht. | S | Basis |
| Natural Weapons | Bestand | R | Läuft. Ergänzt: Hinweise Parade nicht möglich, nicht entwaffnungsfähig. | S | P1 |
| Phase | Anzeige | N | Nur Text. | S | Basis |
| Psyker | Bestand | S | Läuft (PR, Fokus). | S | Basis |
| Quadruped | Automatik | S | Bewegungswert: AgB×2, Tooltip mit Herkunft. | S | Basis |
| Regeneration | Angebot | K,Z | Beim eigenen Zugbeginn Knopf "Regeneration": Zähigkeitsprobe, Erfolg entfernt X Schaden (höchstens vorhandenen); freiwillig, einmal je Zug, kein zusätzlicher Rundenstartwurf. | M | P1 |
| Sanctioned | Bestand | R | Läuft. | S | Basis |
| Size | Automatik | R,S | Tabelle 4-6 für Treffer, Heimlichkeit und Grundbewegung gemeinsam: Größe 5 → +10, −10, AgB+1. Angriffsdialog zeigt "Größe des Ziels: +X", Stealth-Probe zeigt "−X". | M | P1 |
| Sonar Sense | Anzeige | N | Nur Text. | S | Basis |
| Soul Bound | Angebot | R | Perils-Karte: zusätzlichen Würfel anbieten und Wahl der zu ersetzenden Stelle. | M | P1 |
| Stampede | SL | N | SL-Hinweiskarte nach gescheiterter WP-Probe mit Bewegung und betroffenen Zielen. | S | P1 |
| Stuff of Nightmares | Anzeige | N | Tooltip, Folgen entscheidet die SL. | S | P1 |
| Sturdy | Angebot | R | Verteidigungsdialog Ringen/Niederschlagen/Takedown: Kästchen +20. | S | Basis |
| Touched by the Fates | Bogen | S | NSC-Bogen: Feld Schicksalspunkte, Hinweis "hat Fate". | S | Basis |
| Toxic | Bestand | R | Waffenqualität läuft. Kreaturenmerkmal separat: wer die Kreatur im Nahkampf verletzt, prüft am eigenen Zugende Zähigkeit mit −10×X; Fehlschlag 1W10 Energie ohne Rüstung und TB. Hinweiskarte an die SL, Mehrfachtreffer-Auslegung bei der SL. | M | P1 |
| Undying | Anzeige | R | Hinweiszeile "immun gegen Krankheiten, Gifte, toxische Effekte, kein Atem". | S | P1 |
| Unnatural Characteristic | Automatik | R,S | X zum Bonus der gewählten Eigenschaft; erfolgreiche Tests erhalten zusätzlich ½ X als EG (genau einmal, nur bei Erfolg). Zeile "Unnatural (X): +½X EG". Testfall X=4 → +2 EG. | M | P1 |
| Unnatural Senses | Anzeige | N | Nur Text. | S | Basis |
| Warp Instability | SL | N | Hinweiskarte an die SL (Schaden/Wahnsinn bis Ende des nächsten Zuges verfolgen). | S | P1 |
| Warp Weapons | Angebot | R | Schadensdialog: Kästchen "Rüstung umgehen", nicht für psychoaktive/geschützte Rüstung, Schutzfeld normal. | S | P1 |

## Offene Entscheidungen

1. **Reihenfolge:** erst die drei Kampfaktionen, danach die Talente und Merkmale nach Bausteinen (R, P, W, Z), oder zuerst die Bausteine.
2. **Erweiterungstalente (EB/EI/EO):** erst nach deiner Textprüfung bauen, bis dahin nur Anzeige.
3. **Spezialisierung im Namen** (Resistance, Weapon Training, Hatred, Lore, Constant Vigilance): Ob Bestandscharaktere sie so führen, ist ungeprüft; unklare Fälle werden einmal zur Wahl gestellt.
4. **Hausregeln-Schalter** unter „Dark Maledictum → Kampf → Taktische Aktionen“, wie im Auftrag.
