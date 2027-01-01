# Foundry-Testliste: Abgleich mit dem Code

Grundlage: `DM-Foundry-Testliste.html` (166 Fälle: 122 Talente, 41 Merkmale, 3 Hausregeln) gegen den Branch-Stand. **Nichts davon wurde in einem echten Foundry ausgeführt.** „Umgesetzt“ heißt: es gibt Code, der den Fall abdecken soll. Ob der Fall am Tisch besteht, zeigt erst der Foundry-Test. Die Spalte „Unit-Test“ nennt Testdateien, die den Namen erwähnen (grobe Suche, keine Garantie, dass genau dieser Fall geprüft wird).

| Stand | Anzahl | Bedeutung |
|---|---:|---|
| ✅ Code vorhanden | 49 | Foundry-Test sinnvoll |
| 🟡 teilweise | 13 | nur Hinweis, Regelmodul ohne bestätigte Anbindung oder Teile fehlen |
| ⬜ echte Lücke | 51 | Test würde fehlschlagen: nichts im Code |
| ⬜ bewusst nur Text | 52 | Art „Text offen“ / „Anzeige“ / „SL“: laut Plan nichts zu programmieren (37 Erweiterungstalente gesperrt) |
| ➖ entfällt | 1 | |

## ✅ Code vorhanden (Foundry-Test nötig)

| ID | Name | Art | Befund | Unit-Test |
|---|---|---|---|---|
| T001 | Ambidextrous | Regelprüfung | Zweiwaffen-Abzug −10 statt −20 (rules/combat-talents) | combat-talents |
| T012 | Frenzy | Regelprüfung | Aktion Vorbereitung, Active Effect (+10/−20, wächst je Runde), WP-Probe-Karte; Verbote nur als Text | tactical-rules, opposed-melee |
| T022 | Quick Draw | Bestand | Waffe ziehen kostet keine Aktion (HUD) | hud-handling, experience |
| T026 | Sound Constitution | Bogen | Bogen zeigt Käufe und bietet „Anwenden“ (+1 max. Wunde je Kauf) | tactical-rules |
| T027 | Takedown | Regelprüfung | Kästchen im Angriffsdialog (Standardangriff/Charge); T-Probe, keine Wunden, Stunned + Prone bei Fehlschlag | tactical-rules |
| T031 | Weapon-Tech | Bestand | Kästchen im Angriffsdialog: +Int-Bonus Schaden und Durchschlag; "einmal je Begegnung" nicht gezählt | talent-rules |
| T034 | Armor-Monger | Bogen | Regelmodul + Zeile im Bogen: Spieler verteilt AP (max. IntB), Pflege „heute“ per Hand | tactical-rules |
| T036 | Bulging Biceps | Bestand | Entfernt die Abstützung für schwere Waffen (combat/heavy-state) | heavy, bracing |
| T044 | Daemonhunter | Altbestand | Proven (3) gegen Dämonen (Kästchen/Daemonic-Merkmal); Wiederholung Wahrnehmung/Psinik nicht angeboten | talent-rules |
| T055 | Hatred | Bestand | +10 WS bei Zielgruppe (Kästchen je Gruppe); Rückzugsprobe nicht angeboten | player-overview, talent-rules, combat-talents |
| T059 | Inescapable Attack | Bestand | −10 je GG auf alle Ausweichversuche (Spezialisierung nötig) | talent-rules |
| T062 | Killing Strike | Regelprüfung | Einmal je Runde am Zugbeginn (1 Fate), gilt für alle Nahkampfangriffe der Runde; Flag am Combatant (Phase 3) | tactical-rules, talent-rules |
| T066 | Marksman | Bestand | Keine Abzüge für lange und extreme Reichweite | talent-rules |
| T068 | One-on-One | Altbestand | Kästchen: zusätzliche GG = ½ WS-Bonus | talent-rules |
| T070 | Precision Killer | Bestand | Kein Abzug für Gezielten Schuss | talent-rules |
| T072 | Purity of Hatred | Altbestand | Vengeful (9) gegen die Hatred-Gruppe | talent-rules |
| T075 | Swift Attack | Bestand | Aktion verlangt das Talent, mehrere Treffer | weapon-mod-model, multi-hit, talent-rules |
| T077 | Two-Weapon Wielder | Bestand | Zweiter Angriff, beide −20 (je Spezialisierung) | pending-attack, combat-talents |
| T078 | Unarmed Specialist | Bestand | Waffenprofil: Deadly Natural Weapons, Schaden wiederholen | unarmed, opposed-melee |
| T079 | Warp Conduit | Bestand | Schicksalspunkt: +1d5 Psi-Rating, +30 auf Phänomene | warp-conduit, warp-tables |
| T080 | Whirlwind of Death | Regelprüfung | Aktionslisten-Eintrag, eine Buchung, Einzelangriffe je gebundenem Ziel (max. WSB) | tactical-rules |
| T087 | Blademaster | Regelprüfung | Ein misslungener Angriff je Runde wird mit Klingenwaffe wiederholt | – |
| T088 | Crushing Blow | Bestand | +½ WS-Bonus Nahkampfschaden | – |
| T091 | Deathdealer | Regelprüfung | Kritisch +Wahrnehmungsbonus (Spezialisierung Nahkampf/Fernkampf) | – |
| T094 | Eye of Vengeance | Bestand | Schicksalspunkt: GG des Angriffs auf Schaden und Durchschlag | – |
| T095 | Favored by the Warp | Bestand | Zwei Phänomen-Würfe, Spieler wählt | warp-tables |
| T098 | Hammer Blow | Bestand | Allout, einzelner Angriff: +½ StB Durchschlag, Concussive (2) | – |
| T101 | Infused Knowledge | Regelprüfung | Nur in der Aktion Analyse (+1 EG bei Scholastic/Common Lore) | tactical-rules |
| T102 | Instrument of His Will | Altbestand | Schicksalspunkt nach Erfolg: +2×WpB Schaden, ignoriert RK | talent-rules |
| T105 | Lightning Attack | Bestand | Aktion verlangt das Talent, mehrere Treffer | multi-hit, talent-rules, combat-talents |
| T108 | Mighty Shot | Bestand | +½ BF-Bonus (aufgerundet) Fernkampfschaden | – |
| T117 | Target Selection | Bestand | Kein Abzug beim Schießen in den Nahkampf | shoot-into-melee |
| T119 | True Grit | Bestand | Kritischen Schaden verringern (assign-damage, Bogen) | npc-critical, combat-resolution |
| T120 | Two-Weapon Master | Bestand | Keine Abzüge mit zwei einhändigen Waffen | combat-talents |
| T121 | Warp Lock | Regelprüfung | Zweiter Knopf auf der Phänomen-Karte: annulliert, 1d5 Schaden, Sperre bis zum nächsten Zug | tactical-rules |
| M012 | Deadly Natural Weapons | Bestand | Natural Weapons ohne Primitive (rules/unarmed) | unarmed, opposed-melee |
| M017 | Incorporeal | Regelprüfung | +30 Stealth als Angebot im Probe-Dialog (data/item-effects.yml) | – |
| M018 | Machine | Bestand | Rüstung in allen Zonen (Stufe), Ammo-Regeln | tactica-encounter, weapon-mod-model, tactical-rules |
| M021 | Multiple Arms | Regelprüfung | +10 Athletik (Klettern, Schwimmen) als Angebot im Probe-Dialog (data/item-effects.yml) | – |
| M022 | Natural Armor | Bestand | Rüstung in allen Zonen (Stufe), zählt nicht mit Machine | – |
| M023 | Natural Weapons | Bestand | Unbewaffneter Angriff 1d10 + SB, kein Parieren (rules/unarmed) | unarmed, opposed-melee |
| M025 | Psyker | Bestand | Psi-Rating und Fokus (Charakterbogen/Elite-Kauf) | psychic-push, psychic-targeting, gm-dashboard |
| M028 | Sanctioned | Bestand | Elite-Kauf und Psi-Start (rules/elite-purchase) | psychic-push |
| M033 | Stuff of Nightmares | Regelprüfung | Kritische Treffer bieten keinen Folgeeffekt an (außer Psi/Force/heilig) | tactical-rules |
| M036 | Toxic | Folgeprobe | Toxic-Test nach Schaden (damage-data / attack-specials) | weapon-mod-model |
| M038 | Unnatural Characteristic | Regelprüfung | Feld je Charakteristik; Unnatural-Grade bei Analyse | – |
| A001 | Interaction Attack | Hausregel | Hausregel-Aktion (Halbe Aktion, SL-Karte Allow/Adjust/Refuse), Wirkung auf Angriff/Verteidigung | – |
| A002 | Analyse | Hausregel | Hausregel-Aktion wie Interaction Attack; Unnatural/Infused Knowledge | – |
| A003 | Binaric Screech · SC | Hausregel | Punktwahl, Feld mit Zerfall Dead→Major→Minor, Region, SL-Knöpfe | tactical-rules |

## 🟡 Teilweise

| ID | Name | Art | Befund | Unit-Test |
|---|---|---|---|---|
| T009 | Enemy | Angebot | Beziehungs-Item (Typ enemy) im Beziehungssystem, nicht als Talent | tactica-enemy-pack, tactica-tracker, tactical-rules |
| T021 | Peer | Angebot | Beziehungs-System (Typ peer) mit Fellowship-Probe; Wert +10×X nicht als Dialogangebot geprüft | state-flags |
| T024 | Resistance | Angebot | Nur Rüstungs-Hinweis; Talent wählt eine Spezialisierung | – |
| T030 | Weapon Training | Regelprüfung | Nur Hinweiszeile im Angriffsdialog (−20), ändert keinen Wurf | tactical-rules, weapon-butt |
| T035 | Battle Rage | Angebot | Nur Hinweis: Parade im Rausch nur mit Battle Rage, nicht erzwungen | opposed-melee |
| T049 | Exotic Weapon Training | Regelprüfung | Nur Hinweiszeile im Angriffsdialog (−20), ändert keinen Wurf | tactical-rules |
| T054 | Hardy | Automatik | Nur Hinweis in den Heilungsdialogen | – |
| M009 | Crawler | Automatik | Bewegung über Größe; Geländeabzug fehlt (kein Geländemodell) | tactical-rules |
| M010 | Daemonic | Regelprüfung | Regelmodul (TB +X, außer Force/Psi/heilig/daemonisch); Anbindung an Schadensabzug nicht bestätigt | weapon-mod-model, tactical-rules, psychic-push |
| M013 | Fear | Angebot | Spielwertung im Tactica-Import, kein Probe-Dialog beim Spieler | tactica-threat, origin-costs, psychic-effects |
| M027 | Regeneration | Regelprüfung | Nur in den Psi-Effekten (Kraft), Merkmal selbst nicht | tactica-threat |
| M029 | Size | Automatik | Regelmodul (Trefferbonus ±10, Stealth, Bewegung); Bewegung angebunden, Angriffsmodifikator nicht bestätigt | tactica-threat, sheet-lang, psychic-sky |
| M037 | Undying | Regelprüfung | Regelmodul (immun gegen Krankheit/Gift/Vakuum); Anbindung im Dialog nicht bestätigt | tactical-rules |

