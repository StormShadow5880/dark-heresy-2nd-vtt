# Imperium Maledictum: Tools and Equipment (S. 143-151)

Abgleich und Umsetzung der 48 Tabellenpositionen. Quelle der Daten: `src/data/im-equipment.yml`. Der Build schreibt sie an die Items
(`flags.dark-heresy-2nd.im`: Seite, IM-Verfügbarkeit, ENC, deutscher Name, Suchbegriffe) und in die Beschreibung.

## Was gilt

- **Neue Einträge (18)**: IM-Werte (Preis, Verfügbarkeit; ENC separat, nicht als kg). Fluff und Regel stehen als Beschreibung (Fluff, dann „Regel (Imperium Maledictum, S. n)“).
  Neue IDs sind fest (explizit in `src/packs/<pack>/im.yml`), ein erneuter Build erzeugt keine neuen IDs. Alle 377 bisherigen Markt-IDs bleiben (der Build prüft das).
- **Vorhandene Einträge (30)**: bleiben unverändert (Preis, Verfügbarkeit, Gewicht, Quelle, DH2-Profil bleibt Standard). Die IM-Regel steht als eigener, benannter Abschnitt
  „Alternativprofil“ in der Beschreibung und wird **nicht zusätzlich** angewendet. Alle 30 Preise der Tabelle waren schon im Bestand identisch.
- **Verfügbarkeit**: Originalverfügbarkeit bleibt (DH2). Neue IM-Einträge nutzen die IM-Verfügbarkeit nach der MRG-Konvention (Exotic = Extremely Rare). Die IM-Werte stehen in der Spalte „Abweichung“.
- **Fernzünder** (Nr. 11): kein Shopartikel (nicht handelbar, kein Preis). Beim Kauf eines Sprenghalsbands legt der Markt genau einen Fernzünder dazu (`im.accessory`).
- **Markt**: Rucksack (Typ `backpack`) ist jetzt handelbar. Die sieben neuen Werkzeuge/Rüstungen stehen in der freigegebenen Marktliste (384 statt 377 Einträge).
  Die Suche findet auch den deutschen Namen und die Schreibweisen des Regelbuchs.
- **Charaktererschaffung**: das Kompendium `gear` wird jetzt durchsucht; Backpack, Slings, Auspex, Autoquill, Filtration Plugs, Rebreather, Photo-Contacts, Gas Mask, Vox Bead lösen auf genau einen Eintrag auf.

## Status je Eintrag

- **erzählerisch**: der Gegenstand braucht keine Automatik; Beschreibung und Daten reichen.
- **offen**: die im Auftrag beschriebene Umsetzung (passive Boni im Wurf, Restzeit, Zustand an der Instanz, Dialog) ist **noch nicht gebaut**; bis dahin gilt der Text als Hilfe für die SL und die Spieler.
- **Passive Würfelboni (gebaut)**: Im Probendialog erscheint „Equipment bonuses“, wenn der Charakter den Gegenstand besitzt und die Probe passt. Die Boni werden von Hand gewählt (die Bedingungen brauchen ein Urteil) und stehen mit Herkunft auf der Karte.
  DH2 kennt auf normalen Proben keine Ausrüstungseffekte auf Erfolgsgrade (nur einzelne Talente und Merkmale). Deshalb gilt die Umrechnung **1 EG = +10 auf den Zielwert** (wie die +10 der DH2-Ausrüstung), `rules/item-bonuses.mjs`:
  Filtration Plugs +20 (IM +2 EG, Zähigkeit, nur gegen Gase), Cameleoline Cloak +20 (Stealth, nur bei Stillstand), Holy Icon +10 (Willenskraft, nur Furchtproben, nur mit Freigabe der SL).
  Der DH2-Bogen hat kein Fortitude und kein Discipline: sie sind auf die Eigenschaftsprobe abgebildet, die DH2 dafür nutzt.
