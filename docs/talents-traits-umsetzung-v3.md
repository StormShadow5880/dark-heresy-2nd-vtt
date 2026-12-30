# Dark Maledictum · Verbindlicher Umsetzungsplan für Claude

Prüffassung 30.12.2026 · Ersetzt die Planung in talents-traits-umsetzung.md. Dies ist ein Arbeitsauftrag, kein Bericht über abgeschlossene Programmierung. Ausgangsdatei und bisherige Spielregeln bleiben bis zur Implementierung unverändert.

## Freigabe und Reihenfolge

1. **Fundament mit kleinem Umfang.** Zuerst Aktionskonto, Regelquellen, EG-Auswertung, SL-Ausführung und Ablaufanker. Dazu Vorher-Tests für Aim, Psi, Angriff, Wiederholung, freie Aktionen und Reaktionen. Kein Komplettumbau aller Talentdialoge als Voraussetzung.
2. **Erster durchgängiger Test.** Analyse mit Scholastic Lore und Infused Knowledge vom HUD oder Bogen über den Wurf bis zur gegnerbezogenen Anwendung und zum Ablauf implementieren. Nur direkt benötigte Talente mitziehen. Danach Interaktion und die übrigen Effekte. Anschließend den gemeinsamen Haywire-Resolver, NSC-Fähigkeit und SC-Talent.
3. **Folgepaket in getrennten Commits.** Danach die Grundregelwerk-Einträge aus der Matrix nach gemeinsamem Auslöser bearbeiten. Zuerst Korrekturen am Kampf, dann Probe, Bogen und Hilfen. Keine pauschale Änderung an sämtlichen Kompendiumdaten. Alte Charaktere, bereits gewährte EP-Käufe und Weltzustände erhalten.
4. **37 Erweiterungstalente zurückstellen.** Die entsprechenden Zeilen sind gesperrt. Vorhandenes Verhalten bewahren, keine neuen Würfe, Boni, Sperren oder Abhängigkeiten aus ungeprüften Texten. Das blockiert die übrigen Arbeiten nicht. Erst nach Beleg aus EB/EI/EO freigeben.
5. Die bisherigen drei Hausregelschalter und getrennten Quellen beibehalten. Spezialisierung aus strukturierter ID, Rang und Wert lesen. Namen nur als Übergang. Unklare Bestandsdaten bei der ersten relevanten Benutzung einmal bestätigen lassen, Ergebnis speichern. Keine stillen Universalspezialisierungen.

## Verbindliche technische Korrekturen