## ⬜ Echte Lücken (Test schlägt heute fehl)

**Angebot** (31): T002 Blind Fighting, T007 Disarm, T008 Double Team, T028 Technical Knock, T039 Constant Vigilance, T040 Contact Network, T042 Counter Attack, T047 Devastating Assault, T048 Double Tap, T050 Face in a Crowd, T052 Hard Target, T058 Independent Targeting, T064 Luminen Shock, T071 Prosanguine, T074 Strong Minded, T083 Adamantium Faith, T086 Bastion of Iron Will, T096 Flash of Insight, T106 Luminen Blast, T107 Mastery, T109 Never Die, T114 Sprint, T115 Step Aside, T118 Thunder Charge, M004 Baneful Presence, M006 Blind, M007 Brutal Charge, M011 Dark-sight, M031 Soul Bound, M034 Sturdy, M041 Warp Weapons

**Regelprüfung** (18): T004 Catfall, T005 Clues from the Crowds, T006 Die Hard, T014 Iron Jaw, T016 Keen Intuition, T020 Nowhere to Hide, T029 Warp Sense, T041 Coordinated Interrogation, T046 Deny the Witch, T056 Hip Shooting, T065 Maglev Transcendence, T085 Assassin Strike, T116 Superior Chirurgeon, M015 From Beyond, M020 Mind Lock, M026 Quadruped, M035 Touched by the Fates, M040 Warp Instability

**Automatik** (2): T023 Rapid Reload, M003 Auto-stabilized

## ⬜ Bewusst nur Text

T003 Bodyguard, T010 Ferric Summons, T011 Flagellant, T013 Grenadier, T015 Jaded, T017 Leap Up, T018 Leaping Dodge, T019 Mounted Warrior, T025 Skilled Rider, T032 Ambassador Imperialis, T033 Archivator, T037 Bulwark of Faith, T043 Cover-Up, T045 Daemonologist, T051 Field Vivisection, T053 Harden Soul, T057 Hotshot Pilot, T060 Inspiring Aura, T061 Iron Resolve, T063 Lexographer, T067 Mechadendrite Use, T069 Penitent Psyker, T073 Rites of Banishment, T076 Tainted Psyker, T081 Witch Finder, T082 Xenosavant, T084 Aegis of Contempt, T089 Daemonic Disruption, T090 Dark Soul, T092 Delicate Interrogation, T093 Divine Protection, T097 Halo of Command, T099 Hull Down, T100 Indomitable Conviction, T103 Into the Jaws of Hell, T104 Iron Faith, T110 Preternatural Speed, T111 Push the Limit, T112 Sanctic Purity, T113 Shield Wall, T122 Weapon Intuition, M001 Amorphous, M002 Amphibious, M005 Bestial, M008 Burrower, M014 Flyer, M016 Hoverer, M019 Mechanicus Implants, M024 Phase, M030 Sonar Sense, M032 Stampede, M039 Unnatural Senses

## Anmerkung
Die Erweiterungstalente (Art „Text offen“) sind im Umsetzungsplan v3 gesperrt, bis ein Beleg aus EB/EI/EO vorliegt. Der Plan nennt sich selbst „Arbeitsauftrag, kein Bericht über abgeschlossene Programmierung“. Die Testliste prüft also überwiegend Soll-Verhalten, das noch nicht gebaut ist.

## Fortschritt Dialog-Angebote

| ID | Fall | Stand |
|---|---|---|
| T008 | Double Team | ✅ Kästchen im Angriffsdialog (+10 Überzahl, +10 mehr mit Talentträger als Verbündetem), nur Nahkampf |
| T002 | Blind Fighting | ✅ Auswahl „Visibility“ im Angriffsdialog; Sichtabzug entfällt im Nahkampf |
| M011 | Dark-sight | ✅ gleiche Auswahl; Dunkelheit entfällt, Rauch bleibt |
| M006 | Blind | ✅ Nahkampf WS −30 (−15 mit Blind Fighting), Fernkampf als „misslingt automatisch“ gemeldet (der Wurf selbst wird nicht gesperrt) |

Die Zahlen der Sichtliste (−10 / −20) sind die Festlegung des Systems, das Regelbuch nennt keinen Einzelwert. Nicht in Foundry geprüft. Tests: `test/sight.test.mjs`, `test/talent-rules.test.mjs`.

### Schadensdialog

| ID | Fall | Stand |
|---|---|---|
| M007 | Brutal Charge | ✅ +X Schaden je Treffer, nur bei der Aktion Charge (Zeile „brutal charge“ in der Schadensrechnung) |
| M041 | Warp Weapons | ✅ Der Zuweisungsdialog ignoriert physische Rüstung (TB zählt weiter); Kästchen „Rüstung ist warpgeschützt“ lässt sie wieder zählen. Schutzfelder liegen außerhalb dieses Schritts. Das System kennt keine warpgeschützte Rüstung als Datenfeld, daher die Abfrage |
| M034 | Sturdy | ⬜ offen: gehört in die Verteidigungsprobe gegen Ringen/Knock Down/Takedown, nicht in den Schadensdialog |

Nicht in Foundry geprüft. Tests: `test/trait-damage.test.mjs`.

### Verteidigung

| ID | Fall | Stand |
|---|---|---|
| M034 | Sturdy | ✅ +20 auf Dodge/Parry auf der Angriffskarte gegen Takedown (und Grapple/Knock Down, soweit sie über diese Karte laufen); Zeile auf der Karte. Knock Down/Grapple mit eigenem Vergleichswurf nicht angefasst |
| T052 | Hard Target | ✅ Nach der gebuchten Aktion Charge merkt sich der Combatant den Zustand; Fernkampfangriffe gegen ihn zeigen −20 („hard target“) bis zum Beginn seines nächsten Zuges, Nahkampf unverändert. **Run gibt es im System nicht als buchbare Aktion**, nur Charge löst es aus |
| T115 | Step Aside | ✅ Eine zusätzliche Reaktion je Runde (Anzeige und Zählung), nie dieselbe Attacke doppelt, keine dritte |
| T042 | Counter Attack | ⬜ offen: braucht Knopf auf der Karte nach erfolgreichem Parieren und einen freien Angriff ohne Aktionsbuchung |

Nicht in Foundry geprüft. Tests: `test/defence-offers.test.mjs`.

### Proben

Alle Angebote erscheinen im Proben-Dialog als Kästchen mit Bedingungstext in der Liste der Ausrüstungsboni, nie vorangekreuzt (`rules/test-offers.mjs`).

| ID | Fall | Stand |
|---|---|---|
| T021 | Peer | ✅ +10 auf soziale Proben (Charm, Command, Commerce, Deceive, Inquiry, Intimidate) und Fellowship/Influence, Gruppe aus dem Talentnamen. **Nicht geprüft:** „Influence +1 beim Erwerb“ |
| T009 | Enemy | ✅ −10 je Enemy-Talent der Gruppe (Rang = Anzahl der Talente derselben Gruppe), Gruppe und Rang im Namen |
| T024 | Resistance | ✅ +10 nur auf die reine Charakteristikprobe, die passende Bedrohung (Fear/Psychic Powers: WP; sonst Toughness) |
| T086 | Bastion of Iron Will | ✅ +15 als Kästchen auf Willpower-Proben, Bedingung: vergleichende Abwehr gegen Psikräfte. **Hängt nicht am Psi-Dialog:** die Abwehrprobe selbst wird dort noch nicht angeboten |
| M004 | Baneful Presence | ✅ Der Dialog sucht auf der Szene Token mit dem Merkmal; liegt eines innerhalb von X m, erscheint −10 auf Willpower-Proben |
| T050 | Face in a Crowd | ✅ Fellowship als benannte Alternative zu Agility bei Stealth (jede Stealth-Probe; „Beschatten“ ist keine eigene Probe im System) |
| T040 | Contact Network | ✅ Bei der Beschaffung (Requisition) zählt Fellowship statt Influence, wenn sie höher ist. Kein Hinweis auf der Chatkarte |
| T074, T083, T096, T107, M013, M031 | Strong Minded, Adamantium Faith, Flash of Insight, Mastery, Fear, Soul Bound | ⬜ offen: brauchen Wiederholung nach dem Wurf, Furchtprobe-Auslöser, Fate-Ausgabe mit SL-Karte oder Psi-Phänomen-Würfel |

Nicht in Foundry geprüft. Tests: `test/test-offers.test.mjs`.

### Folgeangriffe

Gemeinsamer Mechanismus: gespeicherte freie Angriffe am Akteur (`combat/follow-up.mjs`, Regeln in `rules/follow-up.mjs`), sichtbar im Kampf-Tab neben dem Zweitangriff der Zwei-Waffen-Regel (Knöpfe „Attack“ / „Discard“), ohne Aktionsbuchung, verfallen mit dem Zug, der Anspruch wird vor dem Wurf entfernt.

| ID | Fall | Stand |
|---|---|---|
| T042 | Counter Attack | ✅ Nach erfolgreicher Parade (nie nach Dodge) legt die SL-Seite beim Verteidiger einen freien Standardangriff −20 mit der parierenden Waffe auf den Angreifer ab; einmal pro Zug. Fehlt: bei mehreren Parierwaffen wird die gewählte genommen, sonst die erste |
| T047 | Devastating Assault | ✅ Nach einem Nahkampf-All-Out-Attack-Treffer ein freier zweiter All Out Attack auf dasselbe Ziel; Schwierigkeit, Modifikator und Zielen des ersten Angriffs werden übernommen, die automatisch berechneten Zeilen neu bestimmt. Kein dritter, keiner nach Fehlschlag |
| T048 | Double Tap | ✅ Der Zweitangriff einer Zwei-Waffen-Fernkampfattacke bekommt +20, wenn der erste dasselbe Ziel mit einem Standardangriff getroffen hat. Nicht für Salvenschüsse |