- Nicht gebaut: Psy Focus (IM +1 EG Psychic Mastery = +10, DH2 +10 Focus Power: beide ergeben nach der Umrechnung +10; es fehlt der Anschluss an die Psikraft-Probe und die Wahl genau eines Profils), Photo-Visor (kein Beleuchtungsmodell).
- **Betriebszeit (gebaut)**: Glow-Globe/Stablight (5 h, nach 2 h Nichtbenutzung wieder voll, Laden-Knopf = Stromnetz), Rebreather (1 h je Tank, Reservetanks, Tankwechsel verbraucht einen, Reservetank kaufen 20 Solar),
  Signalstörer (2 h) und Stummer (20 min) haben im Ausrüstungs-Tab Ein/Aus, Restzeit und Laden. Die Restzeit wird aus der Weltzeit der imperialen Uhr **abgeleitet** (`rules/powered-device.mjs`, Zustand am einzelnen Item):
  Pause, Zeitsprung, Neuladen und zwei Clients zeigen denselben Wert, nichts tickt in Echtzeit, ein Doppelklick bucht nichts doppelt, ein Tankwechsel ohne Reserve kostet nichts. Leere Geräte lassen sich nicht einschalten.
  Die **Wirkung** (Licht, Atemschutz, Störung, Dämpfung) gibt es im System nicht (kein Beleuchtungs-, Gas- oder Schallmodell): sie bleibt Sache der SL. Das Laden am Netz hat laut Quelle keine feste Dauer und ist daher ein Knopf.
  Raumanzug: 10 h Luft, nach 3 h Ruhe in normaler Atmosphäre wieder voll, Kanisterwechsel verbraucht einen Reservekanister (30 Solar zum Kaufen). Die 3 RP bleiben nach Luftende bestehen (sie hängen nicht am Luftvorrat).
- **Fesseln (gebaut)**, `rules/restraints.mjs`, `actions/restraint-manager.mjs`: ein Paar hält Hände ODER Füße eines Ziels (Hände und Füße getrennt, je ein Paar). Anlegen verlangt die Bestätigung „Ziel widersetzt sich nicht“.
  Der Zustand liegt am Fesseln-Item (Bindende oder SL können ihn schreiben); das Ziel liest seine Fesseln daraus (Hinweis oben im Ausrüstungs-Tab). Gelöscht, weitergegeben oder zerstört: die Bindung verschwindet oder wandert mit dem Item.
  Öffnen mit Schlüssel/Code ohne Probe; Befreiungsprobe mit der Probe des Gefesselten (Security/Athletics −30, der Erfolg löst nur diese Bindung); Schaden an den Fesseln getrennt: 9 halten, 10 zerstören.
  Nicht automatisch: dass gebundene Glieder unbenutzbar sind, und der Nachteil bei Selbstbefreiung (die SL wendet ihn an, es gibt dafür keine Entsprechung).
- **Sprenghalsband und Fernzünder (gebaut)**, `rules/explosive-collar.mjs`, `actions/collar-manager.mjs`: Anlegen (genau ein freier Zünder, Ziel mindestens eine Minute handlungsunfähig, vom Anlegenden bestätigt), Entfernen mit Tech-Use −30
  (Erfolg nimmt es ab; ein Fehlwurf tötet nie von allein, er fragt nur die SL). Auslösen: der Träger des Zünders bestätigt, die **SL bestätigt**, dann entsteht ein Todesprotokoll (rücknehmbar) und der Zünder ist verbraucht (ein zweiter Klick tut nichts).
  Die SL kann die Auslösung zurücknehmen (Todesprotokoll widerrufen, Besiegt-Markierung weg, Zünder wieder frei). Kein Flächenschaden. Rettungsregeln (z. B. Schicksal) entscheidet die SL.
- **Chirurgenbesteck (gebaut)**, `rules/item-uses.mjs`, `actions/use-items-manager.mjs`: fünf Anwendungen am einzelnen Item; die Medicae-Probe (+0) verbraucht eine Anwendung bei Erfolg **und** Fehlschlag, wer den Würfeldialog schließt, zahlt nichts. Auffüllen für 250 Solar (halber Setpreis), einmal gebucht.
  Nicht geprüft: die Voraussetzungen für kritische Wunden und das Talent Chirurgeon (die Behandlung läuft weiter über die Heilungsregeln des Systems, das Besteck ist nicht mit ihnen verknüpft).