Statisch geprüft im [Projekt auf main](https://github.com/StormShadow5880/dark-heresy-2nd-vtt/tree/main/src/module). Im Arbeitsbranch erneut abgleichen. Diese Festlegungen gehen allgemeinen Hinweisen in den folgenden Tabellen vor.

- **Prüfen und Buchen trennen.** combat/action-account.mjs führt in guardAction nach einer etwaigen Warnung bereits store und chargeAccount aus. Die Funktion darf nicht zur unverbindlichen Vorschau oder zusätzlich zu spendAction benutzt werden. Erstelle eine reine Prüfung und genau einen autorisierten Buchungspfad. Außerhalb des eigenen Zugs oder ohne eindeutig zugeordneten Combatant den manuellen SL-Weg nutzen. Keine pauschale Änderung der bisherigen Ausnahmen für andere Aktionen.
- **Alle Eingänge abdecken.** api/hud-api.mjs übergibt bei takeAction und Aim teilweise nur Name und Kosten. Auch Bogen, Makros, generische Aktionsliste und Focus-Power-Aufrufe prüfen. Zentral nach Aktions-ID auflösen, Unterarten aus Regeln übernehmen, nicht aus lokalisiertem Text erraten. Neue Einträge müssen den Dialog starten, nicht bloß Kosten abbuchen. Echtes Aim und alle bereits mit Concentration definierten Aktionen müssen das Kennzeichen auch setzen. Reaktionen, reine Aufrechterhaltung und erlaubte Folgeangriffe gesondert behandeln.
- **Sperre in beide Richtungen.** Der vorhandene „Do it anyway?“-Pfad darf den neuen Konflikt für normale Spieler weder beim Auslösen noch beim anschließenden Standardangriff oder Aim übergehen. SL-Ausnahme mit Grund und Protokoll. Ein regulärer Standardangriff und Aim bleiben miteinander vereinbar. Im Aktionslog ID, Kosten und beide Subtypen speichern. Undo daraus neu ableiten und keine fremden Einträge löschen. Bei älteren Logs ohne Metadaten nur eindeutige Treffer migrieren.
- **Vergleich nach DH2 S. 24.** Erfolg schlägt Fehlschlag. Bei zwei Erfolgen zuerst EG, dann höherer Eigenschaftsbonus, dann niedrigerer Wurf. Bei zwei Fehlschlägen entscheidet der SL zwischen Patt und Wiederholung beider Proben bis zur Entscheidung. Keine Stärke aus gegnerischen Fehlschlaggraden. Ein vollständig unauflösbarer Gleichstand geht an den SL. Der Vergleich selbst kostet bei Wiederholung keine zweite Aktion. Die Mindeststufe bei Sieg im Gleichstand ist Hausregel. Keine globale Änderung anderer Vergleichsmodi.
- **Effekt einmal pro Ziel und Beitrag.** Ein einzelnes Talent kann Schaden und DS zugleich beeinflussen. Bei gleicher Quelle daher pro Vorgang, Ziel, Teilangriff, Eigenschaft und Effektart deduplizieren, nie allein nach Talentname. Im Dialog und Chat dieselbe aufgeschlüsselte Rechnung zeigen. Auswahl nur bei echten Entscheidungen. Eindeutige passive Regeln nicht von einem Häkchen abhängig machen.
- **Zustände trennen.** Combatant und Zuganker für kampfbezogene Fristen, Actor für spielzeitbezogene Sperren, SL-Sitzungs-ID für Warp Lock. Kampfrunden setzen keine Tages- oder Sitzungszähler zurück. Nur SL darf Zähler korrigieren. Wiederholung am Ursprungswurf, zweite Auswertung ersetzt die erste einschließlich schlechterer Ergebnisse (GRW S. 22). Keine Doppelverwendung von Fate. Ein Folgewurf ist keine Wiederholung.
- **Bedienung.** Proben mit Kosten vor der verbindlichen Ansage bestätigen. Reaktive freiwillige Entscheidungen direkt auf der passenden privaten Karte. Bei unbekannten Immunitäten vor Anwendung nachfragen. Keine Zusatzfenster pro einzelnem Treffer. Sichtbare Regelzeilen müssen private Gegnerdaten und versteckte Token respektieren.
- **Abnahme.** Alle 28 Tests des Aktionsauftrags einschließlich F03–F05 und die Zusatzfälle unten nachweisen. Keine Live-Freigabe für Argon allein aufgrund einer vorhandenen API. Falls das separate Modul fehlt, Bogen und API fertigstellen sowie fehlenden Adapter konkret benennen.

## Zusätzliche Abnahmetests

| ID | Test | Erwartung |
|---|---|---|
| K01 | Argon Aim → Analyse, Bogen Analyse → HUD Aim, Makro → Angriff | In beiden Richtungen gesperrt, keine doppelte Abbuchung. Normales Aim + Standard Attack bleibt möglich. |
| K02 | Analyse schließen vor Wurf, später Doppelklick und Replay | Erst 0, danach exakt eine halbe Aktion und zwei Subtypen. |
| K03 | Beide Vergleichsproben scheitern, danach zwei gleich hohe Erfolge | SL wählt Patt oder erneuten Vergleich. Gleichstand nach Bonus und Würfelwert. |
| K04 | Unnatural (3), erfolgreiche Probe mit 1 Regel-EG | 3 EG. Fehlschlag bleibt Fehlschlag. |
| K05 | Scholastic Lore 2 EG mit Infused Knowledge | 3 EG und zweite Analysestufe. Forbidden Lore bleibt bei 2. |
| K06 | Takedown bei 0 und 1 hypothetischem Restschaden | Nur bei 1 T-Test. Auch bei Fehlschlag keine Wunden, stattdessen Stunned und Prone. |
| K07 | Combat Master und zwei Gegner mit Double Team | Keine Überzahlboni gegen diesen Verteidiger, normales Verhalten bei Zielwechsel. |
| K08 | Killing Strike, zwei Nahkampfangriffe, aktives Schutzfeld | Einmal 1 Fate am Zugbeginn. Keine Dodge/Parry, Schutzfeld bleibt. Ende am Rundenende. |
| K09 | Heavy-Exotic ohne und mit beiden Trainings | Einmal −20 bzw. 0 Ausbildungsabzug. Abstützung separat. |
| K10 | Raserei endet, erster WP-Test misslingt | Nächste Runde +10, nach tatsächlichem Ende eine Spielstunde Sperre. |
| K11 | Whirlwind, fünf gebundene Ziele, WSB 3 | Maximal drei Einzelangriffe gegen drei verschiedene Ziele, eine Aktionsbuchung. |
| K12 | Toxischer Gegner und Undying-Angreifer | Kein toxischer Folgeschaden. Eine gewöhnliche Waffen-Toxic-Probe darf keinen Kreaturentrigger erzeugen. |
| K13 | Warp Lock während aufrechterhaltener Kraft | Phänomen annulliert, Folgeschaden einmal, kein Focus Power und kein Aufrechterhalten bis nächster eigener Zug. |
| K14 | Weapon-Tech mit IntB 4 | Schaden und DS je +4, keine doppelte Aktivierung. |
| K15 | Ein bestehender One-on-One-Charakter nach Update | Bestehendes Verhalten unverändert. Kein ungeprüfter neuer Daemonhunter-Wiederholungswurf. |

## Leseschlüssel zur Matrix

Alle 122 Talente und 41 Merkmale des Eingangsplans bleiben erhalten. „Bestand“ ist Claudes Einschätzung, kein Testergebnis. P1 und Basis sind übernommene Auditprioritäten. „Geprüft“ markiert gezielt nachgeschlagene Regelstellen im englischen DH2 Core Rulebook. Andere Vorschläge vor Umsetzung am jeweiligen Regeltext prüfen. Aufwand S/M/L ist eine übernommene Grobschätzung und nach dem ersten Komplettdurchlauf neu zu bewerten. Der Anhang enthält den vollständigen Auftrag für die drei Aktionen einschließlich der Testfälle.
    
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


## Talente (122)

| Eintrag | Art | Bausteine | Verbindlicher Umfang / Prüfauftrag | Aufwand | Status |
|---|---|---|---|---|---|
| Ambidextrous | Regelprüfung | R + Kontext | Reduktion auf −10 beim gemeinsamen Angriff mit Two-Weapon Wielder. Das Talent allein gewährt keinen zweiten Angriff. | neu bewerten | Geprüft S. 123 |
| Blind Fighting | Angebot | P,R | Kästchen "Eingeschränkte Sicht" im Nahkampf-Angriffsdialog; nur sichtbar, wenn der Charakter das Talent hat. Ist es angekreuzt, entfällt der Sichtabzug (Wert von Hand, den die SL festlegt; beim Merkmal Blind −30 → −15). | S | Basis |
| Bodyguard | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Catfall | Regelprüfung | R + Kontext | Effektive Fallhöhe immer um AgB Meter reduzieren (mindestens 0). +20 ausschließlich auf Acrobatics bei Jump zur Minderung von Sturzschaden. Kein allgemeiner Bonus auf Athletics oder Springen. | neu bewerten | Geprüft S. 124 |
| Clues from the Crowds | Regelprüfung | R + Kontext | 1× je Spieltag eine Informationsprobe bei einer Gruppe wiederholen. Keine Beschränkung auf Fellowship oder Fehlschläge aus diesem Talenttext. Tageswechsel nach Spielzeit, kein Browser-Reset. | neu bewerten | Geprüft S. 124 |
| Die Hard | Regelprüfung | R + Kontext | Unmittelbar vor jeder Fatigue aus Blood Loss WP ±0 anbieten. Erfolg verhindert diese eine Stufe, nicht die Blutung. Andere Fatigue bleibt. | neu bewerten | Geprüft S. 125 |
| Disarm | Angebot | A | Eintrag in der Aktionsliste "Entwaffnen" (Voll), nur mit dem Talent wählbar; öffnet die vorhandene vergleichende WS-Probe. Ab 3 EG Hinweiszeile "Waffe darf genommen werden". Kein automatischer Waffenwechsel. | M | Basis |
| Double Team | Angebot | P,R | Kästchen "Überzahl" im Angriffsdialog: +10 WS zusätzlich zum regulären Überzahlbonus; haben beide Überzähligen das Talent +20 (Zähler im Kästchen). Ob Überzahl herrscht, entscheidet der Spieler/die SL. | S | P1 |
| Enemy | Angebot | P,R | Beziehungsprobe: Hinweiszeile und Kästchen "−10 × X" bei einem Gegner der betroffenen Gruppe (Wert aus dem Beziehungs-Item, wenn vorhanden). Kein Automatismus. | M | Basis |
| Ferric Summons | Anzeige | N | Nur Text im Tooltip (2 kg je WpB, 40 m). | S | Basis |
| Flagellant | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Frenzy | Regelprüfung | R + Kontext | Eine volle Runde Vorbereitung, aktiv ab Folgerunde. WS/S/T/WP +10, BS/Int/Fel −20, Mindestwert 1. Nächsten erreichbaren Gegner im Nahkampf angehen, nicht offensichtlich selbstmörderisch. Keine Flucht, kein Psi, Parade nur mit Battle Rage. Fear, Pinning, Stunning und Fatigue-Wirkung unterdrücken. Nach Kampf oder ohne gültiges Feindziel WP anbieten. Bei Misserfolg weiter angreifen, NSC bevorzugen. Je weiterer Runde kumulativ +10. Nach Ende mindestens eine Spielstunde gesperrt. Kein stilles Löschen bei Kampfende. | neu bewerten | Geprüft S. 127 |
| Grenadier | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Iron Jaw | Regelprüfung | R + Kontext | Bei eintretendem Stunned optional sofort freie T-Probe ±0. Erfolg ignoriert dessen Wirkung. Kein allgemeines Entfernen älterer Zustände oder von Prone. | neu bewerten | Geprüft S. 128 |
| Jaded | Anzeige | R | Hinweiszeile im Furcht-/Wahnsinnsdialog "Jaded: banale Schrecken zählen nicht". Ob der Schrecken banal ist, entscheidet die SL. | S | Basis |
| Keen Intuition | Regelprüfung | R + Kontext | Nach misslungenem Awareness-Test Wiederholung mit −10. Keine beliebige Perception-Probe. Originalzustand und bestehende Modifikatoren übernehmen. | neu bewerten | Geprüft S. 129 |
| Leap Up | Anzeige | A | Aktionsliste "Aufstehen": Kosten 0 mit dem Talent, sonst halbe Aktion. Eintrag zeigt den Grund. | S | Basis |
| Leaping Dodge | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Mounted Warrior | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Nowhere to Hide | Regelprüfung | R + Kontext | Nur wenn die Deckung tatsächlich beschädigt wird, zusätzlich die Angriffs-EG von ihren AP abziehen. Ohne erforderliche Angriffsprobe zusätzlich 1. Kein pauschaler Durchschlag gegen Körperrüstung. | neu bewerten | Geprüft S. 130 |
| Peer | Angebot | P,R | Fellowship-Probe: Kästchen "+10 × X" bei passender Gruppe (Wert aus dem Beziehungs-Item Peer). Der Einflussbonus beim Kauf bleibt im Kaufdialog. | M | Basis |
| Quick Draw | Bestand | R | Läuft (freies Ziehen). Ergänzt: Einschränkung nur Pistole/Basic/einhändig Nahkampf (Heavy und zweihändig nicht) und Anzeige auf dem HUD-Knopf. | S | P1 |
| Rapid Reload | Automatik | R | Nachladedialog: Dauer halbiert und abgerundet (volle → halbe, halbe → frei), ausgewiesen als Zeile "Rapid Reload". Wird nicht bei jedem Rendern erneut halbiert, sondern einmal je Nachladevorgang gerechnet. | M | P1 |
| Resistance | Angebot | P,R | Widerstandsprobe: Kästchen +10 nur, wenn die Spezialisierung zur Probe passt (Furcht, Gift, Psi, Kälte, Hitze, …). Passt sie nicht, wird das Kästchen nicht angeboten. Fehlt die Spezialisierung im Namen, einmal Auswahl beim Wechsel. | M | Basis |
| Skilled Rider | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Sound Constitution | Bogen | S | Max. Wunden +1 je Kauf, Kaufgrenze 2×TB, abgeleitet aus der Zahl der gekauften Talente mit Herkunft im Tooltip. Bereits von Hand eingetragene Wunden werden nicht doppelt addiert: Der Bogen zeigt die Differenz und bietet "Übernehmen" statt es zu ändern. | M | P1 |
| Takedown | Regelprüfung | R + Kontext | Vor Standard Attack mit WS oder Charge deklarieren. Normale Angriffs- und Abwehrabwicklung, dann hypothetischen Schaden nach AP/TB berechnen. Ab 1 Restschaden keine Wunden, stattdessen T ±0. Bei Fehlschlag eine Runde Stunned und Prone. Bei 0 Restschaden keine T-Probe. Separat den normalen −20-WS-Malus der regulären Stun-Aktion entfernen. Stun bleibt ohne Talent zugänglich. | neu bewerten | Geprüft S. 132 |
| Technical Knock | Angebot | A,Z | Aktion "Ladehemmung beheben" (halbe Aktion), 1× je Runde, Berührung nötig (Hinweiszeile). Es gelingt nicht automatisch: Probe über den Probe-Dialog. | M | P1 |
| Warp Sense | Regelprüfung | R + Kontext | Psyniscience als freie Aktion. Zusätzlich verdeckte SL-Anfrage für passive Wahrnehmung geeigneter Psisignaturen ohne Vorwarnung über verborgene Ziele. | neu bewerten | Geprüft S. 133 |
| Weapon Training | Regelprüfung | R + Kontext | Fehlende Ausbildung −20 auf betroffene WS/BS-Probe. Heavy verlangt Gruppe und Heavy, bei Exotic konkrete Ausbildung und ggf. Heavy. Einmal −20, nicht −40. Bei temporärem Low-Tech-Profil reicht Ausbildung der ursprünglichen Waffe, etwa Power bei Haywire. | neu bewerten | Geprüft S. 133 |
| Weapon-Tech | Bestand | R,Z | S. 133. Freie Aktion 1× pro Kampf auf selbst geführte Melta-, Plasma-, Power- oder Exotic-Waffe. IntB auf Schaden und DS bis Rundenende. Waffen-ID und Verbrauch getrennt speichern. | M | P1 |
| Ambassador Imperialis | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Archivator | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Armor-Monger | Bogen | S | Rüstungsblatt: Eingabefeld "Zusätzliche AP" (Summe höchstens IntB) für tatsächlich bedeckte Zonen, Tageskontrolle als Kästchen "Pflege heute". Rechnet nur, was der Spieler verteilt, mit Herkunft. | M | P1 |
| Battle Rage | Angebot | K,R | Zusammen mit Frenzy: Parade bleibt erlaubt, im Parade-Dialog die Zeile "Battle Rage: Parieren erlaubt", und Wiederholungsknopf für die Probe zum Beenden/Widerstehen. | M | Basis |
| Bulging Biceps | Bestand | R | Läuft (keine Abstützung nötig). Ergänzt: gilt auch für Salve/Dauerfeuer, kein −30 dafür, und +20 Athletik nur bei "Heft" als Kästchen; Anzeige im Angriffsdialog. | S | P1 |
| Bulwark of Faith | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Combat Master | Regelprüfung | R + Kontext | Beim Angreifer gegen diesen Verteidiger vor dem Wurf alle Überzahlboni einschließlich Double Team unterdrücken. Nicht erst im Verteidigungsdialog. Andere Ziele und Modifikatoren bleiben unverändert. | neu bewerten | Geprüft S. 124 |
| Constant Vigilance | Angebot | R | Initiativewurf: Kästchen "Int/Per statt Ag" (je nach beim Erwerb gespeicherter Voraussetzung, keine freie Wahl), zwei Würfel, der höhere zählt. Beide Würfe stehen auf der Karte. | M | P1 |
| Contact Network | Angebot | P | Beschaffungsdialog: Wahlkästchen "Fellowship statt Influence". Zeigt beide Zielwerte. | S | Basis |
| Coordinated Interrogation | Regelprüfung | R + Kontext | +10 Interrogation und +5 je anderem beteiligten Talentträger. Zusätzlich reguläre Hilfe genau einmal über den bestehenden Hilfemechanismus. Helfer nicht mehrfach erfassen. | neu bewerten | Geprüft S. 124, 25 |
| Counter Attack | Angebot | K,Z | Nach erfolgreicher Parade (nicht Dodge) Knopf auf der Parade-Karte: freier Standardangriff −20 WS, dieselbe Waffe, dasselbe Ziel, 1× je Zug (Zähler). Keine Rekursion. | M | P1 |
| Cover-Up | SL | N | Nur Hinweis an die SL: Influence −1 gegen 1d5 Subtlety. Kein Knopf. | S | Basis |
| Daemonhunter | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle und Bestand separat testen. | – | Offen |
| Daemonologist | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Deny the Witch | Regelprüfung | R + Kontext | Bei Evasion gegen Nah- oder Fernangriffe mit Psikräften Willpower als Alternative anbieten. Gegen Fläche bei Erfolg ohne Verschiebung des Tokens unbeeinflusst. Keine generelle WP-Abwehr gegen jeden Psieffekt. | neu bewerten | Geprüft S. 125 |
| Devastating Assault | Angebot | A,Z | Nach abgewickeltem treffenden All Out Attack Knopf "Zweiter All Out Attack" (kostenlos, 1× je Zug, dasselbe Ziel, dieselben Modifikatoren, keine Rekursion). | M | P1 |
| Double Tap | Angebot | P,Z | Zweiter Fernkampfangriff im selben Zug auf dasselbe Ziel: Kästchen +20 nur, wenn der erste Angriff mindestens einen Treffer erzielte (Zähler am Kämpfer prüft das; Salventreffer zählen nicht als eigene Angriffe). | M | P1 |
| Exotic Weapon Training | Regelprüfung | R + Kontext | Exotisches Training pro Waffentyp. Schwere Exoten verlangen zusätzlich Heavy. Dieselbe fehlende Ausbildung nicht mehrfach bestrafen. | neu bewerten | Geprüft S. 127 |
| Face in a Crowd | Angebot | P | Probe-Dialog beim Beschatten: Wahl "Fellowship statt Agility". | S | Basis |
| Field Vivisection | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Hard Target | Angebot | Z,R | Zustand nach Charge oder Run: −20 auf gegnerische BF-Fernangriffe bis zum Beginn des nächsten eigenen Zuges (nicht Nahkampf). Als sichtbare Zeile im Angriffsdialog des Angreifers. | M | P1 |
| Harden Soul | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Hardy | Automatik | R | Läuft als Hinweis. Ergänzt: Heilungsdialog setzt den Wert auf "wie leicht verwundet" und nennt die Quelle. | S | Basis |
| Hatred | Bestand | R | Läuft als Kästchen je Gruppe. Ergänzt: gilt auch bei passender Parade, Rückzugsprobe als Hinweiszeile (WP ±0). | S | P1 |
| Hip Shooting | Regelprüfung | R + Kontext | Volle Aktion, bis Full Move und Einzelschuss. Bei zulässigem Zweiwaffenkampf mit je einer Fernwaffe zwei Einzelschüsse berücksichtigen. Keine Salven. | neu bewerten | Geprüft S. 128 |
| Hotshot Pilot | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Independent Targeting | Angebot | R | Zweiwaffendialog: erlaubt zwei Ziele über 10 m Abstand; Hinweiszeile statt Automatik. | S | Basis |
| Inescapable Attack | Bestand | R | Läuft. Ergänzt: Zeile "−10 je EG auf Dodge/Parry" auf der Angriffs- und der Verteidigungskarte; gilt nicht bei Swift/Lightning/Salven. | S | P1 |
| Inspiring Aura | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Iron Resolve | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Killing Strike | Regelprüfung | R + Kontext | Am Anfang des eigenen Zuges 1 Fate ausgeben. Bis Rundenende alle eigenen Nahkampfangriffe gegen Dodge und Parry absichern. Andere Schutzmechanismen, etwa Schutzfelder, bleiben wirksam. Kein nachträgliches Kästchen pro Treffer. | neu bewerten | Geprüft S. 129 |
| Lexographer | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Luminen Shock | Angebot | A,R | Virtuelle Nahkampfwaffe in der Waffenliste (nur Anzeige, kein Item): 1W10+WpB Energie, DS 0, Shocking, trainiert; nach dem Angriff Zähigkeitsprobe als Knopf, Fehlschlag = 1 Ermüdung. | L | P1 |
| Maglev Transcendence | Regelprüfung | R + Kontext | Schweben 1W10+2×TB Minuten. Half Move mit Run-Geschwindigkeit, bei aktiven Spulen kein Fallschaden. Zwei Anwendungen vor Aufladen als Ladungen abbilden. | neu bewerten | Geprüft S. 129 |
| Marksman | Bestand | R | Läuft. Ergänzt: Zeile "Marksman: kein Reichweitenabzug" im Angriffsdialog. | S | Basis |
| Mechadendrite Use | Anzeige | N | Nur Text; Mechadendriten sind Ausrüstung. | S | Basis |
| One-on-One | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle und Bestand separat testen. | – | Offen |
| Penitent Psyker | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Precision Killer | Bestand | R | Läuft. Ergänzt: Zeile im Dialog. | S | Basis |
| Prosanguine | Angebot | A,Z | Aktion "Autosanguinator" (10 Minuten): Tech-Use-Probe, Erfolg heilt 1W5, Wurf ab 96 sperrt eine Spielwoche (Frist am Actor). Heilung läuft über den Heilungsdialog. | M | P1 |
| Purity of Hatred | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle und Bestand separat testen. | – | Offen |
| Rites of Banishment | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Strong Minded | Angebot | W | Wiederholungsknopf nach misslungener WP-Probe gegen eine psionische Kraft. | S | Basis |
| Swift Attack | Bestand | R | Läuft. Ergänzt: Zeile "Treffer: 1 + je 2 EG ab 3, höchstens WSB". Testfall: 5 EG bei WSB 4 → 3 Treffer. | S | P1 |
| Tainted Psyker | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Two-Weapon Wielder | Bestand | R | Läuft. Ergänzt: Zeile mit dem Abzug (−20 je Angriff, Ambidextrous −10, Master 0). | S | Basis |
| Unarmed Specialist | Bestand | R | Läuft. Ergänzt: Zeile "Wiederholung des Schadens" im Schadensdialog. | S | Basis |
| Warp Conduit | Bestand | R | Läuft (Fate, +1d5 PR, +30 auf Phänomene). Ergänzt: Hinweis "kein automatischer Phänomenwurf", nur beim Push. | S | P1 |
| Whirlwind of Death | Regelprüfung | R + Kontext | Halbe Aktion. Je gebundenem Feind höchstens eine Standard Attack mit derselben Nahkampfwaffe. Insgesamt maximal WSB Angriffe. Bei mehr Zielen vorab Auswahl verlangen. Teilangriffe separat abwehren, Kosten einmal. | neu bewerten | Geprüft S. 133 |
| Witch Finder | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Xenosavant | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Adamantium Faith | Angebot | R | Furchtkarte: bei misslungener Probe Zeile "GF −WpB"; ≤0 gilt als bestanden mit 1 EG. Die Zahlen stehen sichtbar auf der Karte, die Entscheidung bestätigt der Spieler. | S | Basis |
| Aegis of Contempt | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Assassin Strike | Regelprüfung | R + Kontext | Nach Nahkampfangriff Acrobatics ±0, bei Erfolg freie halbe Bewegung 1× je Runde. Kein freier Angriff des Gegners durch diese Bewegung. Verbrauch erst bei ausgeführter Bewegung. | neu bewerten | Geprüft S. 123 |
| Bastion of Iron Will | Angebot | P,R | Vergleichende Probe gegen psionische Kräfte: Kästchen +5 × PR, mit Zeile. | S | Basis |
| Blademaster | Regelprüfung | R + Kontext | Ein verfehlter Angriff mit Klingenwaffe pro Runde wiederholbar. Auch Kettenschwerter, Äxte und Energieschwerter beachten. Kein beliebiger Nahkampfangriff. | neu bewerten | Geprüft S. 123 |
| Crushing Blow | Bestand | R | Läuft. Ergänzt: Zeile im Schadensdialog. | S | Basis |
| Daemonic Disruption | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Dark Soul | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Deathdealer | Regelprüfung | R + Kontext | PerB nur bei kritischem Schaden eines Angriffs der erworbenen Spezialisierung Melee oder Ranged. Auf der Kritkarte einmal ausweisen. | neu bewerten | Geprüft S. 125 |
| Delicate Interrogation | Anzeige | R | Hinweiszeile beim Verhör: Subtlety-Verlust −1d5. SL würfelt. | S | Basis |
| Divine Protection | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Eye of Vengeance | Bestand | R | Läuft. Ergänzt: nur Fernkampf-Standardangriff, keine Salven, Fate vor dem Wurf, Zeile. | S | P1 |
| Favored by the Warp | Bestand | R | Läuft (zwei Phänomenwürfe). Schreibweise Favoured/Favored werden beide erkannt. | S | Basis |
| Flash of Insight | Angebot | R | Knopf "Fate für Hinweis": bucht 1 Fate, Karte an die SL. Kein Inhalt vom System. | S | Basis |
| Halo of Command | Anzeige | N | Tooltip: Reichweite 100 × FelB m. | S | Basis |
| Hammer Blow | Bestand | R | Läuft. Korrektur laut Katalog: halber StB aufgerundet als DS (nicht Schaden) plus Concussive (2), nur einzelner Nahkampfangriff mit All Out Attack. Das gegen den Code testen. | S | P1 |
| Hull Down | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Indomitable Conviction | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Infused Knowledge | Regelprüfung | R + Kontext | Common und Scholastic Lore mindestens Known (Rang 1). Höhere Ränge erhalten. Bei Erfolg auf diese Lore +1 Regel-EG, auch bei Analyse. Keine Forbidden Lore. Abgeleiteter Rang zählt als erlernt, kein kostenloses zusätzliches EP-Upgrade. | neu bewerten | Geprüft S. 128 |
| Instrument of His Will | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle und Bestand separat testen. | – | Offen |
| Into the Jaws of Hell | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Iron Faith | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Lightning Attack | Bestand | R | Läuft. Ergänzt: Zeile "Treffer = EG, höchstens WSB, WS −10". Testfall: 5 EG, WSB 4 → 4 Treffer. | S | P1 |
| Luminen Blast | Angebot | A,R | Wie Luminen Shock als virtuelle Pistole (10 m, Einzelschuss, 1W10 + 2×WpB Energie, DS 0, Shocking, trainiert), danach Zähigkeitsprobe. | L | P1 |
| Mastery | Angebot | P,R | Probe-Dialog: Knopf "Fate: Probe gelingt, EG = Charakteristikbonus", nur wenn der Endmodifikator ≥ +0 ist; sonst gesperrt mit Grund. | M | Basis |
| Mighty Shot | Bestand | R | Läuft. Ergänzt: Zeile im Schadensdialog. | S | Basis |
| Never Die | Angebot | R,Z | Knopf auf dem Bogen/Zustand "Never Die" (1 Fate): unterdrückt die Wirkung von Verletzungen, Ermüdung und Betäubung bis Kampfende; Schaden wird weiter erfasst, sofortiger Tod bleibt. Nach dem Kampf wendet die SL die Folgen an. | L | P1 |
| Preternatural Speed | Anzeige | R | Bewegungsdialog Charge: Hinweiszeile "doppelte Bewegung". | S | Basis |
| Push the Limit | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Sanctic Purity | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Shield Wall | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |
| Sprint | Angebot | R,Z | Bewegungsdialog: Full Move +AgB m; Run optional doppelt, bei Wiederholung in der Folgerunde 1 Ermüdung (letzter verdoppelter Run gespeichert). | M | P1 |
| Step Aside | Angebot | K,Z | Zusätzliche Reaktion je Runde nur für Dodge oder Parry; je Angriff nur ein Versuch. Zähler am Kämpfer. | M | P1 |
| Superior Chirurgeon | Regelprüfung | R + Kontext | Medicae +20 auf alle entsprechenden Tests. Nur bei First Aid keine Abzüge für schwer Verwundete, bei kritischem Schaden −10. Nicht auf alle Behandlungstypen übertragen. | neu bewerten | Geprüft S. 131 |
| Target Selection | Bestand | R | Läuft (kein Abzug in Nahkampf). Ergänzt: vorheriges Aim verhindert Treffer auf Freunde, Aim an den Angriff gebunden. | M | P1 |
| Thunder Charge | Angebot | A | Aktion "Donnernder Sturm": Charge mit vergleichender Stärkeprobe gegen jeden Gegner im Weg; Verlierer liegen am Boden, danach regulärer Angriff gegen das ursprüngliche Ziel. Mehrere Würfe, Zielliste. | L | P1 |
| True Grit | Bestand | R | Läuft. Korrektur: nur neu zugefügter kritischer Schaden wird um TB gemindert (mindestens 1). Das gegen den Code testen. | S | P1 |
| Two-Weapon Master | Bestand | R | Läuft. Ergänzt: Zeile. | S | Basis |
| Warp Lock | Regelprüfung | R + Kontext | 1× je Spielsitzung eigenes Phänomen einschließlich Perils-Ergebnis annullieren. 1W5 Energie gegen Kopf ohne AP/TB. Bis zum Beginn des nächsten eigenen Zuges weder Focus Power noch Aufrechterhalten anderer Psikräfte. Bestehende Effekte prüfen, keine automatische Wiederaufnahme. | neu bewerten | Geprüft S. 133 |
| Weapon Intuition | Gesperrt | – | Keine neue Mechanik. Vorhandenes Verhalten unverändert lassen. Quelle vor Ausbau prüfen. | – | Offen |

## Merkmale (41)

| Eintrag | Art | Bausteine | Verbindlicher Umfang / Prüfauftrag | Aufwand | Status |
|---|---|---|---|---|---|
| Amorphous | Anzeige | N | Tooltip: Größe ±1 als freie Aktion; Crawler wird abgeleitet. Eintrag im Bogen, kein Dialog. | S | P1 |
| Amphibious | Anzeige | N | Nur Text. | S | Basis |
| Auto-stabilized | Automatik | R | Wie der Item-Effekt "braced" auch für das Merkmal: Heavy-Waffen gelten als abgestützt, Zeile im Angriffsdialog. | S | Basis |
| Baneful Presence | Angebot | P,R | −10 auf Willpower im Bereich X einmal pro Probe. Distanz automatisch ermitteln, sonst SL. Keine neue Ausnahme aus ungeprüftem Iron Faith. | S | Basis |
| Bestial | SL | N | Hinweis an die SL (Überleben gelingt, WP-Probe bei Furcht). | S | Basis |
| Blind | Angebot | R | Angriffsdialog: WS −30, mit Blind Fighting −15; Seh- und BF-Proben scheitern, SL klärt Ersatzsinne. Hinweiszeile, Abzug als Kästchen. | M | P1 |
| Brutal Charge | Angebot | R | Schadensdialog: Kästchen "Sturmangriff": +X Schaden je Treffer. | S | Basis |
| Burrower | Anzeige | N | Nur Text. | S | Basis |
| Crawler | Automatik | S | Bewegungswert: Grundbewegung halbiert (aufgerundet), kein Abzug im schwierigen Gelände, Tooltip mit Herkunft. | S | P1 |
| Daemonic | Regelprüfung | R + Kontext | TB +X für Schaden zusätzlich zu Unnatural. Nur Daemonic-Zuschlag bei Force, Psi, heiligem Angriff oder Angreifer mit Daemonic entfernen. Undying automatisch ableiten. TB 4 + Unnatural 2 + Daemonic 3 ergibt 9 bzw. 6. | neu bewerten | Geprüft S. 135 |
| Dark-sight | Angebot | R | Angriffsdialog: Sichtkästchen "Dunkelheit": kein Abzug. | S | Basis |
| Deadly Natural Weapons | Bestand | R | Läuft. Ergänzt: Zeile. | S | Basis |
| Fear | Angebot | R | Furchtprobe der Spieler: Dialog mit Tabelle 4-5 (Stufe 1: 0, 2: −10, 3: −20, 4: −30) als vorgeschlagener Abzug, Immunitäten (From Beyond, Jaded, Iron Resolve …) vorher geprüft und angezeigt. | M | P1 |
| Flyer | Anzeige | N | Nur Text. | S | Basis |
| From Beyond | Regelprüfung | R + Kontext | Immun gegen Fear, Pinning, Wahnsinnspunkte sowie geistvernebelnde, kontrollierende oder täuschende Psiwirkungen. Keine pauschale Immunität gegen alle sozialen Proben oder alle Psiangriffe. | neu bewerten | Geprüft S. 136 |
| Hoverer | Anzeige | N | Nur Text. | S | Basis |
| Incorporeal | Regelprüfung | R + Kontext | Stealth +30, Hoverer (6), Durchdringen fester Materie. Gewöhnliche Waffen wirkungslos. Dämonen, Psi, Warp-Kreaturen, Körperlose und Force-Waffen berücksichtigen. Eigene physische Angriffe benötigen eine passende Ausnahme. Unklare Quelle vor Schadensbuchung vom SL prüfen lassen. | neu bewerten | Geprüft S. 136 |
| Machine | Bestand | R | Läuft (X Rüstung, nicht zusammen mit Natural Armor). Ergänzt: Hinweise auf Atem, Vakuum, extreme Kälte und geistbeeinflussende Psikräfte als Zeilen, kein pauschaler Schutz gegen Psi. | M | P1 |
| Mechanicus Implants | Anzeige | N | Nur Text, keine freie Technikklasse (siehe Haywire). | S | Basis |
| Mind Lock | Regelprüfung | R + Kontext | Außerhalb der Programmierung ohne anerkannten Befehlsgeber Int +20, bei Fehlschlag 1 Runde Stunned. SL kann Immunität gegen vergleichende soziale Proben festlegen. Bei Interaktion vor Kosten prüfen. | neu bewerten | Geprüft S. 137 |
| Multiple Arms | Regelprüfung | R + Kontext | +10 Athletik nur beim Klettern/Schwimmen. X zählt alle Arme. Zusatzangriffe je vollem Paar nach Mehrwaffenregeln mit passender Bewaffnung und Two-Weapon Wielder prüfen. Im Planer ausweisen, keine doppelte Erzeugung durch normale Nebenhand. Bei unklarer Kombination SL bestätigt Angriffsliste. | neu bewerten | Geprüft S. 137 |
| Natural Armor | Bestand | R | Läuft. Ergänzt: Zeile in der Rüstungsübersicht. | S | Basis |
| Natural Weapons | Bestand | R | Läuft. Ergänzt: Hinweise Parade nicht möglich, nicht entwaffnungsfähig. | S | P1 |
| Phase | Anzeige | N | Nur Text. | S | Basis |
| Psyker | Bestand | S | Läuft (PR, Fokus). | S | Basis |
| Quadruped | Regelprüfung | R + Kontext | Normale durch AgB bestimmte Bewegung verdoppeln. Für jedes zusätzliche Beinpaar über vier Beine hinaus danach +2 Bewegung berücksichtigen. | neu bewerten | Geprüft S. 137 |
| Regeneration | Regelprüfung | R + Kontext | Am Beginn des eigenen Zuges freiwillige T-Probe, höchstens einmal. Erfolg entfernt X Schaden bis zum tatsächlichen Schaden. Kein zweiter Trigger durch Rundenwechsel oder Reload. | neu bewerten | Geprüft S. 138 |
| Sanctioned | Bestand | R | Läuft. | S | Basis |
| Size | Automatik | R,S | Tabelle 4-6 für Treffer, Heimlichkeit und Grundbewegung gemeinsam: Größe 5 → +10, −10, AgB+1. Angriffsdialog zeigt "Größe des Ziels: +X", Stealth-Probe zeigt "−X". | M | P1 |
| Sonar Sense | Anzeige | N | Nur Text. | S | Basis |
| Soul Bound | Angebot | R | Perils-Karte: zusätzlichen Würfel anbieten und Wahl der zu ersetzenden Stelle. | M | P1 |
| Stampede | SL | N | SL-Hinweiskarte nach gescheiterter WP-Probe mit Bewegung und betroffenen Zielen. | S | P1 |
| Stuff of Nightmares | Regelprüfung | R + Kontext | Undying ableiten. Immun gegen Blutverlust, Stunning und die meisten Umweltgefahren. Nicht direkt vernichtende Krit-Effekte ignorieren, außer bei Psi, Force oder heiligem Angriff. Krit-Schaden und Krit-Effekt unterscheiden. Umweltgrenzfälle SL. | neu bewerten | Geprüft S. 138 |
| Sturdy | Angebot | R | Verteidigungsdialog Ringen/Niederschlagen/Takedown: Kästchen +20. | S | Basis |
| Touched by the Fates | Regelprüfung | R + Kontext | NSC erhält X Fate, reguläre Nutzung und Verbrennen nach SL-Entscheidung. Angriffe nutzen Righteous Fury. Keine Auffüllung bei Neuladen. | neu bewerten | Geprüft S. 139 |
| Toxic | Folgeprobe | K,Z,R | Waffenqualität läuft. Kreaturenmerkmal separat: wer die Kreatur im Nahkampf verletzt, prüft am eigenen Zugende Zähigkeit mit −10×X; Fehlschlag 1W10 Energie ohne Rüstung und TB. Hinweiskarte an die SL, Mehrfachtreffer-Auslegung bei der SL. | M | P1 |
| Undying | Regelprüfung | R + Kontext | Immun gegen Krankheiten, Gifte und toxische Effekte, kein Atembedarf, vakuumfest. Vor Toxic-Folgen prüfen. Vererbte Quellen nach Regel-ID zusammenführen. | neu bewerten | Geprüft S. 139 |
| Unnatural Characteristic | Regelprüfung | R + Kontext | X erhöht den Bonus der gewählten Eigenschaft. Nur erfolgreiche Tests mit ihr erhalten zusätzlich aufgerundet X/2 EG. X=1/3/4 liefert +1/+2/+2. Kein Bonus auf Fehlschläge, kein zweites Aufrunden im Vergleich. | neu bewerten | Geprüft S. 139, 22 |
| Unnatural Senses | Anzeige | N | Nur Text. | S | Basis |
| Warp Instability | Regelprüfung | R + Kontext | Nach erlittenem Schaden bis Ende des nächsten eigenen Zuges verfolgen, ob die Kreatur jemand anderem Schaden oder Wahnsinnspunkte zufügte. Andernfalls WP-Probe. Fehlschlag verursacht 1 plus Misserfolgsgrade Schaden. Schwelle für Rückkehr in den Warp prüfen und SL bestätigen lassen. | neu bewerten | Geprüft S. 139 |
| Warp Weapons | Angebot | R | Schadensdialog: Kästchen "Rüstung umgehen", nicht für psychoaktive/geschützte Rüstung, Schutzfeld normal. | S | P1 |

---

# Anhang · Vollständiger Auftrag für die drei Kampfaktionen


Stand 30.12.2026 · Interaction Attack, Analyse und Binaric Screech · Foundry VTT 13–14 mit optionalem Argon HUD

## 1. Auftrag und Grenzen

Implementiere alle drei Aktionen im tatsächlichen Dark-Maledictum-Projekt auf einem eigenen Feature-Branch. Liefere ausführbaren Code, DE/EN-Texte, Daten, automatisierte Tests, SL-Kurzanleitung und eine Checkliste für zwei Foundry-Clients. Kein automatischer Merge, kein Deployment, keine Änderungen an produktiven Welten. Arbeite ohne routinemäßige Rückfragen weiter. Bei unklaren Daten sichere Standardwerte verwenden und offene Punkte im Abschlussbericht nennen. Prüfe zuerst lokale Projektvorgaben, Branch, Versionen, Kompendium-Build und vorhandene Regeln. Bestehende Änderungen anderer Autoren erhalten.

Dieser Anhang konkretisiert den Hauptteil. Bei Widersprüchen gelten die Korrekturen des Hauptteils. Der ergänzte Talent-Audit ist Kontext. Die Einzelaufträge der Matrix im Hauptteil folgen als separates Paket. Keine zusätzliche gezielte Tech Attack, kein Combat Hacking, kein Extended Interface und kein System Reboot in diesem Umfang.

## 2. Regelbasis und Konfiguration

| Bereich | Verbindliche Festlegung |
|---|---|
| DH2 Core Rulebook S. 218 | Im eigenen Zug regulär höchstens eine Aktion mit Attack und eine mit Concentration. Zwei halbe Aktionen müssen verschieden sein. Reaktionen getrennt behandeln. |
| DH2 S. 396 | NSC Tech-Priest mit Binaric Screech. Halbe Aktion, Tech-Use +10, sichtbarer Punkt bis 30 m, Haywire-Feld mit Radius Intelligenzbonus in Metern. |
| DH2 S. 147, Tabelle 5-4 | Stärke, technische Auswirkungen und stufenweises Abklingen des Feldes. |
| Hausregeln | Interaction Attack und Analyse einschließlich Skalierung und Zielsperre. SC-Kauf von Binaric Screech, seine Voraussetzungen, Subtypen und Abklingzeit sind Hausregeln. |
| Technische Festlegungen für den Spieltest | Netto-EG-Untergrenze bei gewonnenem Vergleich, Empfänger-Snapshot, Daueranker des Feldes, Abklingzeit ab Einsatzversuch, fehlende Technikzuordnung und NPC-Ausnahmen wie unten. Im SL-Handbuch gesondert nennen. |

SL-Welteinstellungen unter „Dark Maledictum → Kampf → Taktische Aktionen“. Interaction Attack, Analyse und SC-Talent einzeln schaltbar, für diese Kampagne standardmäßig aktiv. SL-Prüfung der situativen Plausibilität standardmäßig aktiv. Keine Abfrage pro nachfolgendem Angriff. NSC-Sonderfähigkeit unabhängig vom SC-Schalter über expliziten Eintrag verfügbar. Beim Deaktivieren neue Anwendungen sperren, laufende Effekte kontrolliert beenden oder nach Bestätigung bereinigen. Keine EP oder Items automatisch entfernen.

## 3. Gemeinsame Bedienung

1. Im eigenen Zug genau einen Gegner anvisieren. Im Argon HUD unter „Halbe Aktionen“ auf „Interaktion“ oder „Analyse“ klicken. Alternativ dieselben Aktionen über den Charakterbogen und den vorhandenen Kampfaktionsdialog starten. Fehlt das Ziel, Zielauswahl anbieten. Mehrere Ziele müssen vor Bestätigung auf eines reduziert werden.
2. Dialog zeigt Quelltoken, Zieltoken, zulässige erlernte Fertigkeiten mit Spezialisierung und aktuellem Wert, kurze Begründung, Kosten und mögliche Wirkungen. Keine Wirkung vorwürfeln. Bei NSC deren tatsächliche Kompetenzen verwenden. Keine Auswahl beliebiger fremder Actors.
3. „Anfragen“ stellt dem SL eine private Karte mit „Zulassen“, „Anpassen“ und „Ablehnen“ zu. Interaktion zeigt Gegenprobe, Analyse den vorgeschlagenen Schwierigkeitsgrad. Eine Ablehnung oder Abbruch vor dem ersten Wurf kostet nichts. Bei SL-eigener Ausführung den Freigabeschritt im Dialog integrieren. Bei deaktivierter Einzelprüfung gültige Vorgaben nutzen. Kein willkürlicher Spielerbonus.
4. „Würfeln“ prüft Zug, Reichweite soweit relevant, Berechtigung, Zielstatus und Aktionskonto erneut. Ein angenommener Wurf verbraucht eine halbe Aktion sowie Attack und Concentration, auch bei Fehlschlag. Keine anschließende reguläre Attacke und kein Aim. Hat der Anwender bereits Aim oder eine reguläre Attacke ausgeführt, vorher sperren. Bewegung als verbleibende halbe Aktion zulassen, sofern regelkonform.
5. Bei Interaktion dem Zielbesitzer oder SL „Gegenprobe würfeln“ anbieten. Sie verbraucht weder Aktion noch Reaktion. Fehlende Verbindung geht an den SL. Nach endgültiger Wurfauflösung einschließlich zulässiger Wiederholungen darf der Anwender bei Erfolg genau eine plausible Wirkung wählen. SL kann bei Verbindungsverlust übernehmen. Keine kostenlose Wiederholung durch Schließen des Fensters.
6. „Effekt anwenden“ legt den Zustand genau einmal am Ziel im Kampf an. Ergebnis im Chat und als Token-Symbol mit Quelle, Dauer, Wert und Wirkung anzeigen. Verdeckte Werte, verdeckte Tokens und geheime SL-Informationen respektieren.

## 4. Interaction Attack · Interaktion

Vergleichende Probe. Ein Ziel muss den gewählten Einfluss wahrnehmen und darauf reagieren können. Keine pauschale Sprachwirkung auf willenlose Servitoren. Mind Lock und andere Immunitäten vorab berücksichtigen. Keine frei erfundene Metergrenze. SL klärt Stimme, Sicht, Vox, Sprache und Plausibilität.

| Anwender | Ziel | Beispiel |
|---|---|---|
| Charm | Willpower | Aufmerksamkeit binden |
| Deceive | Scrutiny | Falsche Warnung oder Befehl |
| Intimidate | Willpower | Gegner einschüchtern |
| Command | Willpower | Autorität ausnutzen |
| Tech-Use | Tech-Use oder explizite SL-Festlegung | Vorhandene Technik zur Ablenkung nutzen, kein Haywire |
| Sleight of Hand | Awareness | Sichtbarer Ablenkungstrick |

Beide Zusatzoptionen Tech-Use und Sleight of Hand sowie abweichende Paarungen nur bei plausibler Begründung. Standard-Gegenprobe über bestehende Regeln auch bei fehlender Ausbildung auflösen. Keine automatische Niederlage allein wegen fehlender Skill-Zeile.

## 5. Analyse

Einzelprobe gegen SL-Schwierigkeit. Kein Gegenwurf. Verbündete müssen die Erkenntnis erhalten können, etwa durch Zuruf, Handzeichen oder Vox. SL kann Empfänger vor Bestätigung aus- oder einschließen.

| Fertigkeit | Passender Kontext |
|---|---|
| Forbidden Lore (Daemonology) | Dämonische Schwäche |
| Forbidden Lore (Xenos) | Fremdartige Anatomie |
| Scholastic Lore (Tactica Imperialis) | Taktik oder Angriffsmuster |
| Logic | Erkennbares Verhaltensmuster |
| Tech-Use | Technische Konstruktion |
| Medicae | Biologischer Schwachpunkt |
| Trade (Armourer) | Panzerung oder Material |

SL-Vorgaben für Schwierigkeit sind +10 offensichtliche Schwäche, ±0 gewöhnlicher Gegner, −10 komplex, −20 selten, −30 fast unbekannt. Das sind Vorschläge. Der SL darf unplausible Anwendungen ablehnen oder die Wirkungsauswahl eingrenzen. Der Spieler wählt keine beliebige Lore ohne die konkrete Spezialisierung.

## 6. Erfolgsgrade und Wirkungen

Verwende das vorhandene Probenergebnis einschließlich finaler Modifikatoren und Talentboni. In src/module/rules/degrees.mjs unterscheiden sich angezeigte dos und regelwirksame ruleDos. Bei erfolgreicher Analyse ruleDos aus dem finalen Ergebnis verwenden. Nur wenn das Feld fehlt, einmalig aus dem Anzeigewert konvertieren. Niemals einen Fehlschlag konvertieren. Keine doppelte Addition von Unnatural oder anderer Bonus-EG.

Für Interaktion entscheidet der vorhandene Vergleichsresolver samt Gleichstand und Wiederholungen. Bei Niederlage oder ungelöstem Gleichstand kein Effekt. Bei eindeutigem Sieg vorhandene Netto-EG verwenden. Fehlen diese, erfolgreiche Regel-EG des Anwenders minus erfolgreiche Regel-EG des Gegners, dessen Fehlschlag zählt 0. Bei feststehendem Sieg mindestens 1. Keine zusätzlichen Stufen aus gegnerischen Misserfolgsgraden. Scheitern beide, wählt der SL gemäß S. 24 Patt oder Wiederholung beider Proben bis zur Entscheidung. Abweichende Projektkonvention im Audit melden und gezielt testen. Chat trennt sichtbare EG, maßgebliche EG und Effektstufe.

| Aktion und gewählter Effekt | 1–2 EG | 3–4 EG | ab 5 EG | Genaue Anwendung |
|---|---:|---:|---:|---|
| Interaktion · Ablenken | −10 | −15 | −20 | Dodge oder Parry des markierten Gegners |
| Interaktion · Behindern | −10 | −15 | −20 | WS-/BS-Angriff des markierten Gegners |
| Analyse · Schwachstelle erkennen | +10 | +15 | +20 | WS-/BS-Angriff eines Empfängers gegen den markierten Gegner |
| Analyse · Angriff vorhersehen | +10 | +15 | +20 | Dodge oder Parry eines Empfängers gegen Angriffe dieses Gegners |
| Analyse · Panzerung analysieren | +1 | +2 | +3 | Effektiver Durchschlag jedes anwendbaren Treffers eines Empfängers gegen diesen Gegner |

Interaktion belastet den Gegner selbst. Analyse gilt nur für die berechtigte Seite. Empfänger als konkrete Combatant- oder Token-UUIDs bei Anwendung festhalten, einschließlich Anwender für eventuelle zulässige Reaktionen. SL kann Zuordnung korrigieren. Keine Ableitung allein aus Spieler-Ownership. Ein Gegner kann genau einen dieser fünf Effekte tragen. Solange er existiert, beide Aktionen gegen dieses Ziel sperren. Andere Ziele bleiben zulässig. Keine Addition oder Überschreibung dieser fünf Wirkungen untereinander. Falls in einem Wurf wegen zweier verschiedener markierter Tokens mehrere dieser fünf Effekte greifen würden, nicht summieren. Vor Wurf SL-Auswahl mit Quellen anzeigen, ohne verborgene Daten offenzulegen. Andere reguläre Modifikatoren bleiben nach bestehenden Regeln wirksam.

Dauer ab Anwendung bis unmittelbar vor Beginn des nächsten eigenen Zuges des Anwenders. Bei Initiativwechsel an dessen Identität binden. Keine pauschale Rundenende-Löschung. Bei Entfernung des Quell- oder Zielcombatants Zustand bereinigen. Bei Bewusstlosigkeit oder übersprungenem Zug Ablauf am vorgesehenen Zug prüfen, andernfalls SL-Bereinigung ermöglichen. Kein klebender Effekt nach Kampfende.

## 7. Binaric Screech · Binarischer Schrei

### Erwerb und Aktionskosten

- NSC mit ausdrücklicher Sonderfähigkeit gemäß S. 396. Halbe Aktion, Tech-Use +10. Keine SC-Kaufvoraussetzungen, kein zusätzlicher SC-Cooldown oder nachträglich erfundene NSC-Subtypen. Vorhandenes NSC-Profil beachten.
- SC-Hausregel als eigenes Tier-3-Talent im Quellkompendium mit stabiler ID, INT 45, Tech-Use +20, Mechanicus Implants, Aptitudes Intelligence und Tech. Kosten über vorhandene EP-/Aptitude-Logik. Erwerb, Voraussetzung, Rücknahme, Doppelkäufe und Anzeige im Talentbrowser testen. Nur gekaufte oder ausdrücklich vom SL gewährte Fähigkeit berechtigt. Keine automatische Vergabe an alle Mechanicus-Charaktere.
- SC halbe Aktion (Attack, Concentration), Tech-Use +10, 1W5 Runden Abklingzeit. Für diese Implementierung beginnt sie beim verbindlichen Einsatzversuch, auch bei Fehlschlag oder wirkungslosem Feld. Ergebnis N bedeutet erneute Nutzung frühestens zum eigenen Zug in Runde R+N. Beispiel Runde 3, Wurf 2, wieder nutzbar ab eigenem Zug in Runde 5. Nur einmal auswürfeln und dauerhaft im Kampf speichern. Anzeige „Bereit ab Runde 5“. Ein Wiederholungswurf erzeugt keine zweite Abklingzeit. Bei Kampfende löschen.
- Sind NSC-Fähigkeit und SC-Talent gleichzeitig vorhanden, nur ein Button. SC können den Cooldown nicht über ein zweites Item umgehen. Ausdrücklicher SL-Override mit Protokoll.

### Bedienung und Fläche

1. „Binarischer Schrei“ öffnet eine Punktwahl auf dem aktiven Canvas. Kein gegnerischer Zieltoken erforderlich. Sichtlinie und 30 m inklusive Grenze vom handelnden Token prüfen. Szenenmaßstab beachten. Für nicht in Meter umrechenbare Einheiten SL-Klärung verlangen. Keine ungeprüfte Gleichsetzung Pixel = Meter.
2. Position wählen. Kreis mit aktuellem effektivem INT-Bonus als Radius in Metern anzeigen. INT 50 ohne weitere Effekte ergibt 5 m Radius. Die Reichweite begrenzt den Mittelpunkt. Vorschau ohne dauerhaftes Dokument, keine Kosten bei Escape. Vor „Auslösen“ vor Eigen- und Verbündetentreffern warnen. SL sieht zusätzlich verborgene Ziele.
3. Technik der Szene, Verbündete, Gegner und Anwender im Feld gleich behandeln. Hausregel zur Geometrie, falls keine bestehende Flächenregel vorhanden ist: Kreis berührt belegte Tokenfläche einschließlich Rand. Große Tokens nur einmal erfassen. Keine zweite Sichtprüfung zu jedem Betroffenen als zusätzliche Immunität erfinden. Höhen, Wände und fragliche Deckgrenzen über vorhandene Flächenlogik oder SL-Korrektur behandeln.
4. Bei Erfolg einmal 1W10 für das gesamte Feld, bei 9–10 zusätzlich einmal 1W5 Felddauer. Dieser W5 ist unabhängig vom SC-Cooldown. Keine Einzelwürfe je Token, Waffe oder Client. Bei Fehlschlag kein Feld. Bei 1–2 Ergebnis im Chat, kein persistentes wirkungsloses Template.
5. Sichtbare, stationäre Zone mit Tooltip, aktueller Stufe, verbleibender Dauer und SL-Buttons „Betroffene prüfen“, „Stufe korrigieren“ und „Feld beenden“. Änderungen an Tokenposition, Teleport, Erzeugung, Entfernung und Ausrüstungswechsel berücksichtigen. Neue Teilnehmer erhalten die aktuelle Stufe. Außerhalb des Feldes fällt dessen Einfluss weg. Bereits erlittene Fatigue bleibt.

### Haywire nach DH2 S. 147

| W10 | Stufe | Regelwirkung |
|---|---|---|
| 1–2 | Insignificant | Keine Auswirkung. |
| 3–4 | Minor Disruption | −10 auf technologieabhängige Aktionen, darunter Tech-Use, Fernkampf ohne Primitive sowie körperliche Aktionen beim Tragen von Servorüstung oder Einsatz von Kybernetik. Grundbewegung bei Servorüstung −1. |
| 5–6 | Major Disruption | Entsprechend −20 statt −10. Grundbewegung bei Servorüstung −3. Technische Nahkampfwaffen als entsprechende primitive Waffe behandeln. |
| 7–8 | Dead Zone | Technik fällt aus. Servorüstung ohne Energie, Bewegung 1. Interner kybernetischer Organersatz führt zu 1 Fatigue pro Runde. Technische Nahkampfwaffen als entsprechendes Low-Tech-Modell. |
| 9–10 | Prolonged Dead Zone | Wie Dead Zone für insgesamt 1W5 Runden, anschließend direkt Major. Keine zusätzliche volle Dead-Zone-Runde. |

**Zeitmodell für Foundry** – Falls der Bestand keine verbindliche abweichende Regel hat, an die Initiativeposition des Auslösers ankern. Ein Intervall läuft bis zum Beginn seines nächsten Zuges. Beispiel W10=8 in Runde 2 ergibt Dead Zone sofort, Runde 3 Major, Runde 4 Minor, Runde 5 Ende. W10=10 mit Dauer 2 ergibt Dead, Dead, Major, Minor, Ende. Die Störung bleibt bei Tod oder Entfernung des Urhebers ortsfest. Fallback auf gespeicherten Initiativeanker oder SL-Fortschaltung, keine doppelte Reduktion bei Rundenwechsel. Bei Kampfende Restdauer ausdrücklich in den SL-Dialog übernehmen und manuell fortsetzen oder beenden. Kein verwaistes Template.

**Überlappung** – Nur stärkste Stufe an jedem Ort. Schwächere oder gleich starke neue Würfe im gleichen Bereich verändern eine stärkere bestehende Wirkung nicht und setzen deren Dauer nicht zurück. Stärkere ersetzen schwächere im gemeinsamen Bereich. Bei nur teilweise überlappenden Kreisen die unabhängigen Randbereiche bewahren. Keine doppelte Fatigue, keine mehrfache Bewegungsreduktion. Bei ungeklärten geometrischen Restflächen SL-Entscheidung anbieten. Regelentscheidung zu gleichen Stufen und Teilüberdeckung dokumentieren. Pro Organträger höchstens 1 Fatigue je Kampfrunde, im Test beim ersten Kontakt mit aktiver Dead Zone dieser Runde buchen. Mehrere Organe, Aus- und Wiedereintritt, zwei Clients oder erneutes Laden erzeugen keine weitere Buchung. Bereits gebuchte Fatigue nicht beim Feldende entfernen.

### Technikzuordnung und Schutz vor Datenverlust

- Existierende Weapon Specials, Waffenklassen, Munition, Rüstung, Implantate und Item-Effekte prüfen. Klassifikation über strukturierte IDs und lokale Overrides. Trenne technische Funktion, Primitive, rein mechanische Grundfunktion, Servorüstung, aktives Implantat, Organersatz, Schutzfeld und unabhängige Psiwirkung. Kein bloßer Namensvergleich und keine pauschale Gleichsetzung „Force = Power Field“.
- Bei Minor oder Major nur einen Haywire-Malus pro Probe anwenden, selbst bei Lasgun, Bionik und Servorüstung zugleich. Nur technisch betroffene Aktionen modifizieren. Kein Malus auf eine rein geistige Lore-Probe wegen eines bionischen Arms. Keine generelle Senkung aller Charakteristiken.
- Bei Dead Zone abhängige Geräteaktionen vor dem Verbrauch von Munition oder Ressourcen sperren. Betroffene Schutzfelder und angetriebene Boni aus der effektiven Rechnung nehmen. Physische Panzerung bleibt erhalten, soweit keine spezielle Regel etwas anderes bestimmt. Keine permanente Zerstörung von Ausrüstung. Technikgestützte Nahkampfwaffe über temporäres Ersatzprofil mit konkreter Zuordnung behandeln. Bei unklarem Ersatzprofil oder Machine-NSC „SL entscheidet“ anzeigen. Keine automatisch erfundenen Schadenswerte, kein pauschaler Tod, keine automatische Bewusstlosigkeit.
- Vorhandene Ladehemmung, Überhitzung, Beschädigung, Qualität, eingebettete Mods, Munition und aktuelle Ausrüstung bleiben erhalten. Nur die temporäre Wirkung ableiten. Keine gesamten Actor- oder Item-Snapshots zurückschreiben. Bei geänderten Gegenständen oder weitergereichten Waffen aktuelle Feldzugehörigkeit neu prüfen.
- Verwende einen gemeinsamen Haywire-Resolver auch für vorhandene Granaten und Waffen mit Haywire (X). Deren eigene Radius- und Wurfmodifikatoren beibehalten, keinen SC-Cooldown anwenden. Keine zweite Auslösung neben existierenden Effekten.

## 8. Technische Integration

Im geprüften main waren folgende Einstiegspunkte vorhanden. Im Arbeitsbranch vor Änderungen tatsächliche Aufrufketten verfolgen. Dateinamen sind Orientierung, keine Aufforderung zu parallelen Implementierungen.

| Pfad unter src/module | Aufgabe |
|---|---|
| hooks-manager.mjs | Bestehende Registrierung, API und Lifecycle verwenden. |
| rules/combat-actions.mjs, rules/hud-actions.mjs | Zentrale Aktionsdefinitionen und HUD-Gruppierung. |
| combat/action-account.mjs, rules/action-account.mjs | actionChoices, guardAction, guardCombatAction und spendAction auf tatsächliches Buchungsverhalten prüfen. Keine doppelte Abbuchung. Concentration ebenso zuverlässig wie Attack verfolgen. |
| actions/combat-action-manager.mjs, combat/conditions.mjs | Bestehende Verarbeitung processTurnStart und Zustandsablauf erweitern. |
| actions/gm-executor.mjs | Vorhandene Ausführungswahl, Anfragen und runOnce nach Prüfung wiederverwenden. |
| rules/degrees.mjs, rules/talent-rules.mjs | EG und Talente über vorhandene Auswertung. |
| actions/combat-resolution-manager.mjs | Verteidigungsanfrage, gegnerbezogene Modifikatoren, bestätigte Treffer und Schadenszuweisung. Auch einfachen Nahkampf ohne Opposed-Modus prüfen. |
| combat/movement.mjs und bestehende Bewegungsregeln | Grundbewegung und Feldwechsel. |
| src/packs/talents, Sprachdateien, Argon-Integrationsmodul | Talentquelle, Labels, Aktionsbuttons und Tooltip. Pfade des optionalen Moduls im Workspace ermitteln. |

### Argon HUD und Fallback

Drei kompakte Buttons im bestehenden Stil unter halben Aktionen. Interaktion mit Sprechblase, Analyse mit Fadenkreuz/Lupe, Binarischer Schrei mit Zahnrad/Schallwellen. Tooltip nennt Kosten, Subtypen, Voraussetzung, Reichweite, Gegenprobe oder Cooldown sowie Sperrgrund. SC ohne Talent sehen den Schrei nicht. Allgemeine Aktionen ohne passende Fertigkeit deaktiviert mit Hinweis. Keine doppelte Anzeige als generische und eigene Aktion. Aktualisieren bei Zug-, Ziel-, Token-, Item- und Zustandsänderung. Keine zweite Aktionsleiste einführen.

Gemeinsamer Aufruf aus HUD, Sheet, NSC-Bogen und Makro. Bei getrenntem Argon-Repository dessen tatsächliche Verfügbarkeit prüfen. Ist es nicht zugänglich, System-API, Bogen-Fallback und getesteten Übergabevertrag liefern. Adapteränderungen als konkreten Integrationsschritt dokumentieren und HUD nicht als live abgeschlossen ausgeben. Kein Patch fremder Foundry-Core-Dateien. System muss ohne Argon starten und spielbar sein.

### Automatische Kampfrechnung

1. Zentraler, nebenwirkungsfreier Resolver für Quelle, Gegenüber, tatsächliches Ziel, Aktion, Probenart, Waffe, Treffer, Feldkontext und aktiven Kampf. Rückgabe als Modifikatorliste mit Quell-ID, Erklärung, Betrag, Gültigkeit sowie Sperrgründen. Jeder Beitrag pro Wurf und Ziel höchstens einmal. Dialogvorschau und tatsächlicher Wurf verwenden dieselbe Logik.
2. Beim Angriff markierten Angreifer auf Behindern und tatsächlichen Verteidiger auf Schwachstelle prüfen. Bei Abwehr markierten Verteidiger auf Ablenken und ursprünglichen Angreifer auf Angriff vorhersehen prüfen. Quell- und Zieltoken aus der Angriffskarte nehmen, nicht vom inzwischen angewählten Token. Dodge und Parry in allen Modi einschließlich Reaktionen, Nebenhand, Konter und automatisierter Chatwürfe erfassen. Keine Zusatzreaktionen gewähren.
3. Probe vor dem Wurf modifizieren. Existierende Grenzen und Bonus-EG anwenden. Trefferzahl, Accurate, Inescapable Attack, Eye of Vengeance, One-on-One, Lightning/Swift Attack, Salven und Righteous Fury bleiben beim bestehenden Resolver. Keine zusätzlichen EG oder Treffer von Hand addieren. Temporäre Modifikatoren verändern weder WS-Bonus noch Grundwerte. Bereits gültige DM-Hausregeln zur Treffergrenze erhalten.
4. Panzerungsanalyse als eigener flacher DS-Beitrag je berechtigtem Treffer nach waffeneigenen Multiplikatoren vor AP-Abzug. Keine Vervielfachung durch Razor Sharp, kein direkter Schaden, kein Abzug von TB, keine negative effektive Rüstung. Bei Rüstungsumgehung wirkungslos. Zusammenspiel mit vorhandenen DS-Quellen im Chat erklären.
5. Für Salven, Flächen, mehrere Angriffsziele und umverteilte Treffer pro tatsächlichem Ziel prüfen. Bei gemeinsamem Wurf mit unterschiedlichen Zielwerten denselben Würfelwert verwenden. Keine zusätzlichen Angriffspools oder mehrfach verbrauchte Munition. Bei Umverteilung ursprüngliche Trefferobergrenze und Zulässigkeit der Folgetreffer einhalten. Boni eines markierten Ziels nie pauschal auf unmarkierte Ziele übertragen.
6. Bei bestätigtem Wurf relevante Regelquellen und Zielkontext speichern, damit spätere Schadenszuweisung und Undo denselben Angriff auflösen. Neue Gegenprobe mit ihrer beim Ablegen gültigen Situation berechnen. Änderungen zwischen Vorschau und Bestätigung vor Kosten prüfen und anzeigen. Keine Manipulation der aktuell gewählten Waffe für alte Karten.

## 9. Mehrspieler, Speicherung und Wiederherstellung

- Persistenter kampfbezogener Datensatz mit Schema-Version, Vorgangs-ID, combatUuid, sourceCombatantId, sourceTokenUuid, targetTokenUuid oder templateUuid, Empfänger-UUIDs, Aktions-ID, Effekt-ID, Stärke, Startanker, Endbedingung, verbrauchten Auslösern und Chatreferenz. Nur nötige Werte, keine kompletten Actors. Spielersicht auf notwendige Angaben begrenzen. Token-Symbol ist eine Anzeige, keine zweite Regelquelle. Bei verknüpften Actors keine globale Veränderung anderer Tokens.
- Für fremde Ziele und Felder nur zuständiger aktiver SL als Schreiber. Anfragende Identität, Tokenrechte, aktiven Zug, Fähigkeit, Auswahl, Gegner, Szene, Reichweite, Kosten und aktuelle Sperren beim Ausführen validieren. Clientdaten zu Bonus, Erfolg und IDs nicht blind vertrauen. Berechtigungen der verwendeten Foundry-Schnittstelle dokumentieren. Ohne verfügbaren SL kein unbestätigter Fremdeffekt und keine Kosten vor dem Wurf.
- Vor der ersten verbindlichen Probe konkurrierende Anwendungen gegen dasselbe Ziel serialisieren. Reservierung bei Abbruch vor dem Wurf, Ablehnung oder ungültiger Anfrage freigeben. Vorgang nach Wurf mit gespeichertem Ergebnis fortsetzen, niemals kostenlos neu würfeln. Abgelaufene Karten dürfen keine neue Wirkung erzeugen.
- Mehrfachklick, zwei SL-Clients, erneute Socket-Nachrichten, GM-Wechsel, Disconnect, Reload und Initiativewechsel müssen idempotent abgefangen werden. Ein Fehler nach einer Teiländerung führt zu kontrollierter Wiederaufnahme oder sichtbarer SL-Reparatur. Keine pauschale Rücksetzung fremder Aktionen. Undo entfernt nur eigene, noch sicher umkehrbare Einträge. Folgewürfe und zwischenzeitlich entstandener Schaden erfordern SL-Prüfung.
- Ereignisgesteuert aktualisieren. Keine permanenten Timer pro Token und keine vollständige Szenensuche pro Frame. Beim Laden Szene, Tracker, Zustände und Templates abgleichen. Nur eigene abgelaufene Daten löschen. Für Encounter außerhalb eines aktiven Trackers keine erfundene Dauer. SL darf manuell starten, fortschalten und beenden oder erhält einen klaren Hinweis, dass ein gestarteter Kampf nötig ist.

## 10. Abnahmetests

Für jede Logikgruppe automatisierte Positiv- und Negativtests erstellen. Zusätzlich die folgenden Integrationsfälle mit reproduzierbaren Würfen dokumentieren und, soweit eine Foundry-Instanz verfügbar ist, im echten Spiel ausführen. Nicht getestete Punkte offen lassen.

| ID | Testfall | Erwartetes Ergebnis |
|---|---|---|
| A01 | Interaktion, Analyse, SC-Schrei jeweils aus Bogen und HUD | Exakt eine halbe Aktion, Attack und Concentration belegt. Bewegung bleibt möglich. |
| A02 | Vorher Aim oder Standardangriff, danach Unterstützung und umgekehrt | Unzulässige Kombinationen gesperrt. Abwehrreaktion separat verfügbar. |
| A03 | SL lehnt ab, Escape, fehlendes Ziel, zwei Ziele | Keine Kosten, kein Wurf. Echte misslungene Probe kostet Aktion. |
| A04 | Analyse Zielwert 45, Wurf 44 ohne weitere Boni | Angezeigt 0 EG, Regelwert 1, Stufe 1. Wurf 46 scheitert. |
| A05 | Regel-EG 1, 2, 3, 4, 5, 8 | Werte 10, 10, 15, 15, 20, 20 bzw. DS 1, 1, 2, 2, 3, 3. |
| A06 | Vergleich 5 gegen 2 erfolgreiche Regel-EG | Netto 3, Stufe 2. Gleichstand gemäß Resolver, keine automatische Belohnung. |
| A07 | Ziel A abgelenkt, Ziel B unmarkiert | A Dodge und Parry −Stufe. Kein Abzug bei B oder für A beim Angriff. |
| A08 | A behindert, greift im Nah- und Fernkampf an | WS- und BS-Angriff reduziert. Kein allgemeiner Abzug auf andere Proben. |
| A09 | Analyse zugunsten zweier SC, dritter außerhalb der Kommunikation | Nur zugelassene Empfänger profitieren gegen A. Kein Bonus gegen B oder dessen Verbündete. |
| A10 | Angriff vorhersehen, A statt B greift an | Dodge und Parry nur gegen A verbessert, auch bei gewechseltem Ziel im UI. |
| A11 | Panzerungsanalyse +2, Basis-DS 3, AP 4, TB 3, Schaden 10 | Effektiver DS 5, Rest-AP 0, 7 Schaden. Kein DS-Leak auf Zweitziel. |
| A12 | WS 50, Lightning Attack −10, Analyse +20, Wurf 35 | Zielwert 60, 3 sichtbare und 4 Regel-EG ohne weitere Boni. WSB bleibt 5. Vorhandenes DM-Cap gesondert beachten. |
| A13 | Zwei Unterstützer gegen A oder parallele Spielereingaben | Genau ein Zustand. Zweiter Versuch gegen gesperrtes Ziel vor Wurf kostenfrei abweisen. |
| A14 | Initiative verschoben, Anwender zuletzt in Runde, Reload am Rundenwechsel | Ablauf erst zum nächsten eigenen Zugbeginn, genau einmal. |
| B01 | SC ohne Talent, Talent mit fehlender Voraussetzung beim Erwerb, NSC-Sonderfähigkeit | Kaufprüfung korrekt. Kein freier SC-Zugriff über Mechanicus Implants. NSC ohne SC-Cooldown. |
| B02 | INT 50, freier Punkt 30 m, 30,1 m und ohne Sicht | 30 m gültig, Radius 5 m. Andere Fälle gesperrt. |
| B03 | W10 jeweils 1 bis 10 erzwingen | Alle fünf Stufen stimmen. Ein gemeinsamer Feldwurf. Kein Feld bei 1–2. |
| B04 | W10 10, Felddauer 2, Cooldown 4 | Dead, Dead, Major, Minor, Ende. Beide W5-Werte getrennt. |
| B05 | Minor mit Bionik, Lasgun und Servorüstung | Nur −10, Grundbewegung −1. Major −20 und −3. Dead Zone Bewegung 1. |
| B06 | Verbündeter, Anwender und Gegner mit zwei internen Organen im Feld | Keine Freundausnahme. Je Organträger höchstens 1 Fatigue pro Runde, auch bei Wiedereintritt. |
| B07 | Zwei Felder überlappen teilweise, Quelle stirbt | Keine Addition, schwächeres Feld verkürzt stärkeres nicht. Randbereiche und Ablauf bleiben korrekt. |
| B08 | Geladene, beschädigte, modifizierte Waffe bei Dead Zone und danach | Keine unzulässige Schussabgabe. Bestehende Schäden, Munition und Zustand nach Ende unverändert. |
| B09 | Wechsel in und aus Feld, Bionik, primitive Waffe, Schutzfeld, Power Sword | Aktueller effektiver Zustand nach Bewegung richtig, Ersatzprofil nur vorübergehend. |
| F01 | Zwei Tokens gleicher verknüpfter Actor, zwei aktive SL, Doppelklick | Keine fremde Markierung und keine doppelte Buchung. |
| F02 | Abbruch nach erstem Wurf, Reconnect, veraltete Chatkarte | Fortsetzung mit Originalergebnis oder SL-Reparatur, keine Wiederholung. |
| F03 | Argon an/aus, DE/EN, V13/V14, Spieler und SL | Bedienelemente ohne doppelte Registrierung, Bogen-Fallback funktioniert. |
| F04 | Einfacher und vergleichender Nahkampf, Fernkampf, Gegenangriff, Zweiwaffenkampf, Multi-Target | Richtige Quelle, Richtung, Zielbindung und transparente Einzelbeiträge. |
| F05 | Kampflöschung, alte Szene, Undo, deaktivierte Hausregeln | Keine verwaisten Boni, kein fremder Datenverlust, offizieller NSC unverändert. |

## 11. Fertigstellung

- Regelwerte an einer Stelle halten. Kein doppelter Regelcode in HUD, Chat und Bogen. Tests der reinen Regelfunktionen, Persistenztests und vollständige bestehende Suite ausführen. Pack-Build und Lokalisierung validieren.
- Dokumentiere unter docs/ die Hausregeln getrennt vom DH2-Wortlaut, den SL-Ablauf mit tatsächlichen Buttonnamen, die Effektquellen, unterstützte Versionen, Wiederherstellung und noch nötige Sichtprüfungen. Beschreibe die Installation eines eventuell getrennten Argon-Pakets.
- Liefere am Schluss Branch, Commit, geänderte Dateien, Testbefehle und Ergebnisse, verbleibende Annahmen und Blocker. Automatisierte Tests, simulierte Integrationsfälle und echte Foundry-Sitzungen getrennt ausweisen. Keine Live-Abnahme behaupten, wenn nur Code geprüft wurde.