Offen: Independent Targeting (T058) und die übrigen Angebote. Nicht in Foundry geprüft. Tests: `test/follow-up.test.mjs`.

### Aktionen

| ID | Fall | Stand |
|---|---|---|
| T007 | Disarm | ✅ Eigener Eintrag „Disarm (Full Action)“ in der Aktionsliste (Bogen „Take an action“ und HUD-Liste, nur mit dem Talent); er öffnet den Nahkampf-Angriffsdialog mit vorgewählter Aktion Disarm (nur Nahkampfwaffen), der Dialog bucht die Volle Aktion einmal. Außerdem weiter im Angriffsdialog wählbar, nur mit dem Talent wählbar (Schalter „Kampfaktionen brauchen ihr Talent“); vergleichende WS-Probe wie bei Feint; Gewinn: Waffe fällt, ab 3 eigenen Graden Hinweis „darf genommen werden“. **Die Waffe wird nicht automatisch bewegt oder kopiert** (die SL verschiebt das Item), daher kein doppeltes Item |
| T028 | Technical Knock | ✅ „Ladehemmung beheben“ kostet mit dem Talent eine Halbe statt einer Vollen Aktion; ein Versuch je Runde wie bisher, also auch kein zweiter vergünstigter Versuch |
| T118 | Thunder Charge | ✅ Eintrag „Thunder Charge“ (kostenlos, Vorstufe) in der Aktionsliste: die anvisierten Token im Weg würfeln je eine vergleichende Stärkeprobe gegen den Angreifer, der Verlierer ist Prone (Unentschieden geht an die SL). Danach den Charge normal gegen das Endziel ausführen |
| T114 | Sprint | 🟡 Voller Zug (Full Move) +AgB in der Bewegungsberechnung. **Die Fatigue bei zwei Läufen in Folge wird nicht gezählt**, und „Run“ ist im System keine Aktion |

Nicht in Foundry geprüft. Tests: `test/action-offers.test.mjs`.

### Heilung und Zustände

| ID | Fall | Stand |
|---|---|---|
| Prosanguine | Prosanguine | 🟡 Eintrag „Prosanguine“ in der Aktionsliste (nur mit dem Talent, bucht keine Aktion): Tech-Use-Probe, bei Erfolg Heilkarte 1d5 (über die normale Heilungskarte, GM-Client wendet an). Wurf ab 96 sperrt die Fähigkeit eine Woche Spielzeit (Flag am Actor). **Die 10 Minuten werden nicht auf der Uhr vorgespult**, Voraussetzungen (Implantate) werden nicht geprüft |
| Never Die | Never Die | 🟡 Eintrag „Never Die“: 1 Schicksalspunkt, nur im laufenden Kampf, einmal je Kampf; bis zum Ende dieses Kampfes werden die Ermüdungsabzüge auf die Werte nicht angewandt (gespeicherte Ermüdung bleibt, danach zählt sie wieder). **Bewusstlosigkeit/Tod durch Ermüdung und plötzlicher Tod werden nicht verhindert**; „Kritischer Schaden“ hat im System keine Abzüge, die man ignorieren könnte, daher nur die Ermüdungsseite |

Nicht in Foundry geprüft. Tests: `test/condition-offers.test.mjs`. `test/healing.test.mjs` gehört zu den 25 bekannten Fehlern (Pack-Modul fehlt).

### Proben mit Wiederholung

| ID | Fall | Stand |
|---|---|---|
| T074 | Strong Minded | ✅ Hat der Verteidiger einer Psikraft (vergleichende WP-Probe auf der Karte) das Talent, erscheint nach einem Fehlschlag der Knopf „Strong Minded: roll again“: einmal kostenlos neu würfeln, der neue Wurf ersetzt den alten (der alte bleibt durchgestrichen sichtbar). Kein zweites Mal, nicht nach einem Erfolg. Nur bei Psikräften mit vergleichender Probe, also nicht bei rein körperlichen Angriffen |
| T083 | Adamantium Faith | 🟡 In einem reinen Willenskraft-Test (ohne Fertigkeit) erscheint das Häkchen „Adamantium Faith“: bei einem Fehlschlag wird der WP-Bonus von den Fehlschlaggraden abgezogen; null oder weniger = bestanden mit 1 Grad. **Das System erkennt Fear/Pinning-Proben nicht selbst** (es gibt keinen Furchtauslöser), ob es eine solche Probe ist, entscheidet der Spieler beim Häkchen |
| T107 | Mastery | 🟡 Talent „Mastery (Fertigkeit)“: bei Rang 4 in dieser Fertigkeit erscheint im Fertigkeits-Dialog unter den Schicksalspunkt-Optionen „automatischer Erfolg, Grade = Eigenschaftsbonus“ (1 Schicksalspunkt). Ist der Gesamtmodifikator unter ±0, wird der Punkt nicht ausgegeben und normal gewürfelt. Ohne Klammerzusatz am Talent gilt es für jede Fertigkeit auf Rang 4 |

Nicht in Foundry geprüft. Tests: `test/reroll-offers.test.mjs`.

### Kampfangebote

| ID | Fall | Stand |
|---|---|---|
| T039 | Constant Vigilance | 🟡 Initiative: zwei Würfel (`2d10kh`), der höhere zählt; der Initiativebonus ist der bessere aus Agilität und der im Talent genannten Eigenschaft („Constant Vigilance (Intelligence)“ oder „(Perception)“; ohne Klammer der bessere von beiden), nie schlechter als Agilität. Gilt nur für Akolythen (nicht für NPCs). Die Initiativeanzeige des Bogens zeigt weiter das gespeicherte Kürzel (AG) und den neuen Bonus; ein Hinweis auf dem Bogen fehlt |
| T058 | Independent Targeting | 🟡 Zweiter Angriff eines Zwei-Waffen-Angriffs auf ein Ziel mehr als 10 m vom ersten: ohne das Talent wird er mit Hinweis abgelehnt, mit dem Talent erlaubt. Gleiches Ziel oder unbekannte Position blockiert nie. **Die Regel „höchstens 10 m“ ohne Talent war vorher gar nicht geprüft und ist neu**; sie beruht auf meiner Lesart des Talenttextes, bitte gegen das Regelbuch prüfen |
| T064 | Luminen Shock | 🟡 Erscheint mit dem Talent als zusätzliche Waffe im Angriffsdialog (nie gespeichert): Nahkampf, 1W10 + WPB Energie, DS 0, Shocking, ohne Stärkebonus, ohne Ausbildungsabzug. Nach dem Angriff automatisch eine Zähigkeitsprobe, bei Fehlschlag 1 Fatigue. Die Implantate werden nicht geprüft |
| T106 | Luminen Blast | 🟡 Wie Shock als Pistole, Reichweite 10 m, Einzelschuss, 1W10 + 2×WPB Energie, DS 0, Shocking. Ladehemmung/Überhitzung wird für diese virtuelle Waffe nicht gespeichert |

Nicht in Foundry geprüft. Tests: `test/combat-offers.test.mjs`.

### Proben-Angebote: Flash of Insight, Fear, Soul Bound

| ID | Fall | Stand |
|---|---|---|
| T096 | Flash of Insight | ✅ Eintrag „Flash of Insight“ in der Aktionsliste (nur mit dem Talent): Bestätigungsdialog (Abbruch kostet nichts), dann 1 Schicksalspunkt, Karte im Chat und eine private Nachricht an die SL. **Der Hinweis selbst kommt von der SL**, die Voraussetzungen werden nicht geprüft |
| M013 | Fear | 🟡 Eintrag „Fear Test“ (erscheint, solange ein Token mit Fear (X) auf der Szene steht; wirkt auf das anvisierte Token, sonst das stärkste auf der Szene): Willenskraftprobe mit −10 je Stufe über 1 (Fear 1 ±0, 3 = −20), im üblichen Probendialog (Resistance (Fear) und Adamantium Faith sind dort wählbar). Bei Fehlschlag wird die Tabelle „Fear“ mit +10 je Fehlschlaggrad nach dem ersten gewürfelt und das Ergebnis in den Chat gelegt; die Folgen setzt die SL. **Es gibt keinen automatischen Auslöser** (Fear wird nicht von selbst bei Sichtkontakt gefordert) und der Vergleich mit einer eigenen Fear-Stufe fehlt |
| M031 | Soul Bound | 🟡 Beim Wurf auf die Perils-Tabelle eines Charakters mit dem Trait: zusätzlicher W10, der die Zehner- ODER die Einerstelle ersetzen darf (10 zählt als 0, 00 als 100), Auswahlkarte mit den Möglichkeiten (doppelte Ergebnisse nur einmal), keine komplette Neuwürfelung. Die Regel beruht auf dem Testfall; der Traittext im Compendium nennt sie nicht |

Nicht in Foundry geprüft. Tests: `test/probe-offers.test.mjs`.

### Regelprüfungs-Lücken