- **Geweihte Salböle (gebaut)**: fünf Anwendungen, kein Nachfüllen. Eine Aktion, Tech-Use +0 auf einen Gegenstand aus dem Inventar. Der Erfolg salbt genau diesen Gegenstand für einen Tag (Weltzeit); ein Fehlschlag verbraucht die Anwendung ohne Wirkung.
  Am gesalbten Gegenstand steht „gesalbt“ mit einem Knopf für die Wiederholung: er löscht die Salbung (nur einmal) und sagt im Chat, dass die misslungene Probe neu zu würfeln ist. Der Neuwurf selbst geschieht von Hand (das System kann keine beliebige Probe zurückspulen). Das DH2-Profil gegen Ladehemmungen bleibt in der Beschreibung unverändert.
- **Tarot des Imperators (gebaut)**, `rules/tarot.mjs`: Der Leser würfelt Willenskraft (IM Discipline) −10 für ein williges Ziel (sich selbst oder ein Token der Szene); die Vorgabe lässt keinen Schicksalspunkt zur Änderung der Probe zu. +2 Erfolgsgrade: Ziel regeneriert 1 Schicksal (bis zum Maximum); −2 oder schlechter: verliert 1 (bei 0 passiert nichts); Patzer: **statt dessen** 1 Schicksal dauerhaft verbrannt (Maximum −1), das die **SL bestätigt**; alles wird im Chat protokolliert.
  Hat das Ziel kein Schicksalsmaximum mehr, wirkt der Tarot nicht (0 aktuell bei vorhandenem Maximum ist ein anderer Fall und kann regenerieren). Einmal je Sitzung und Leser am Leser gespeichert (Kartenwechsel und Neuladen ändern nichts); die Sitzung ist das Kalenderdatum, die SL kann mit dem Knopf „Weitere Lesung erlauben“ zurücksetzen.
  **Annahme:** Patzer = unmodifizierter Wurf 100 (die Quelle nennt keine Zahl). Ein Ziel, das der Leser nicht ändern darf, wird über die SL geschrieben, das braucht eine aktive SL.
- **Proben per Knopf (gebaut)**, `rules/equipment-tests.mjs`, `actions/equipment-manager.mjs`: Comm Leech (Tech +0; die Dauer in Minuten = Erfolgsgrade geht nur an die SL, bei Fehlschlag merkt die Gegenseite es, keine erfundene Mindestdauer), Diagnostor (Medicae), Excruciator Kit (Interrogation),
  Lascutter (Tech-Use), Magnoculars (Awareness), Multikey (Security), Multi Compass (Navigate). Die Probe läuft über den normalen Würfeldialog, **ohne eigenen Bonus**, das Ergebnis wird nur berichtet (keine automatisch geöffnete Tür, keine automatische Diagnose).
  Auspex: Scan-Anfrage als Flüsternachricht an die SL (verdeckte Token werden nie aufgedeckt). Magboots: Haften/Lösen als Zustand mit Chatzeile (die Tempo-Änderung ist offen). Servoschädel: genau eine von fünf Funktionen je Item, ihre Wirkung ist offen.
  Pict Recorder: Aufnahmezeit 10 h wie die anderen Geräte. Gasmaske: im Probendialog der Zähigkeitsprobe die Wahl „automatischer Erfolg“ gegen luftgetragene Erreger (ohne erfundene Erfolgsgrade); der Sicht-Nachteil erscheint als Hinweis bei Awareness für die SL.
- **Alarmgeber / Screamer (gebaut)**, `rules/screamer.mjs`, `actions/screamer-rope-manager.mjs`: Aufbau mit Tech (Security) +20 und Zone als Text (kein Zonenmodell), Auslöser Geräusch/Bewegung/Druck. Fehlschlag: Alarm sofort. Erfolg: scharf, die Erfolgsgrade des Aufbaus werden gespeichert.
  Betritt jemand die Zone, würfelt er verdeckt Heimlichkeit +0 (Wurf nur für die SL sichtbar); die Aufbau-Grade werden von **seinen Erfolgsgraden abgezogen**, der Zielwert bleibt unverändert. Entdeckt = Probe misslungen oder Netto unter 0 (genau 0 bleibt unbemerkt). Ein Auslöser, den der Alarmgeber nicht überwacht, wird ignoriert. Nach dem Alarm ist er verbraucht und muss neu aufgebaut werden.