| ID | Fall | Stand |
|---|---|---|
| T004 | Catfall | 🟡 +20 auf Acrobatics als Häkchen im Probendialog („nur beim Springen“, kein allgemeiner Bonus). **Die Verringerung der Fallhöhe um den AgB fehlt, weil das System noch keinen Fallschaden kennt** |
| T005 | Clues from the Crowds | ✅ Nach einer misslungenen Inquiry-Probe fragt das System, ob neu gewürfelt werden soll; einmal je Spieltag (Weltzeit, 24 h), danach gesperrt. Ob die Probe wirklich „Informationen von einer Gruppe“ war, entscheidet der Spieler |
| T006 | Die Hard | ✅ Beim Blutungs-Zugbeginn zuerst eine WP-Probe ±0; Erfolg: diese Stufe Fatigue entfällt, die Blutung bleibt; Fehlschlag: die Stufe wird verteilt |
| T014 | Iron Jaw | ✅ Beim Eintritt von Stunned automatische T-Probe ±0; Erfolg entfernt den Zustand sofort, Fehlschlag lässt ihn. Prone bleibt getrennt |
| T016 | Keen Intuition | ✅ Nach misslungener Awareness-Probe Rückfrage nach einem einmaligen Neuversuch mit −10; der Neuversuch wird nicht noch einmal angeboten |
| T020 | Nowhere to Hide | ⬜ Das System kennt keine Deckungspunkte (AP) der Deckung; nichts umgesetzt |
| T029 | Warp Sense | ✅ Proben kosten im System keine Aktion; Psyniscience ist damit ohnehin frei würfelbar (kein eigener Code nötig) |
| T041 | Coordinated Interrogation | ✅ Zwei Häkchen bei Interrogation: +10 (Talent) und +5 (Partner mit dem Talent). Normale Hilfe bleibt die getrennte Beziehungshilfe des Dialogs |
| T046 | Deny the Witch | ⬜ Ausweichen mit WP gegen Psikräfte: die Verteidigungskarte weiß nicht, ob ein Treffer psychisch ist (kein Merkmal im Treffer); nichts umgesetzt |
| T056 | Hip Shooting | 🟡 Aktion „Hip Shooting“ (Volle Aktion, Fernkampf-Angriff, nur mit dem Talent, auch für den Zwei-Waffen-Angriff). Es ist ein Einzelschuss ohne +10 des Standardangriffs. **Die Bewegung bis zum Full Move macht der Spieler von Hand auf der Karte** |
| T065 | Maglev Transcendence | ⬜ Nichts umgesetzt (Schweben, Spulenladung, Fallschaden fehlen im System) |
| T085 | Assassin Strike | 🟡 Eintrag „Assassin Strike“ in der Aktionsliste: Acrobatics ±0, einmal je Runde; Erfolg: Hinweis auf freie Bewegung ohne Gelegenheitsangriff. **Die Bewegung selbst und „nach einem Nahkampfangriff“ prüft das System nicht** |
| T116 | Superior Chirurgeon | ✅ Medicae +20 als Häkchen im Probendialog; bei Erste Hilfe automatisch +20, kein Abzug für Schwerverletzte, nur −10 bei kritischem Schaden |
| M015 | From Beyond | 🟡 Der Fear-Test (Eintrag der Aktionsliste) wird für Wesen mit dem Trait übersprungen. **Pinning, Wahnsinnspunkte und geistige Psikräfte prüft das System nicht** |
| M020 | Mind Lock | ⬜ Nichts umgesetzt (kein Auslöser „Situation außerhalb der Programmierung“; die SL würfelt die Probe von Hand) |
| M026 | Quadruped | ✅ siehe die Zeile unten (gebaut) |
| M035 | Touched by the Fates | ✅ Trait (X) auf einem Charakter/NSC: Schicksalspunkte-Maximum X, die X Punkte werden einmal beim Hinzufügen des Traits gesetzt (keine Auffüllung später) |
| M040 | Warp Instability | ⬜ Nichts umgesetzt (braucht die Verfolgung „bis Ende des nächsten Zuges kein Schaden verursacht“) |
| T023 | Rapid Reload | ⬜ Nichts umgesetzt: Nachladen ist im System eine allgemeine Aktion ohne Zeit je Waffe |
| M003 | Auto-stabilized | ✅ Der Trait zählt wie eine Abstützung (Brace) für die Heavy-Regel, kein Abstützungsmalus |

Außerdem: vier bisher nicht registrierte Zustandsflags (Assassin Strike, Clues from the Crowds, Prosanguine, Never Die) stehen jetzt in der Liste der Modulzustände.

Nicht in Foundry geprüft. Tests: `test/rule-gaps.test.mjs`.

### Text-offen-Gruppe

Von den 52 Fällen „bewusst nur Text“ sind die klar beschriebenen mit kleinem Aufwand umgesetzt. Die übrigen bleiben Text (Gründe unten).

| ID | Fall | Stand |
|---|---|---|
| T032 | Ambassador Imperialis | 🟡 Häkchen +20 bei sozialen Proben („nur gegen Xenos/Nicht-Imperiale; nur bei einem Abzug anhaken“) und einmaliger Neuwurf je Begegnung nach misslungener Probe (Flag „Ambassador Imperialis used“, die SL setzt es beim Modulzustand zurück). Ob das Gegenüber Xenos ist, entscheidet der Spieler |
| T033 | Archivator | 🟡 Nach misslungener Scholastic- oder Forbidden-Lore-Probe Neuwurf mit −10 (einmal je Probe). Ob eine Quelle vorliegt, entscheidet der Spieler |
| T103 | Into the Jaws of Hell | 🟡 Häkchen im Willenskraft-Test wie Adamantium Faith, aber mit dem Gemeinschaftsbonus (FelB) |
| T110 | Preternatural Speed | ✅ Die Charge-Strecke ist verdoppelt (Bewegungsberechnung) |
| T104 | Iron Faith | ✅ Das Angebot „Baneful Presence −10“ erscheint nicht mehr |
| T081 | Witch Finder | ✅ Psyniscience zählt als Rang 1 (Known), auch für Nicht-Psyker (Bogenwert und Probe) |
| T013 | Grenadier | 🟡 Hinweis auf der Abweichungskarte eines Fehlwurfs: „um bis zu halben BF-Bonus verringern“. Die Streuung selbst wird nicht verändert |

Bleiben bewusst Text, weil entweder der Textinhalt für eine Rechenregel nicht eindeutig ist (T061 Iron Resolve: „10 modifier“ ohne Vorzeichen; T122 Weapon Intuition: der Ausbildungsabzug wird heute nur als Hinweis gezeigt), das System die Grundlage nicht kennt (Fahrzeug- und Reitregeln T019, T025, T057, T099, T111; Korruptions-/Wahnsinnszuwachs mit Abfang T053, T084, T090, T100; Subtlety/Influence T043, T092; Psi-Zusätze T045, T069, T076, T112; Bewegungsarten der Kreaturen M001, M008, M014, M016, M024, M030, M032, M039; Aktion „Aufstehen“ gibt es nicht, deshalb nicht für T017 Leap Up) oder der Fall eine reine Beschreibung ist (T015 Jaded, M002 Amphibious, M005 Bestial, M019 Mechanicus Implants, T060, T097, T063, T082, T067, T010, T011, T018, T037, T051, T073, T089, T093, T003 Bodyguard, T113 Shield Wall). Jeder dieser Punkte ist ein eigener, größerer Baustein und kann auf Wunsch einzeln gebaut werden.

Nicht in Foundry geprüft. Tests: `test/rule-gaps.test.mjs`.

### Die 52 offenen Fälle einzeln

Stand: 17 nur Text/SL-Hinweis (A), 21 Grundlage fehlt (B), 4 Regeltext unklar (C), 10 baubar (D). Die Spalte „Art“ nennt den Buchstaben.

Wichtig: Bei den A-Fällen (Testfall-Art „Anzeige“ oder „SL“) erwartet die Testliste selbst nur, dass der Text sichtbar ist oder die SL ihn auslegt. Ob der Text im Foundry-Bogen wirklich sichtbar ist, habe ich nicht geprüft; ein Baustein ist dafür nicht nötig.

| ID | Fall | Art | Grund | Frage an dich |
|---|---|---|---|---|
| T003 | Bodyguard | ✅/🟡 | ENTSCHIEDEN und gebaut (Variante 1 mit Reaktionsbuchung): Rechtsklick auf die Angriffskarte → „Bodyguard: step in“ (nur für Besitzer eines Charakters mit dem Talent auf der Szene, nur bei offener Trefferzeile). Auswahl des Bodyguards und des Ziels, Warnung (keine Sperre) bei Entfernung über der halben Bewegung, Reaktion wird gebucht (Dialog, wenn keine übrig), Vermerk in der Zielzeile. **Token ziehen und Schaden dem Bodyguard zuweisen bleibt Handarbeit.** Nicht in Foundry geprüft; die Menü-Schnittstelle `getChatMessageContextOptions` ist ungetestet. Tests: `test/bodyguard.test.mjs` | |
| T010 | Ferric Summons | ✅ | ENTSCHIEDEN: Das Talent ist nicht von Relevanz, der reine Text in der Talentbeschreibung genügt; nichts zu bauen | |
| T011 | Flagellant | 🟡 | ENTSCHIEDEN (Quelle Enemies Within S. 57, von dir geliefert) und gebaut: Aktionslisten-Eintrag „Flagellant“ (Volle Aktion, nur mit Talent, WP ≥ 30, keine Kumulation); bucht 1W5−2 Fatigue (mindestens 1, nie Wunden) sofort; +10 als Häkchen im Dialog einer reinen Willenskraftprobe (nicht bei Fertigkeiten; **ob die Probe gegen Fear/Pinning/Psikraft/Corruption ist, entscheidet der Spieler, das System erkennt es nicht**); endet nach einer Spielstunde oder mit dem Kampf, in dem es gestartet wurde; solange aktiv kostet die Frenzy-Vorbereitung nichts. Compendiumtext vervollständigt. Nicht in Foundry geprüft. Tests: `test/flagellant.test.mjs` | |
| T015 | Jaded | 🟡 | ENTSCHIEDEN (Grundregelwerk S. 128, Weg 2) und gebaut: Hat der Charakter das Talent, fragt der Fear-Test-Eintrag vorab mit hervorgehobenem Hinweis und zwei Knöpfen „Ordinary horror – skip the test“ / „Supernatural horror – make the test“. Bei Überspringen: keine Probe, keine Fear-Tabelle, Chatvermerk. Keine automatische Einordnung, die SL entscheidet. **Eine separate Vergabe von Wahnsinnspunkten gibt es im System nicht (nur das Zählerfeld am Bogen), darum dort kein Hinweis möglich.** Compendiumtext vervollständigt. Nicht in Foundry geprüft | |
| T017 | Leap Up | 🟡 | ENTSCHIEDEN (Weg 3) und gebaut: neuer Aktionslisten-Eintrag „Stand Up“, nur sichtbar solange der Zustand Prone gesetzt ist; kostet eine halbe Aktion, mit Leap Up nichts; entfernt Prone und schreibt einen Chatvermerk. Nicht in Foundry geprüft. Tests: `test/stand-up.test.mjs` | |
| T018 | Leaping Dodge | 🟡 | ENTSCHIEDEN (GRW S. 149, Enemies Without S. 63, FFG-FAQ) und gebaut. **Dazu wurde Spray neu gebaut, denn bisher erzeugte ein Spray-Angriff gar keine Angriffskarte:** Der Kegel wird von der Angreiferfigur zum Ziel gezeichnet (Reichweite der Waffe, Winkel 30° als Konstante `SPRAY_ANGLE`, **nicht gegen das Regelbuch geprüft**), alle Figuren im Kegel werden vorgeschlagen, der Angreifer bestätigt (abhaken wer geschützt ist), eine Angriffskarte mit einer Zeile je Ziel. Jede Zeile hat „Avoid Spray“ (kostenlose Beweglichkeitsprobe ±0, keine Reaktion; mit Leaping Dodge Dodge, wenn besser; Erfolg = alle Treffer vermieden; Fehlschlag = Zeile bleibt offen) und danach den bisherigen Dodge (Reaktion, Step Aside zählt mit). **Nicht umgesetzt:** der Waffentraining-Modifikator (aus der Anweisung nicht lesbar), die Flächenabwehr-Bewegungsgrenze (AgB) für den zweiten Dodge beim Kegel, jedes Ziel bekommt denselben einmal gewürfelten Schaden wie bei Blast. Nicht in Foundry geprüft (Kegel und Dialog sind ungetestet). Tests: `test/spray.test.mjs` | |
| T019 | Mounted Warrior | ✅ | ENTSCHIEDEN: nur Text (Weg 1); Fahrzeuge und Reittiere fehlen im System, der Abzug wird von Hand gerechnet; nichts zu bauen | |
| T020 | Nowhere to Hide | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Hat der Angreifer das Talent und trifft ein Fernkampfangriff mit Erfolgsgraden, steht auf der Zielzeile der Angriffskarte der Hinweis, dass die Grade den Rüstungswert der Deckung des Ziels verringern können; die SL passt die Deckung von Hand an. Es wird nichts gerechnet (das System hat keine Deckungspunkte); Nahkampf bekommt keinen Hinweis. Nicht in Foundry geprüft. Test in `test/rule-gaps.test.mjs` | |
| T023 | Rapid Reload | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut, nach Prüfung des Feldes (die Nachladezeit der Waffen ist befüllt: „Full Action“, „2 Full Actions“, „2 Full“, „Half Action“ usw., 101 Waffen ohne Angabe). Die Zeit wird halbiert und abgerundet (Full → Half, Half → frei, 2 Full → 1 Full). Wirkt auf den **Nachladen-Knopf des HUD** (bucht die Kosten) und steht im Chatvermerk des Nachladens. **Der Nachladen-Knopf am Bogen bucht jetzt im Kampf auf dem Zug des Charakters die Nachladezeit wie die Aktionsleiste (ENTSCHIEDEN), außerhalb nichts; die Aktion „Reload“ in der Aktionsliste hat feste Kosten zur Auswahl und kennt die Waffe nicht.** Das Magazin wird wie bisher einmal verbucht. Nicht in Foundry geprüft. Test in `test/action-offers.test.mjs` | |
| T025 | Skilled Rider | ✅ | ENTSCHIEDEN: nur Text; Fahrzeuge und Reittiere fehlen im System; nichts zu bauen | |
| T037 | Bulwark of Faith | 🟡 | ENTSCHIEDEN und gebaut, zusammen mit der **Fear-Anforderung**: Die SL wählt im Aktionseintrag einer Kreatur mit Fear (X) „Request Fear Test“; eine Chatkarte nennt Quelle, Stufe und Modifikator, jeder Spieler würfelt für seine Charaktere („Roll Fear test“, mit dem gewohnten Dialog), die SL für alle Spielercharaktere der Szene (ohne Dialog). Je Charakter: From Beyond immun, Jaded fragt vorher, Misserfolg würfelt auf der Fear-Tabelle. Bulwark of Faith: besteht ein Charakter mit dem Talent und ist die Quelle „Daemonic“, erscheint in seiner Zeile ein Knopf, der erst nach dem Klick 1 Energieschaden je Erfolgsgrad (ohne Rüstung und Zähigkeitsbonus) bei der Quelle abzieht. Der alte Eintrag „Fear Test“ bleibt. **Nicht in Foundry geprüft;** Karten-Knöpfe, Socket und die Probe über den Dialog (Ergebnis kommt über einen Rückruf) sind ungetestet. Tests: `test/fear-request.test.mjs` | |
| T043 | Cover-Up | 🟡 | ENTSCHIEDEN (Anweisung GRW S. 125, 270-276) und gebaut, zusammen mit **Subtlety als Warband-Wert**: globaler Wert 0-100, Start 50, in einem Journal-Eintrag, den nur die SL besitzt (ein Spieler-Client bekommt das Dokument gar nicht; **nicht in Foundry geprüft**). Anzeige und Verwaltung nur für die SL in der Imperialen Uhr (Feld „Subtlety N · Stufe“): Erhöhen, Verringern, Direkteingabe, verdeckte Subtlety-Probe (W100 gegen den Wert, an die SL geflüstert), Änderungsverlauf mit Rückgängig, Sternensystemwechsel (2d10 Richtung 50; angeboten nur bei der ausdrücklichen Reise des Marktes, nie bei Orts- oder Szenenwechsel, oder von Hand). Jede Buchung ist gegen Doppelverarbeitung gesichert. Cover-Up: Aktion in der Liste, der Spieler nennt die Punkte, die SL genehmigt, dann Influence über die bestehende Funktion mit `source: 'voluntary'` und 1W5 je Punkt; bei Subtlety 100 wird nichts abgebucht; Rückgängig gibt die Influence zurück. Keine automatischen Modifikatoren aus den Stufen. **Tabelle 8-3 ist eingetragen** (Sonderstufe 0 „The Inquisition Revealed“ plus zehn Stufen; Namen und Texte in `lang/en.json` und `lang/de.json` unter `DH2.Subtlety.Tier0..10`, **die deutschen Texte sind meine Übersetzung deiner englischen Vorlage**); Überschrift im Fenster und Beschriftung in der Uhr, der Beschreibungstext ist der Tooltip des Uhrfeldes. **Widerspruch aufgelöst:** Deine erste Anweisung ordnete den Wert 0 der Stufe 01–10 zu, die Tabelle hat eine eigene Stufe 0; es gilt die Tabelle. Tests: `test/subtlety.test.mjs` | |
| T045 | Daemonologist | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Im Dialog der Psikraft erscheint das Häkchen „Daemonologist (+10 vs Daemon)“, wenn ein anvisiertes Ziel das Merkmal Daemonic hat; standardmäßig angehakt, abwählbar; +10 auf die Probe. Für „andere Proben nach Ermessen der SL“ gibt es nichts Automatisches. **Erkannt wird das Ziel an den beim Öffnen des Dialogs anvisierten Token;** wechselt das Ziel danach, muss der Dialog neu geöffnet werden. Nicht in Foundry geprüft. Test in `test/reroll-offers.test.mjs` | |
| T046 | Deny the Witch | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Zeilen der Angriffskarte tragen jetzt die Markierung „psychisch“ (Psikraft-Angriff, Spread, Blast einer Psikraft); hat das Ziel das Talent, bietet die Zeile den Knopf „Deny the Witch (WP)“: Willenskraft als Ausweichprobe, verbraucht eine Reaktion wie der Dodge, gleiche Wirkung (Erfolg verhindert Treffer). Kein Angebot gegen normale Waffen. **Keine Tokenverschiebung** bei Flächenangriffen (die gibt es nur beim Dodge). Nicht in Foundry geprüft. Tests: `test/deny-the-witch.test.mjs` | |
| T051 | Field Vivisection | 🟡 | ENTSCHIEDEN: nur Hinweis, nichts wird berechnet. Das Talent ist jetzt wie Inescapable Attack und Two-Weapon Wielder getrennt für Nah- und Fernkampf kaufbar (`MULTIPLE_TALENTS` und `TALENT_SPECIALISATIONS` in `advancement-data.mjs`, Namen „Field Vivisection (Melee)“ / „(Ranged)“); im Angriffsdialog steht bei Called Shot mit passender Waffe der Hinweis, mit der passenden Forbidden Lore (Xenos) Medicae (WS/BS) von Hand zu würfeln. Keine Prüfung der Xenos-Art, keine Umstellung der Zielzahl. Nicht in Foundry geprüft. Test in `test/action-offers.test.mjs` | |
| T053 | Harden Soul | 🟡 | ENTSCHIEDEN und gebaut über die neue **zentrale Vergabe von Corruption und Insanity** (`combat/taint.mjs`, Regeln in `rules/taint.mjs`): (1) GM-Dialog „Insanity & Corruption“ in der Imperialen Uhr für die gewählten oder anvisierten Token (Ursache, Verderbnis und Wahnsinn als Zahl oder Würfel, optionale Widerstandsprobe mit Schwierigkeit, Ergebnis bei Erfolg nichts/halbiert/fester Wert, Sichtbarkeit öffentlich/privat/nur SL, Häkchen „Harden Soul“ je Charakter mit dem Talent); (2) die +/−-Knöpfe am Bogen laufen darüber, bei einer Verderbnis-Vergabe fragt Harden Soul nach (die Adepta-Sororitas-Frage bleibt davor). Reihenfolge der Wirkung: Probenergebnis, Aegis of Contempt, Harden Soul (halbe Verderbnis aufgerundet wird Wahnsinn), Indomitable Conviction. Persönliches Protokoll je Charakter (Ursache, Mengen, Änderungen durch Talente, Zeit), für den Spieler am Bogen sichtbar (Buch-Knopf am Verderbnis-Zähler), die SL kann Einträge zurücknehmen; jede Buchung ist gegen Wiederholung gesichert. **Nicht gebaut:** Malignancy-/Mutationsproben, Zustandsstufen (Tainted bis Damned), Warp Shock als Auslöser, Resistance-Talent, Dark Soul. Harden Soul wird beim GM-Dialog per Häkchen gewählt, nicht per Rückfrage an den Spieler. Nicht in Foundry geprüft. Tests: `test/taint.test.mjs` | |
| T057 | Hotshot Pilot | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Nach einem Operate-Wurf fragt ein Dialog (nur mit dem Talent, nur wenn es etwas ändert), ob der Pilot 1 Stufe Fatigue freiwillig nimmt: bei Erfolg +halber Beweglichkeitsbonus (abgerundet) Erfolgsgrade, bei Misserfolg Misserfolgsgrade um den Beweglichkeitsbonus senken, mindestens 1. Erst bei „Ja“ wird gebucht (Fatigue als Treffer mit Rückgängig) und die Karte bekommt eine Notiz. **Geprüft wurde die Karte nur an ihrem Aufbau:** Die Änderung der Grade geht über `ruleDos`/`ruleDof` und die Notiz der Karte; ob die Kartenzeile die Grade neu anzeigt, ist nicht in Foundry geprüft. **Rundung „halber Bonus“ abgerundet ist meine Annahme.** Tests in `test/action-offers.test.mjs` | |
| T060 | Inspiring Aura | 🟡 | ENTSCHIEDEN und gebaut nach dem Text von CB S. 101 (Terrify, Inspire) und EB S. 61 (Auszüge vom Nutzer geliefert, das PDF konnte ich nicht lesen). **Terrify:** Auf der Fear-Karte der SL-Anforderung bleiben misslungene Zeilen offen, die Schocktabelle wartet (Knopf „Roll the Fear table“ je Zeile). Knopf „Terrify“: Anführer wählen, betroffene Zeilen wählen, Reaktion wird gebucht, Command gegen Willenskraft der Kreatur, beide +10 je Fear-Stufe (Anführer meist 0), Vergleich mit den Regeln der Interaction Attack; bei Gleichstand oder zwei Fehlschlägen fragt ein Dialog. Erfolg: Zeilen als „Terrify“, Schutz als Flag am Charakter für diese Kreatur bis zum Ende des Kampfes (ohne Kampf: nur solange kein Kampf läuft); weitere Fear-Anforderungen derselben Kreatur überspringt der Charakter. **Ohne Inspiring Aura gilt nur „Gefolgsleute“:** das System kennt keine Gefolgschaft, der Dialog weist darauf hin, die SL bestätigt am Tisch. Der alte Einzeleintrag „Fear Test“ hat keine Quelle und keine Terrify-Möglichkeit. **Inspire** (Aktionsliste, Full Action): Gefolgsleute wählen, Command ±0, bei Erfolg Flag „inspired“ (+10 auf die nächste Fertigkeits- oder Charakteristikprobe, Angriffswürfe zählen, danach weg; kein Zeitlimit außer Zurücksetzen). Nicht in Foundry geprüft, nicht gebaut: Argon-HUD-Eintrag. Tests: `test/command-uses.test.mjs` | |
| T061 | Iron Resolve | 🟡 | ENTSCHIEDEN (Angebot) und gebaut: Nach einer misslungenen Willenskraftprobe (Fear-Probe, oder eine einfache Willenskraftprobe für Pinning) fragt ein Dialog, ob die Probe mit −10 einmal neu gewürfelt wird; die Wiederholung wird nicht noch einmal angeboten. Das Ergebnis der Wiederholung geht an die Fear-Karte (die Karte zeigt nur ein Ergebnis). Eine Pinning-Probe gibt es im System nicht eigens, deshalb kommt die Frage bei jeder einfachen Willenskraftprobe und der Text sagt, dass sie nur für Fear und Pinning gilt. **Schwäche:** schließt der Spieler den Dialog der Wiederholung, wird das Ergebnis nicht an die Fear-Karte gemeldet. Nicht in Foundry geprüft. Test in `test/reroll-offers.test.mjs` | |
| T063 | Lexographer | ✅ | ENTSCHIEDEN: nur Text. Der Compendium-Text (EO S. 63) ist vollständig: ungeübte Linguistics-Proben sind erlaubt, als wäre sie keine Specialist skill. Das System lässt ungeübte Proben von Specialist skills nicht zu, eine Freischaltung ist nicht gewünscht. | |
| T065 | Maglev Transcendence | ✅ | ENTSCHIEDEN: nur Text. Der Compendium-Text (CB S. 129) ist vollständig. Schweben, Spulenladung und Fallschaden kennt das System nicht, eine Aktion dafür ist nicht gewünscht. | |
| T067 | Mechadendrite Use | ✅ | ENTSCHIEDEN: nur Text. Der Compendium-Text (CB S. 130) ist vollständig, die Berechtigung ist als Talent am Charakter erkennbar, mehr verlangt der Testfall nicht. | |
| T069 | Penitent Psyker | 🟡 | ENTSCHIEDEN und gebaut nach dem vom Nutzer gelieferten Text (Enemies Within S. 58; das PDF habe ich nicht gelesen; die Quelle nennt EW, das Compendium „PG 58 EI“): Voraussetzungen im Compendium korrigiert (Psy rating, Strong Minded, Willpower 40), der letzte Satz zu Psychic Phenomena bei Pasch ergänzt (**englische Formulierung von mir aus der deutschen Beschreibung des Nutzers, nicht der Originalwortlaut**). Beim Widerstands- oder Ausweichwurf gegen eine Psikraft (Angriffskarte: Dodge und Deny the Witch bei psychischen Zeilen; vergleichende Psiprobe) fragt ein Dialog, sobald ein Penitent Psyker (das Ziel selbst oder im Umkreis von 10 m, den die Person am Client steuern darf) da ist: Stufen Fatigue (Standard 0), +10 je Stufe auf die Zielzahl des Geschützten. Die Fatigue trägt der Penitent Psyker (Treffer mit Rückgängig, Chatprotokoll mit Vorher/Nachher). Keine Begrenzung; die Grenze des Systems (Zähigkeits- plus Willenskraftbonus, darüber bewusstlos, über das Doppelte tot) löst eine Warnung mit zweiter Bestätigung aus. Zustimmung der Spielerin oder des Spielers beziehungsweise der SL per Häkchen. Pasch (11 bis 99) auf dem Wurf des Geschützten: Psychic Phenomena für den Penitent Psyker, unabhängig vom Ergebnis. **Offen:** 00 (100) zählt nicht als Pasch (nicht belegt); Dialog erscheint nur am Client einer Person, die den Penitent Psyker steuern darf (sonst keine Unterstützung, kein Hinweis). Nicht in Foundry geprüft. Tests: `test/penitent.test.mjs` | |
| T073 | Rites of Banishment | 🟡 | ENTSCHIEDEN (Weg 2, ohne Schablone) und gebaut: Aktion „Rites of Banishment“ in der Aktionsliste (Half Action, nur mit dem Talent, einmal je Runde). Sie setzt eine Markierung am Charakter (Radius = 2 × Willenskraftbonus); die SL-Seite beendet sie am Beginn des nächsten Zuges des Sprechers oder mit dem Kampf. Bei einer Willenskraft-Charakteristikprobe einer Kreatur mit Merkmal „Daemonic“ erscheint −10 als vorgehaktes Feld im Probendialog, wenn ihr Token im Radius eines Sprechers steht (Abstand zum Zeitpunkt der Probe, nicht kumulierend). **Annahme:** der Text druckt „a 10 penalty“, ich lese −10. **Nicht abgedeckt:** Willenskraft-Fertigkeiten (Dialog mit Fertigkeit) und Widerstandswürfe, die automatisch laufen (Verteidigung gegen Psikräfte auf der Angriffskarte, vergleichende Psiprobe). Nicht in Foundry geprüft. Tests: `test/banishment.test.mjs` | |
| T076 | Tainted Psyker | 🟡 | ENTSCHIEDEN und gebaut: Im Psi-Dialog erscheint mit dem Talent das Feld „Tainted Psyker (Corruption points)“ (Standard 0, höchstens das Psy Rating). Je Punkt +10 auf die Probe (als Modifikator „tainted“) und +5 auf den Wurf der Psychic-Phenomena-Tabelle. **Gebucht wird die Verderbnis erst nach dem Wurf** über die zentrale Vergabe (Protokoll mit Ursache „Tainted Psyker“, Rückgängig für die SL; Harden Soul fragt nach). Aegis of Contempt und Indomitable Conviction greifen hier nicht (nur im GM-Dialog). Die Phänomene werden wie bisher nur bei den bekannten Auslösern gewürfelt; der Zuschlag gilt dann. Die Buchung hängt an der Auswertung nach dem Wurf, ein Wiederholungswurf im selben Dialog würde erneut buchen (nicht geprüft). Nicht in Foundry geprüft. Tests: `test/tainted-psyker.test.mjs` | |
| T082 | Xenosavant | ✅ | ENTSCHIEDEN: nur Text, wie Lexographer (T063). Der Compendium-Text (EO S. 63) ist vollständig; das System lässt ungeübte Proben von Specialist skills nicht zu. | |
| T084 | Aegis of Contempt | 🟡 | Gebaut über die zentrale Vergabe (siehe T053): Verderbnis −1 (mindestens 0) für den Charakter und für andere Spielercharaktere mit dem Talent im Umkreis von 10 m, ohne Kumulation. Das Fate-Angebot („0 Verderbnis für einen Verbündeten“) ist nicht gebaut. Nur im GM-Dialog, nicht bei den Sheet-Knöpfen. Nicht in Foundry geprüft | |
| T089 | Daemonic Disruption | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Trifft eine Kreatur mit Warp Instability den Besitzer des Talents (Angriffskarte, mindestens ein Treffer), erscheint eine Karte „Daemonic Disruption“ mit einem Knopf für die SL „Warp Instability test“. Es wird nichts von selbst gewürfelt (Testfall: keine ungeprüfte zweite Probe). Es hängt an der Angriffskarte, andere Angriffsarten (Opposed Melee ohne Karte) sind nicht abgedeckt. Nicht in Foundry geprüft. Tests: `test/warp-instability.test.mjs` | |
| T090 | Dark Soul | 🟡 | ENTSCHIEDEN und gebaut als Teil des neuen Systems für Corruption-Tests, Malignancies und Mutationen (`docs/corruption.md`, `combat/corruption.mjs`): Bei einer offenen Mutationsprobe bietet der Dialog „Dark Soul: pass automatically“ an. Dann: Probe bestanden, keine Charakteristik verbraucht, eine Malignancy wird sofort (ohne Probe) auf Tabelle 8-15 ausgewürfelt und als Gegenstand angelegt, dazu 1W10 Corruption über die zentrale Vergabe (Protokoll „Dark Soul“, kann neue Proben öffnen). **Die Tabellen 8-15 und 8-16 sind nicht im Repository:** die SL importiert sie als JSON (Fenster am Totenkopf-Knopf der Corruption-Zeile); ohne sie bleibt die Probe offen. Die SL darf die Malignancy nicht wählen lassen (nur über Hand-Item). Nicht in Foundry geprüft. Tests: `test/corruption-track.test.mjs` | |
| T092 | Delicate Interrogation | 🟡 | Gebaut über die Subtlety-Verwaltung (siehe T043): Im Dialog „Lower Subtlety“ das Häkchen „Interrogation mit Delicate Interrogation“ würfelt 1W5 und zieht ihn vom Verlust ab; ein negatives Ergebnis erhöht die Subtlety um 1. Dasselbe Verfahren kennt das Häkchen für den Quarantäne-Herkunftsort (2 weniger, mindestens 1). Nicht in Foundry geprüft | |
| T093 | Divine Protection | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Hat der Angreifer das Talent, trägt jede Zeile der Spray-Karte den Hinweis „only affects enemies, check the list“; steht das Token der Zeile auf der Seite des Angreifers (gleiche Token-Disposition), kommt ein zweiter Hinweis dazu. Es wird nichts gestrichen oder immunisiert. Die Disposition ist nur ein Hinweis (nicht immer gepflegt). Nicht in Foundry geprüft. Test: `test/divine-protection.test.mjs` | |
| T097 | Halo of Command | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut, soweit es Reichweiten im System gibt: Der Dialog der Aktion „Inspire“ und die Anführer-Auswahl von „Terrify“ zeigen die Reichweite des Anführers in Metern (Fellowship-Bonus × 10, mit Halo of Command × 100). **Das System prüft keine Entfernungen**: Inspire und Terrify hatten bisher keine Meterreichweite, und für Charm, Intimidate und andere Social-Proben gibt es keine Zielauswahl, deshalb ist die Reichweite eine Anzeige. Compendium-Text nach CB S. 127 vervollständigt. Nicht in Foundry geprüft. Test: `test/halo-of-command.test.mjs` | |
| T099 | Hull Down | ✅ | ENTSCHIEDEN: nur Text. Der Compendium-Text (EO S. 62) ist vollständig. Fahrzeug- und Reittieraktionen und ein Size-Abzug kennt das System nicht. | |
| T100 | Indomitable Conviction | 🟡 | Gebaut über die zentrale Vergabe (siehe T053): Wahnsinn −1 (mindestens 0) für den Charakter und Verbündete im Umkreis von 10 m, ohne Kumulation; nur im GM-Dialog. Nicht in Foundry geprüft | |
| T111 | Push the Limit | 🟡 | ENTSCHIEDEN (Weg 2, Hinweis auf der Karte) und gebaut: Im Dialog einer Operate-Probe erscheint mit dem Talent das Feld „Push the Limit“ (+20, nicht vorgehakt, einmal je Runde: die Runde wird im Kampf am Charakter gemerkt). Misslingt die Probe um 4 oder mehr Regel-Grade, steht auf der Karte ein Hinweis mit einem gewürfelten 1W5 auf Tabelle 732 (Motive Systems Critical Hit effects) beziehungsweise 718 (Impact Critical, Leg, lebendes Reittier); die SL wendet es an. **Die Tabellen 732 und 718 gibt es im System nicht.** Der Compendium-Text endet mit „Leg“ ohne Satzende. Außerhalb des Kampfes ist das Angebot nicht begrenzt. Nicht in Foundry geprüft. Test: `test/push-limit.test.mjs` | |
| T112 | Sanctic Purity | 🟡 | ENTSCHIEDEN (Weg 2) und gebaut: Das Feld `discipline` der Psikraft (Compendium: „Sanctic Daemonology“, 9 Kräfte, geprüft) wandert mit dem Phänomen-Knopf auf die Ergebniskarte. Hat der Wirker das Talent und die Kraft ist aus dieser Disziplin, trägt die Karte „Sanctic Purity: spend a Fate point to negate“; ein Perils-Ergebnis wird dann **nicht** sofort gewürfelt, sondern wartet auf die Antwort (Knopf „Let it stand: roll Perils of the Warp“). Der Klick bucht einen Fate-Punkt über die bestehende Fate-Buchung und schreibt „result negated“ in den Chat; die Antwort gilt einmal je Karte. Weitere Folgen des Ergebnisses wendet die SL nicht an. Nicht in Foundry geprüft. Test: `test/sanctic-purity.test.mjs` | |
| T113 | Shield Wall | 🟡 | ENTSCHIEDEN (Weg 2, die Wiederholung ersetzt den ersten Wurf) und gebaut: Misslingt eine Parade mit einer Waffe, deren Name „Shield“ enthält (Shield, Silver Shield, Power Shield), und hat der Verteidiger das Talent, fragt ein Dialog auf dem Client, der die Verteidigung auswertet (SL-Client), ob die Parade neu gewürfelt wird, einmal je Runde (Runde im Kampf am Charakter gemerkt); der neue Wurf ersetzt den ersten **bevor** Treffer angewendet werden, eine Notiz auf der Karte nennt beide Würfe. Kein Fate-Punkt, keine zweite Reaktion. **Anmerkung:** eine Fate-Wiederholung der Verteidigungskarte, wie die Tabelle sie nannte, gibt es auf der Angriffskarte nicht; das Angebot erscheint nur beim Auswerten durch die SL, nicht auf dem Client des Spielers. Schilder werden am Waffennamen erkannt. Nicht in Foundry geprüft. Test: `test/shield-wall.test.mjs` | |
| T122 | Weapon Intuition | 🟡 | ENTSCHIEDEN (Weg 2, Hinweis anpassen) und gebaut: Mit dem Talent lautet der Ausbildungshinweis im Angriffsdialog „−10 once on the attack (−20 less 10 by Weapon Intuition, not −20 and not −40)“ statt „−20 once“. Der Abzug wird weiter nirgends eingerechnet (Projektregel für alle Ausbildungshinweise); das Talent schaltet keine Waffen frei. Nicht in Foundry geprüft. Test: `test/tactical-rules.test.mjs` | |
| M001 | Amorphous | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Der Text („Size ±1 als Free Action, hat auch Crawler“) bleibt Text. Die Größe ändert die SL von Hand am Bogen; der Crawler-Teil (halbe Bewegung) läuft bereits über das Merkmal Crawler, wenn es am Wesen eingetragen ist. Compendium-Text geprüft, unverändert. | |
| M002 | Amphibious | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text vollständig („kann unter Wasser atmen“); keine Atem- oder Wasserregeln im System. Compendium-Text geprüft, unverändert. | |
| M005 | Bestial | ✅ | ENTSCHIEDEN: nur Text. Schreibfehler im Compendium berichtigt: „ees“ zu „flees“ (GRW S. 134: eine Bestial-Kreatur würfelt außer bei Hunger oder Verzweiflung bei Furcht, Schreck oder Verletzung Willenskraft Challenging (+0); bei Misslingen flieht sie). Der Compendium-Text weicht im Wortlaut vom Buch ab; Inhalt unverändert gelassen. Survival automatisch und die Probe würfelt die SL. | |
| M008 | Burrower | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; Grabtempo, Tunnel und der Einsturz (W10 ≤ 5 am Rundenende) wickelt die SL ab. Compendium-Text geprüft, unverändert. | |
| M014 | Flyer | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; keine Flugbewegung und keine Flughöhe im System (X ersetzt den AgB der Bewegung in der Luft). Compendium-Text geprüft, unverändert. | |
| M016 | Hoverer | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; keine Flugbewegung im System (Höhe bis 2 m, X ersetzt den AgB der Bewegung). Compendium-Text geprüft, unverändert. | |
| M019 | Mechanicus Implants | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; die Implantate sind nur als Voraussetzung (Namen) erkennbar, es gibt keine Einzelregeln dazu im System. Compendium-Text geprüft, unverändert. | |
| M020 | Mind Lock | 🟡 | ENTSCHIEDEN (Weg 3, Knopf am NSC-Bogen) und gebaut: In der Merkmalsliste des Bogens (Reiter Talente, auch NSC-Bogen) trägt die Zeile „Mind Lock“ für die SL einen Gehirn-Knopf. Er fragt, ob die Situation wirklich außerhalb der Programmierung liegt und kein Befehlsgeber da ist (die SL entscheidet), würfelt dann Intelligenz +20 (inklusive Unnatural-Grade) und setzt bei Fehlschlag die Bedingung „Stunned“ für 1 Runde; eine Chatkarte nennt Wurf und Folge. Spieler sehen den Knopf nicht. Nicht in Foundry geprüft. Test: `test/mind-lock.test.mjs` | |
| M024 | Phase | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; Wechsel körperlos/körperlich als Half Action setzt die SL von Hand (das Merkmal Incorporeal gibt +30 Stealth als Angebot). Compendium-Text geprüft, unverändert. | |
| M026 | Quadruped | 🟡 | ENTSCHIEDEN (Weg 3, meine Formulierung) und gebaut: Hat ein Wesen das Merkmal, zählt die Halbbewegung 2 × AgB (Größe wie bisher), bei mehr als vier Beinen pauschal +2 m; Gehen/Rennen folgen als Vielfache. Die Beinzahl ist die Stufe des Merkmals (Quadruped (6) = sechs Beine, Stufe 0 = vier Beine). **Der Compendium-Text ist mein Wortlaut, nicht der des Buchs** (das Original bricht mitten im Satz ab); „+2“ ist pauschal und nicht je Bein, weil der Testfall bei AgB 4 vier Beine 8 und sechs Beine 10 nennt. Nicht in Foundry geprüft. Test: `test/quadruped.test.mjs` | |
| M030 | Sonar Sense | ✅ | ENTSCHIEDEN: nur Text. Im Grundregelwerk geprüft (GRW S. 138, Übersicht S. 135): Reichweite **30 m**, feste Objekte werden geortet, andere Kreaturen im Umkreis bemerken die Töne mit Difficult (−10) Awareness. **Der Compendium-Text ist richtig, der Testfall war falsch** (dort stand 25 m; richtig ist 30 m). Im Compendium wurde nur der Ligaturfehler „Dicult“ zu „Difficult“ berichtigt. | |
| M032 | Stampede | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; gerade Bewegung, ein Treffer je Opfer mit den Natural Weapons (sonst 1W5+SB Impact), Kettenreaktion und Dauer (bis die Gefahr nicht mehr sichtbar ist oder 1W10 Minuten) wickelt die SL ab. Compendium-Text geprüft, unverändert. | |
| M039 | Unnatural Senses | ✅ | ENTSCHIEDEN (gesammelt): nur Text. Text; die Reichweite (X) in Metern steht im Text, das System prüft sie nicht. Compendium-Text geprüft, unverändert. | |
| M040 | Warp Instability | 🟡 | ENTSCHIEDEN (Weg 2, Verbannung nur als Hinweis) und gebaut: Erleidet eine Kreatur mit dem Merkmal Schaden (Wunden fallen oder kritischer Schaden steigt, im laufenden Kampf), merkt sich das System die Beobachtung; am Ende ihres nächsten Zuges fragt ein Dialog die SL, ob sie Schaden oder Wahnsinn verursacht hat. Bei „Nein“: Willenskraftprobe, bei Fehlschlag 1 Schaden plus 1 je Regel-Misserfolgsgrad (ohne Rüstung und Zähigkeit, Treffer mit Rückgängig); erreicht der Schaden die Wunden des Wesens, steht „cast back into the Warp“ auf der Karte, entfernt wird nichts. **Offen:** das System sieht nicht selbst, wer Schaden verursacht hat (deshalb die Frage); „Wunden der Kreatur“ ist als maximale Wunden gelesen (nicht belegt); ohne laufenden Kampf keine Beobachtung. Nicht in Foundry geprüft. Tests: `test/warp-instability.test.mjs` | |