- **Kletter- und Seilausrüstung (gebaut)**, `rules/rope-gear.mjs`: Klettergeschirr (eine Aktion, Anker und Last, 50 m Leine, bremst einen Sturz bis 50 m; darüber wird nur gemeldet, die SL entscheidet). Enterhakenwerfer enthält das Geschirr (ein Item). Schuss: Ballistic Skill +20, Zielhöhe bis 50 m, der Haken hält **nur nach Erfolg**.
  Heben: bis zu zwei Lasten, 5 m pro volle Runde, abgeleitet aus der Weltzeit (`CONFIG.time.roundTime`, sonst 6 s), nie über die Zielhöhe; Stopp lässt den Anker stehen, „Loslassen“ beendet alles. Annahme: IM nennt Pistolen-Fertigkeit, das DH2-Blatt hat nur Ballistic Skill.
- **Psy Focus (gebaut)**: IM +1 EG auf Psychic Mastery wird nach der Hausregel (1 EG = +10) zu +10, genau der DH2-Wert „Focus Power“. Der Psikraft-Wurf hat dafür schon das Kästchen „Has Focus“ (ein Kästchen = höchstens ein Fokus); es ist jetzt vorgewählt, wenn der Charakter ein Psy Focus besitzt. Kein zweiter Bonus.
- **Grav Chute (gebaut)**: zehn Minuten Betrieb über die Gerätezeit der Weltzeit, Aufladen per Knopf (zehn Stunden am Stromnetz, keine Dauer erfunden). Der Wegfall des Fallschadens bleibt Sache der SL.
- **Bewusst nicht gebaut**: Rucksack (+4 ENC: das System rechnet die Traglast in kg, die Quelle verbietet eine Umrechnung), Cameleoline Cloak (die Bedingung „nicht bewegt“ lässt sich ohne Bewegungsprotokoll nicht prüfen, bleibt gewählter Bonus), Entrenching Tool (Profilwechsel Axt braucht eine Waffenwahl pro Instanz, die Quelle nennt keine Werte), Photo-Visor, Licht, Stummer (kein Licht-/Schallmodell), Datentafel-Sperre.
- Es gibt sonst noch keine automatische Wirkung in Würfen, keine Tank-/Zeit-Zähler, keine Fessel- oder Halsband-Zustände.