Legende: A = Testfall verlangt nur sichtbaren Text oder einen SL-Hinweis (kein Baustein nötig); B = Grundlage im System fehlt; C = Regeltext unklar: Entscheidung nötig; D = Baubar, nur noch nicht gebaut.


## Berichtigte Ligaturfehler im Compendium (Stand dieser Sitzung)

Die Compendium-Texte stammen aus einem PDF, bei dem Buchstabenverbindungen verloren gingen. Eindeutige Fälle wurden eigenständig berichtigt: flees, difficult/Difficult, fighting, suffer/suffers, flying, field/fields, effect/effects/ineffectually, influencing, first, Potentia. Weitere Fälle werden künftig, sobald eindeutig, ohne Rückfrage berichtigt; Minuszeichen, die ebenfalls fehlen (zum Beispiel „20 penalty“ statt „−20“), sind **nicht** angefasst, weil dort der Wert nicht eindeutig ist.

## Force-Waffen (Hinweis aus dem Test)

Gebaut nach dem Compendium-Text der Qualität „Force“ (`rules/force-weapon.mjs`, `combat/force-weapon.mjs`, Test `test/force-weapon.test.mjs`):

- **Schaden und Durchschlag:** Hat der Träger Psi-Stufe 1 oder mehr, steigen Schaden (Zeile „force“) und Durchschlag je Treffer um seine **Basis-Psi-Stufe**, und der Schadenstyp wird Energy. Ohne Psi-Stufe gilt die Waffe unverändert. Eine Force-Waffe ist erkannt an der Qualität „Force“ oder am Waffentyp „Force“.
- **Focus-Power-Knopf:** Nach einem Angriff mit einer Force-Waffe eines Psykers erscheint je getroffenem Ziel eine Karte mit dem Knopf „Focus Power (Half Action)“. Er würfelt Willenskraft des Wirkers gegen Willenskraft des Ziels (vergleichend); bei Sieg gibt es je Netto-Grad 1W10 Energy-Schaden ohne Rüstung und Zähigkeitsbonus (Direktschaden), ohne Psychic Phenomena. Unentschieden oder zwei Fehlschläge: die SL entscheidet. Die Karte erscheint nach dem Angriffswurf, **bevor** der Schaden bestätigt ist; „nur nach Schaden“ prüft das System nicht.
- **Anlegen der Qualitäten:** Beim Anlegen der Qualitäten aus der Waffenvorlage wurden Schlüssel wie `power-field` und `razor-sharp` nicht gefunden („Power-field“ statt „Power Field“); jetzt werden sie über eine Zuordnung gefunden (Power Field, Razor Sharp, Twin-Linked). Das betraf 16 Waffen mit Power Field und 3 mit Razor Sharp, darunter vier Force-Waffen.
- **Nicht umgesetzt:** „zählt als Mono-Variante bester Qualität der entsprechenden Low-Tech-Waffe“ (bleibt Text); „von Power-Field-Waffen nicht zerstörbar“. Nicht in Foundry geprüft.

## Würfeldialoge nach dem ersten Unittest (Rückmeldung vom 31.12.)

- **Gesamtwert am Ende:** Der Angriffsdialog hat ein Feld „Result“ (Basis, jede Zeile, Grenze ±60, Zielwert; eine durch Waffenmodifikation verminderte Strafe erscheint als eigene Zeile). Der einfache Probendialog (Fertigkeit/Eigenschaft) zeigt am Ende „Target number“ und aktualisiert sie beim Ändern von Schwierigkeit, Modifikator, Eigenschaft und angekreuzten Boni. Der Psikraft-Dialog hatte das schon. Im einfachen Dialog zählen nur Werte, die vor dem Wurf bekannt sind.
- **Info-Symbole:** In den Würfel- und Schadensdialogen öffnet ein Klick auf das Dreieck den Infotext unter der Zeile (kein Hover-Tooltip mehr); geöffnete Texte bleiben beim Neuzeichnen offen (`ui/info-toggle.mjs`).
- **Fehlende Waffenausbildung:** eigene Zeile „Weapon training“ mit „<Gruppe> missing“; die Regelerklärung klappt per Dreieck aus.
- **Übernommene Werte:** Sicht, Schwierigkeit und freier Modifikator des letzten Angriffs derselben Figur gelten im selben Kampf wieder (nur im Arbeitsspeicher, weg bei Neuladen und neuem Kampf; Knopf „Reset“). Ziel, Angriffsart, Zielen und Häkchen werden nie übernommen. Nur der Angriffsdialog, nicht der einfache Probendialog.