| Nr. | Item | Pack | ID | Status | Abweichung zum Bestand |
|---|---|---|---|---|---|
| 1 | Backpack/Slings | gear | `I6mliQsLUYFlLja6` | offen | neu (IM-Werte) |
| 2 | Cameleoline Cloak | gear | `kU59zUPLcedhmRip` | offen | neu (IM-Werte) |
| 3 | Explosive Collar | gear | `FKvcLYGrkJQ8L3FO` | Anlegen, Entfernen, Auslösen (SL-bestätigt) automatisch | neu (IM-Werte) |
| 4 | Filtration Plugs | gear | `XS9VMTJwMnPormWZ` | offen | neu (IM-Werte) |
| 5 | Photo-Visors/Contacts | gear | `SO0R8gRKUyYNHytr` | offen | neu (IM-Werte) |
| 6 | Rebreather | tools | `LH7167IKeRV1ur1I` | Betriebszeit und Tanks automatisch; Schutzwirkung offen | neu (IM-Werte) |
| 7 | Respirator/Gas Mask | gear | `wQrn266mIGGUZs4n` | Automatikerfolg gegen Erreger und Sicht-Hinweis im Wurf | neu (IM-Werte) |
| 8 | Survival Gear | gear | `ucrCtNxynY5f5cy2` | erzählerisch | neu (IM-Werte) |
| 9 | Synskin | armour | `xBJEDx09Ssn9EtQK` | offen | neu (IM-Werte) |
| 10 | Void Suit | armour | `DBYmyCEJZEbSxdrt` | Betriebszeit und Kanister automatisch; Schutzwirkung offen | neu (IM-Werte) |
| 11 | Remote Detonator | gear | `Y8AXNtM38q3QF1uG` | mit dem Halsband verknüpft, einmal benutzbar, Auslösung SL-bestätigt | neu (IM-Werte) |
| 12 | Emperor’s Tarot | gear | `wcPB0DJavskPKgQi` | Lesung, Würfe, Schicksal, SL-Bestätigung automatisch | neu (IM-Werte) |
| 13 | Entrenching Tool | tools | `tLM96lKpKKH7OBDU` | offen | neu (IM-Werte) |
| 14 | Holy Icon | gear | `6kGtyDXZPM27HBD1` | offen | neu (IM-Werte) |
| 15 | Instruments of Divination | gear | `f9PtafcLgbnR6FO7` | erzählerisch | neu (IM-Werte) |
| 16 | Chirurgeon’s Kit | tools | `G0oWBA85gymB5bVv` | Anwendungen, Probe, Auffüllen automatisch; Behandlungsvoraussetzungen offen | neu (IM-Werte) |
| 17 | Climbing Harness | tools | `jMoSVur6VOEZjnY3` | Geschirr einrichten, Sturz abfangen automatisch | neu (IM-Werte) |
| 18 | Grapnel Launcher | tools | `YTvcIGC8hHuZwRr7` | Schuss, Anker, Heben (5 m/Runde, Weltzeit) automatisch | neu (IM-Werte) |
| 19 | Auspex/Scanner | tools | `5a20yVi8jkrhGbzD` | Scan-Anfrage an die SL per Knopf | Gewicht DH2 0 kg / IM ENC 1 |
| 20 | Auto-Quill | tools | `jmbfxCqELRVqlsJU` | erzählerisch | Gewicht DH2 0 kg / IM ENC 2 |
| 21 | Chrono | tools | `2F4kfekEVN41NiyL` | erzählerisch | Verfügbarkeit DH2 Plentiful / IM Common; Gewicht DH2 None kg / IM ENC 0 |
| 22 | Combi-Tool | tools | `iaI2aUp4P7iL8VJc` | erzählerisch | Gewicht DH2 1 kg / IM ENC 0 |
| 23 | Comm Leech | tools | `MxrkYV7W9FiphmDW` | Probe per Knopf, Dauer nur an die SL | Verfügbarkeit DH2 Very Rare / IM Rare; Gewicht DH2 1 kg / IM ENC 1 |
| 24 | Dataslate | tools | `wY71YUY5do0JbhDs` | erzählerisch | Gewicht DH2 0 kg / IM ENC 0 |
| 25 | Diagnostor | tools | `Q2nh5AjrvxnIZXYf` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Gewicht DH2 4 kg / IM ENC 1 |
| 26 | Disguise Kit | tools | `NFOPlhkq9oz1YLEu` | erzählerisch | Gewicht DH2 2 kg / IM ENC 1 |
| 27 | Excruciator Kit | tools | `YMBY5ZrFI8nG3OGJ` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Verfügbarkeit DH2 Very Rare / IM Exotic; Gewicht DH2 2 kg / IM ENC 1 |
| 28 | Glow-Globe/Stablight | tools | `Rmj2c7E91nhPYVSi` | Betriebszeit automatisch; Lichtwirkung offen (kein Beleuchtungsmodell) | Verfügbarkeit DH2 Abundant / IM Common; Gewicht DH2 0 kg / IM ENC 0 |
| 28 | Glow-Globe/Stablight | tools | `Xh5XBvQIdKUGFfAb` | Betriebszeit automatisch; Lichtwirkung offen (kein Beleuchtungsmodell) | Verfügbarkeit DH2 Abundant / IM Common; Gewicht DH2 0.5 kg / IM ENC 0 |
| 28 | Glow-Globe/Stablight | tools | `Zf15aG6jDoYJN0rB` | Betriebszeit automatisch; Lichtwirkung offen (kein Beleuchtungsmodell) | Verfügbarkeit DH2 Abundant / IM Common; Gewicht DH2 0.5 kg / IM ENC 0 |
| 29 | Grav Chute | tools | `kKeqn2UAILqpsOx8` | Betriebszeit (10 min) und Aufladen automatisch; Fallschaden-Wirkung offen | Gewicht DH2 15 kg / IM ENC 2 |
| 30 | Inhaler/Injector | tools | `atHDbAE5Vw55sloH` | DH2-Funktion vorhanden | Gewicht DH2 0 kg / IM ENC 0 |
| 31 | Lascutter | tools | `QhLInkPtLBKLe9cI` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Verfügbarkeit DH2 Average / IM Common; Gewicht DH2 4 kg / IM ENC 2 |
| 32 | Laud Hailer | tools | `21s4T2W4MMI3F1nu` | erzählerisch | Gewicht DH2 4 kg / IM ENC 1 |
| 33 | Mag Boots | tools | `3zqZxUFvXN8CPjLL` | Haften per Knopf (Zustand); Tempo offen | Gewicht DH2 2 kg / IM ENC 0 |
| 34 | Magnoculars | tools | `hj99jfPKofq8k0St` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Verfügbarkeit DH2 Average / IM Common; Gewicht DH2 0 kg / IM ENC 0 |
| 35 | Manacles | tools | `y1YsF0wHoNOf7jnm` | Fesseln, Befreiung, Schaden automatisch; Sperre der Glieder offen | Verfügbarkeit DH2 Plentiful / IM Common; Gewicht DH2 1 kg / IM ENC 0 |
| 36 | Micro-Bead/Vox Bead | tools | `LURjkQjzYdD2sGQO` | erzählerisch | Verfügbarkeit DH2 Average / IM Common; Gewicht DH2 0 kg / IM ENC 0 |
| 37 | Monotask Servo-Skull | tools | `uJROe885SoPCmtEa` | genau eine Funktion je Item wählbar; Wirkung offen | Gewicht DH2 2 kg / IM ENC 0 |
| 38 | Multicompass | tools | `ViPWmWCjhNxVZsdC` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Verfügbarkeit DH2 Near Unique / IM Exotic; Gewicht DH2 4 kg / IM ENC 0 |
| 39 | Multikey | tools | `3Ws0ypE4ETQ6o3vz` | Probe per Knopf (DH2-Fertigkeit, ohne eigenen Bonus) | Gewicht DH2 0 kg / IM ENC 0 |
| 40 | Pict Recorder | tools | `TH4j1NrNZDCSrniV` | Aufnahmezeit (10 h) automatisch | Verfügbarkeit DH2 Average / IM Common; Gewicht DH2 1 kg / IM ENC 0 |
| 41 | Psy Focus | tools | `5WMAVe5LI6teGXHB` | Fokus-Kästchen im Psikraft-Wurf vorgewählt (+10 wie DH2, genau ein Fokus) | Verfügbarkeit DH2 Average / IM Exotic; Gewicht DH2 0 kg / IM ENC 0 |
| 42 | Regicide Set | tools | `7ov6gOnysAeE8CIe` | erzählerisch | Verfügbarkeit DH2 Plentiful / IM Common; Gewicht DH2 1 kg / IM ENC 0 |
| 43 | Sacred Unguents | consumables | `wNctvFDK7nA8xtDO` | Anwendungen, Salbung, Wiederholung automatisch; Neuwurf von Hand | Verfügbarkeit DH2 Very Rare / IM Rare; Gewicht DH2 0 kg / IM ENC 0 |
| 44 | Screamer | tools | `nQGz6DYswa0zhJmr` | Aufbau-Probe, Zone, Auslöser, Abzug der Aufbau-Grade, verdeckte Probe, Alarm automatisch | Gewicht DH2 2 kg / IM ENC 1 |
| 45 | Signal Jammer | tools | `e4i1prhWwkeWKKSa` | Betriebszeit automatisch; Störwirkung erzählerisch | Gewicht DH2 2 kg / IM ENC 1 |
| 46 | Stummer | tools | `AYTIPCE4sUlVmw9u` | Betriebszeit automatisch; Wirkung (3 Stufen schwerer) offen | Verfügbarkeit DH2 Average / IM Common; Gewicht DH2 2 kg / IM ENC 1 |
| 47 | Vox-Caster | tools | `7YMwpuRVnWWUhXxN` | erzählerisch | Gewicht DH2 4 kg / IM ENC 0 |
| 48 | Writing Kit | tools | `jOeX5kuKVmGkpTD2` | erzählerisch | Verfügbarkeit DH2 Plentiful / IM Common; Gewicht DH2 2 kg / IM ENC 1 |