## Fehlerbericht 2 (erste Unittests, 31.12.)

- **T008 Double Team:** Neues Feld „Outnumbering the enemy (+10)“ im Nahkampf-Angriffsdialog; Double Team (+10) und der Verbündete (+10) kommen darauf.
- **T001:** Nahkampf auf mehr als 3 m zeigt eine Warnung im Dialog (sperrt nicht). Der zweite Angriff erscheint wie geplant im Kampf-Reiter, wird nicht automatisch gewürfelt.
- **T007 Disarm:** Knopf (Hand) in der Waffenzeile des Kampf-Reiters für Nahkampfwaffen, wenn das Talent vorhanden ist.
- **T047 Devastating Assault:** Ohne Token-Ziel wird der Akteur gemerkt; fehlt beides, erscheint eine Meldung statt Stille. Ursache beim Test nicht sicher belegt.
- **T002 Blind Fighting:** Regel und Test sind korrekt; Ursache im Spiel nicht gefunden, Rückfrage offen.

## Neuer Angriffsdialog (kompakte Ansicht, erste Stufe)

- Gleiches Formular, gleiche Felder und gleicher Wurf-Weg. Neu: Waffenkarte, Angriffsart-Kacheln (nur Auswahl im Originalfeld), Zifferblatt mit Zielwert (aus `result`), Knopf „Würfeln · Zielwert“, ausfahrbares Panel rechts mit allen Originalfeldern und der Ergebnisliste.
- Rückkehr zur alten Ansicht: Einstellung „Classic attack window“ (nur lokal).
- Schnellleiste im Hauptbereich: Zielen (Segmente), Sicht (Auswahl), Talente (bis 6 alle, ab 7 fünf und +N, feste Reihenfolge). Sie sind nur Schalter für die Originalfelder, keine eigenen Werte. Panel-Reiter „Modifiers (N)“ (nur Anzeige), „Talents (N)“ (Status Active/Automatic/Available/Locked mit Grund, Filter; Aktive oben) und „Options“ (die Originalfelder).
- Noch nicht umgesetzt: häufige Zustände als Schalter (z. B. Betäubt) in der Leiste, gespeicherte Panelbreite, Tooltips der Mod-Tags, Fernkampf-Waffenkarte mit Magazin/Entfernung getrennt. Nichts davon in Foundry geprüft.

### Angriffsdialog, Fertigstellung (Stand 31.12.)
- Schnellleiste mit Situationsschaltern, gespeicherter Panelzustand (je Benutzer), Platzierung rechts/links/Überlagerung, Escape-Reihenfolge mit Fokusrückgabe, Filter und Scroll bleiben, Waffen-Tags mit +N, Fernkampf-Karte vollständig, Animationen mit Reduced Motion.
- Sicht außerhalb von Foundry: `node scripts/visual-attack.mjs --shots` (vorher `npm i --no-save handlebars sass`); Ergebnis in `docs/visual/`.
- Tests: `test/attack-parity.test.mjs`, `test/attack-view.test.mjs`, `test/attack-template-fields.test.mjs`. Live-Tests in Foundry stehen aus (Checkliste).
- Waffen-Tags nach gemessener Breite (+N mit Detailliste) und Zweiwaffen-Schalter mit zweiter Karte unter der Waffenkarte; Vorschau-Seiten 11–15 in `docs/visual/`; Tests `test/attack-layout.test.mjs`.

## Ticket 16: Drogen und Verbrauchsgüter (erste Stufe)
- Gear-Reiter, Gruppe „Consumables“: Knopf **Use** (Spritze) bei Drogen und Verbrauchsgütern, **Load** (Fläschchen) lädt eine Droge in einen Inhaler/Injector (Werkzeug mit „Inhaler“ oder „Injector“ im Namen), **Eject** nimmt sie heraus. Eine geladene Droge zeigt den Namen des Inhalers.
- Benutzen: geladene Droge = Half Action, nicht geladen = Full Action (Annahme, aus dem Ticket abgeleitet; über die Aktionsbuchung, Ablehnung verbraucht nichts). Verbrauchsgüter (Essen) buchen keine Aktion. Bestätigungsdialog mit Text, Aktionskosten und Dauer.
- Wirkung: die Dauer wird aus dem Text gelesen und gewürfelt (z. B. 1d10 Runden) und als Effekt am Charakter angelegt. Sofort angewendet wird nur, was der Text eindeutig sagt: Recaf −1 Fatigue, Desoleum Fungus +1 Fatigue, Adrenaline Shot beendet Stunned, Hyper-coagulant beendet Bleeding. Alles andere steht auf der Chatkarte und wird von Hand angewendet (Attributsboni, Proben, Talente).
- Nicht umgesetzt: strukturierte Wirkungen für die übrigen Drogen (Frenzon, Slaught, Stimm, …), Kapazität des Inhalers, Sucht. Nicht in Foundry geprüft. Tests: `test/drug-use.test.mjs`.
