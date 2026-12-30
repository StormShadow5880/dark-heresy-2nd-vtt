# Talente und Merkmale: vollständige Liste und Dialog-Abdeckung

Stand: Bestandsaufnahme des Repos (Kompendien `src/packs/talents`, `src/packs/traits`, Code unter `src/module`, Daten unter `src/data`).

**Ehrlicher Rahmen:** Die Wirkungen stammen aus den **gespeicherten Kompendiumtexten**; nichts wurde gegen die gedruckten Bücher geprüft (nicht zugänglich). Die Spalte „Wirkung heute im Spiel“ beruht auf einer Suche im Code (Talentabfragen, `talent-rules`, `combat-talents`, Item-Effekte) und wurde nicht in einem echten Foundry ausprobiert. Die Spalten „Vorschlag“ und „Umsetzbar“ sind meine Einschätzung aus dem Kompendiumtext, keine bestätigte Regel.

## Zahlen

| | gesamt | ✅ umgesetzt | 🟡 teilweise | ⬜ nur Text |
|---|---:|---:|---:|---:|
| Talente | 122 | 28 | 7 | 87 |
| Merkmale | 41 | 10 | 4 | 27 |

- **Umsetzbar A**: Text eindeutig, als Angebot im Dialog oder als Automatik machbar.
- **Umsetzbar B**: braucht einen Zustand (Raserei, „1× je Runde“, Zähler) oder eine Entscheidung der SL oder der Spieler.
- **Umsetzbar C**: Erzählung oder SL-Entscheidung, ein Dialog hilft kaum.

## Wie Wirkungen heute zum Spieler kommen

1. **Angriffsdialog, Kästchen und Automatik** (`rules/talent-rules.mjs`, Tabelle `TALENT_RULES`): Hatred, Purity of Hatred, Daemonhunter, Instrument of His Will, Weapon-Tech, Killing Strike, One-on-One (Kästchen, nie vorab angekreuzt); Marksman, Precision Killer, Inescapable Attack (automatisch).
2. **Fest verdrahtete Regeln** (Code mit Talentname): Crushing Blow, Mighty Shot, Deathdealer, Hammer Blow, Eye of Vengeance, Blademaster, True Grit, Two-Weapon Wielder/Master, Ambidextrous, Swift/Lightning Attack, Target Selection, Unarmed Specialist, Warp Conduit, Favored by the Warp, Bulging Biceps, Quick Draw.
3. **Probe-Dialog (Fertigkeit/Charakteristik)**: Testboni als Daten (`src/data/item-effects.yml`, Operation `test-bonus`, wählbar im Dialog). Das Pack **talents ist dort nicht eingetragen** (`EFFECT_PACKS` = cybernetics, tools, traits, armour). Bei Merkmalen gibt es nur Incorporeal und Multiple Arms.
4. **Hinweise ohne Wirkung**: Frenzy/Battle Rage (Hinweis auf der Parade-Karte), Hardy (Hinweis im Heilungsdialog).

## Pakete nach Würfeldialog (nur Einträge ohne vollständige Umsetzung)

| Dialog | Einträge | davon A | A: Namen | B | C |
|---|---:|---:|---|---:|---:|
| Probe | 45 | 19 | Catfall, Keen Intuition, Peer, Resistance, Contact Network, Face in a Crowd, Iron Resolve, Lexographer, Strong Minded, Witch Finder, Xenosavant, Adamantium Faith, Infused Knowledge, Into the Jaws of Hell, Iron Faith, Mastery, Superior Chirurgeon, Sturdy, From Beyond | 15 | 11 |
| Angriff | 26 | 9 | Grenadier, Nowhere to Hide, Weapon Training, Bulging Biceps, Daemonhunter, Exotic Weapon Training, Weapon Intuition, Auto-stabilized, Blind | 14 | 3 |
| Aktion | 13 | 1 | Rapid Reload | 6 | 6 |
| Wert | 13 | 0 | – | 7 | 6 |
| Bewegung | 8 | 1 | Preternatural Speed | 1 | 6 |
| Verteidigung | 7 | 2 | Leaping Dodge, Deny the Witch | 5 | 0 |
| Psi | 6 | 3 | Daemonologist, Bastion of Iron Will, Sanctic Purity | 3 | 0 |
| Heilung | 3 | 0 | – | 3 | 0 |
| Reaktion | 2 | 0 | – | 2 | 0 |
| Schaden | 2 | 2 | Brutal Charge, Warp Weapons | 0 | 0 |
| Initiative | 1 | 1 | Constant Vigilance | 0 | 0 |
| Waffe | 1 | 0 | – | 0 | 1 |
| Fahrzeug | 1 | 0 | – | 1 | 0 |

## Talente (122)

| Talent | Stufe | Quelle | Status | Würfeldialog | Wirkung heute im Spiel | Vorschlag: Angebot im Dialog | Umsetzbar |
|---|---|---|---|---|---|---|---|
| Ambidextrous | 1 | PG 123 CB | ✅ umgesetzt | Angriff | Zweiwaffen-Abzug −10 statt −20 (rules/combat-talents) | – | – |
| Blind Fighting | 1 | PG 123 CB | ⬜ nur Text | Angriff | – | Angriff Nahkampf: Abzug Sicht ignorieren (Kästchen "eingeschränkte Sicht"); Trait Blind: −30 → −15 | B |
| Bodyguard | 1 | PG 60 EB | ⬜ nur Text | Reaktion | – | Reaktion in der Kampfkarte anbieten (Halbbewegung, Angriff wird umgeleitet) | B |
| Catfall | 1 | PG 124 CB | ⬜ nur Text | Probe / Sturz | – | Akrobatik (Springen) +20 als Angebot; Sturzhöhe −AgB m im Schadensdialog Sturz (falls vorhanden) | A |
| Clues from the Crowds | 1 | PG 124 CB | ⬜ nur Text | Probe | – | Wiederholungswurf 1×/Tag bei Informationssuche: Knopf "Wiederholen" mit Tageszähler | B |
| Die Hard | 1 | PG 125 CB | ⬜ nur Text | Probe | – | Blutverlust: Willenskraftprobe (+0) statt Ermüdung im Heilungsdialog | B |
| Disarm | 1 | PG 125 CB | ⬜ nur Text | Aktion | – | Aktion Entwaffnen: vergleichende WS-Probe, ≥3 GG = Waffe nehmen (Aktionsliste mit Talentvoraussetzung) | B |
| Double Team | 1 | PG 126 CB | ⬜ nur Text | Angriff | – | Angriff Nahkampf: +10 bei Überzahl (Kästchen) | B |
| Enemy | 1 | PG 126 CB | 🟡 teilweise | Probe | Beziehungs-Item (Typ enemy) im Beziehungssystem, nicht als Talent | Fellowship/Influence-Probe gegen die Gruppe: −10×X als Angebot | B |
| Ferric Summons | 1 | PG 127 CB | ⬜ nur Text | Aktion | – | Reine Erzählung (Gewicht und Reichweite im Infofeld) | C |
| Flagellant | 1 | PG 57 EI | ⬜ nur Text | Aktion | – | Aktion: 1d5−2 Schaden für +10 WP (Würfel und Wirkung im Dialog) | B |
| Frenzy | 1 | PG 127 CB | 🟡 teilweise | Verteidigung | Nur Hinweis auf der Parade-Karte (kein Parieren im Rausch), Zustand nicht geführt | Zustand "Raserei" (Aktion 1 Runde, Werte +10/−20 als Zustand, Immunitäten, kein Parieren) | B |
| Grenadier | 1 | PG 62 EO | ⬜ nur Text | Angriff | – | Streuung bei Fehlwurf um bis zu ½ BF-Bonus verringern (Regler auf der Streuungs-Karte) | A |
| Iron Jaw | 1 | PG 128 CB | ⬜ nur Text | Probe | – | Betäubung: Zähigkeitsprobe (+0) als Angebot im Betäubungs-Dialog | B |
| Jaded | 1 | PG 128 CB | ⬜ nur Text | Probe | – | Furcht-/Wahnsinnsprobe durch banale Schrecken entfällt (Hinweis im Furcht-Dialog) | C |
| Keen Intuition | 1 | PG 129 CB | ⬜ nur Text | Probe | – | Wahrnehmungsprobe wiederholen mit −10: Knopf "Wiederholen" nach misslungener Probe | A |
| Leap Up | 1 | PG 129 CB | ⬜ nur Text | Aktion | – | Freie Aktion aufstehen (Aktionsliste) | B |
| Leaping Dodge | 1 | PG 63 EO | ⬜ nur Text | Verteidigung | – | Ausweichen gegen Spray: Fertigkeit Dodge (Ag) statt Charakteristik Ag | A |
| Mounted Warrior | 1 | PG 58 EI | ⬜ nur Text | Angriff | – | Abzug vom bewegten Fahrzeug/Reittier −10 je Vorstoß weniger | B |
| Nowhere to Hide | 1 | PG 130 CB | ⬜ nur Text | Angriff | – | Angriff: GG des Angriffs senken Deckungs-RK | A |
| Peer | 1 | PG 130 CB | 🟡 teilweise | Probe | Beziehungs-System (Typ peer) mit Fellowship-Probe; Wert +10×X nicht als Dialogangebot geprüft | Fellowship-Probe: +10×X als Angebot bei passender Gruppe | A |
| Quick Draw | 1 | PG 131 CB | ✅ umgesetzt | Aktion | Waffe ziehen kostet keine Aktion (HUD) | – | – |
| Rapid Reload | 1 | PG 131 CB | ⬜ nur Text | Aktion | – | Nachladen: halbe Zeit (Nachlade-Dialog der Munition) | A |
| Resistance | 1 | PG 131 CB | 🟡 teilweise | Probe | Nur Rüstungs-Hinweis; Talent wählt eine Spezialisierung | Widerstandsprobe: +10, wenn Spezialisierung zur Probe passt (Furcht, Gift, Psi, Kälte, Hitze) | A |
| Skilled Rider | 1 | PG 63 EO | ⬜ nur Text | Probe | – | Ag-Probe (+10) bei Sturz aus Fahrzeug/Reittier: Angebot | C |
| Sound Constitution | 1 | PG 131 CB | ⬜ nur Text | Wert | Wunden werden von Hand geführt, kein Code | Max. Wunden +1 je Kauf (abgeleiteter Wert im Bogen) – nur wenn die Anzahl der Käufe erkennbar ist | B |
| Takedown | 1 | PG 132 CB | ⬜ nur Text | Aktion | – | Aktion Takedown (Betäuben) in der Aktionsliste mit Voraussetzung | B |
| Technical Knock | 1 | PG 132 CB | ⬜ nur Text | Aktion | – | Ladehemmung beheben als Halbaktion (Aktionsliste Waffe) | B |
| Warp Sense | 1 | PG 133 CB | ⬜ nur Text | Probe | – | Psinik-Probe als freie Aktion (Hinweis) | C |
| Weapon Training | 1 | PG 133 CB | 🟡 teilweise | Angriff | Nur für den Gewehrkolben (Low-Tech) ausgewertet; Abzug −20 ungeübter Waffen sonst nicht geprüft | Angriff: −20 ohne Waffentraining der Gruppe, sonst kein Abzug (Talent mit Spezialisierung je Gruppe) | A |
| Weapon-Tech | 1 | PG 133 CB | ✅ umgesetzt | Angriff / Schaden | Kästchen im Angriffsdialog: +Int-Bonus Schaden und Durchschlag; "einmal je Begegnung" nicht gezählt | – | – |
| Ambassador Imperialis | 2 | PG 62 EO | ⬜ nur Text | Probe | – | Interaktionsprobe gegen Xenos/Nicht-Imperiale: Abzug −20 entfällt; 1× je Begegnung wiederholen | B |
| Archivator | 2 | PG 62 EO | ⬜ nur Text | Probe | – | Gelehrten-/Verbotenes-Wissen-Probe mit Quellen: Wiederholung mit −10 | B |
| Armor-Monger | 2 | PG 123 CB | ⬜ nur Text | Wert | – | Zusätzliche RK = Int-Bonus, vom Spieler auf Zonen verteilt (Eingabe im Rüstungsblatt) | B |
| Battle Rage | 2 | PG 123 CB | 🟡 teilweise | Verteidigung | Nur Hinweis: ohne Battle Rage kein Parieren im Rausch | Zusammen mit Frenzy: Parieren im Rausch, Wiederholung der Probe zum Beenden/Widerstehen | B |
| Bulging Biceps | 2 | PG 123 CB | ✅ umgesetzt | Angriff | Entfernt die Abstützung für schwere Waffen (combat/heavy-state) | Athletik +20 beim Heben (Angebot) ist offen | A |
| Bulwark of Faith | 2 | PG 60 EB | ⬜ nur Text | Probe | – | Furchtprobe gegen Dämon bestanden: Schaden je GG am Dämon (Hinweis/Schaden im Furcht-Dialog) | B |
| Combat Master | 2 | PG 124 CB | ⬜ nur Text | Angriff | – | Überzahlbonus der Gegner entfällt (Kennzeichen am Verteidiger) | B |
| Constant Vigilance | 2 | PG 124 CB | ⬜ nur Text | Initiative | – | Initiative: Wahrnehmung oder Int statt Ag, zwei Würfel, bester zählt (Auswahl im Initiative-Wurf) | A |
| Contact Network | 2 | PG 124 CB | ⬜ nur Text | Probe | – | Requisitionsprobe: Fellowship statt Influence (Wahl im Beschaffungsdialog) | A |
| Coordinated Interrogation | 2 | PG 124 CB | ⬜ nur Text | Probe | – | Verhör: +10, +5 je Mitstreiter mit dem Talent (Kästchen mit Zähler) | B |
| Counter Attack | 2 | PG 125 CB | ⬜ nur Text | Reaktion | – | Nach erfolgreichem Parieren: Standardangriff mit −20 WS (Knopf auf der Parade-Karte) | B |
| Cover-Up | 2 | PG 125 CB | ⬜ nur Text | Aktion | – | Influence −1 gegen 1d5 Subtlety (Aktion der SL) | C |
| Daemonhunter | 2 | PG 60 EB | ✅ umgesetzt | Angriff | Proven (3) gegen Dämonen (Kästchen/Daemonic-Merkmal); Wiederholung Wahrnehmung/Psinik nicht angeboten | Wahrnehmung/Psinik zum Aufspüren von Dämonen wiederholen: Knopf | A |
| Daemonologist | 2 | PG 60 EB | ⬜ nur Text | Psi | – | Fokus-Probe +10, wenn das Ziel ein Dämon ist (Kästchen im Psi-Dialog) | A |
| Deny the Witch | 2 | PG 125 CB | ⬜ nur Text | Verteidigung | – | Ausweichen gegen psionische Angriffe mit Willenskraft (Wahl im Ausweich-Dialog) | A |
| Devastating Assault | 2 | PG 125 CB | ⬜ nur Text | Angriff | – | Zweiter Allout-Angriff nach Erfolg (Aktionsliste, 1× je Zug) | B |
| Double Tap | 2 | PG 125 CB | ⬜ nur Text | Angriff | – | Zweiter Fernkampfangriff gegen dasselbe Ziel: +20 bei ≥1 GG des ersten (nur mit Zustand des ersten Angriffs) | B |
| Exotic Weapon Training | 2 | PG 127 CB | ⬜ nur Text | Angriff | – | Waffentraining Exotik je Typ (wie Weapon Training) | A |
| Face in a Crowd | 2 | PG 127 CB | ⬜ nur Text | Probe | – | Beschatten: Fellowship statt Agility (Wahl im Dialog) | A |
| Field Vivisection | 2 | PG 62 EO | ⬜ nur Text | Angriff | – | Gezielter Schuss: Medicae (WS/BF) statt WS/BF-Probe gegen Xenos mit Forbidden Lore (Xenos) | B |
| Hard Target | 2 | PG 128 CB | ⬜ nur Text | Verteidigung | – | −20 auf Angriffe gegen den Träger beim Sturmangriff/Rennen (Zustand "gerannt") | B |
| Harden Soul | 2 | PG 61 EB | ⬜ nur Text | Probe | – | Verderbnis halbieren gegen Wahnsinn (Dialog beim Verderbnisgewinn) | B |
| Hardy | 2 | PG 128 CB | 🟡 teilweise | Heilung | Nur Hinweis in den Heilungsdialogen | Heilung wie leicht verwundet (Wert im Heilungsdialog) | B |
| Hatred | 2 | PG 128 CB | ✅ umgesetzt | Angriff | +10 WS bei Zielgruppe (Kästchen je Gruppe); Rückzugsprobe nicht angeboten | – | – |
| Hip Shooting | 2 | PG 128 CB | ⬜ nur Text | Aktion | – | Aktion "Hüftschuss": Bewegung und Schuss als Volle Aktion | B |
| Hotshot Pilot | 2 | PG 62 EO | ⬜ nur Text | Probe | – | Operate-Probe: 1 Ermüdung für +½ AgB GG / −GF (Knopf nach der Probe) | B |
| Independent Targeting | 2 | PG 128 CB | ⬜ nur Text | Angriff | – | Zwei Waffen: Ziele > 10 m auseinander (Zielwahl im Zweiwaffen-Dialog) | B |
| Inescapable Attack | 2 | PG 128 CB | ✅ umgesetzt | Angriff | −10 je GG auf alle Ausweichversuche (Spezialisierung nötig) | – | – |
| Inspiring Aura | 2 | PG 61 EB | ⬜ nur Text | Probe | – | Command (Terrify) auf Verbündete (Hinweis) | C |
| Iron Resolve | 2 | PG 61 EB | ⬜ nur Text | Probe | – | Furcht/Pinning-Probe wiederholen mit −10 (Knopf) | A |
| Killing Strike | 2 | PG 129 CB | ✅ umgesetzt | Angriff | Kästchen mit Schicksalspunkt: Nahkampfangriff nicht vermeidbar | – | – |
| Lexographer | 2 | PG 63 EO | ⬜ nur Text | Probe | – | Linguistik ungeübt statt Spezialistenfertigkeit (Probe-Dialog: ungeübt erlaubt) | A |
| Luminen Shock | 2 | PG 129 CB | ⬜ nur Text | Angriff | – | Waffenprofil: 1d10 + WpB Energie, Pen 0, Shocking (Waffen-Eintrag "Talent-Waffe") | B |
| Maglev Transcendence | 2 | PG 129 CB | ⬜ nur Text | Bewegung | – | Schweben (Hinweis/Zähler) | C |
| Marksman | 2 | PG 130 CB | ✅ umgesetzt | Angriff | Keine Abzüge für lange und extreme Reichweite | – | – |
| Mechadendrite Use | 2 | PG 130 CB | ⬜ nur Text | Waffe | – | Mechadendriten als Ausrüstung (Waffe/Werkzeug) | C |
| One-on-One | 2 | PG 61 EB | ✅ umgesetzt | Angriff | Kästchen: zusätzliche GG = ½ WS-Bonus | – | – |
| Penitent Psyker | 2 | PG 58 EI | ⬜ nur Text | Psi | – | Ermüdung gegen +10 auf vergleichende Probe (Knopf im Psi-Dialog) | B |
| Precision Killer | 2 | PG 130 CB | ✅ umgesetzt | Angriff | Kein Abzug für Gezielten Schuss | – | – |
| Prosanguine | 2 | PG 131 CB | ⬜ nur Text | Heilung | – | Heilung 1d5 durch Tech-Use (Heilungsdialog), ≥96 = eine Woche gesperrt | B |
| Purity of Hatred | 2 | PG 58 EI | ✅ umgesetzt | Angriff | Vengeful (9) gegen die Hatred-Gruppe | – | – |
| Rites of Banishment | 2 | PG 61 EB | ⬜ nur Text | Aktion | – | Halbaktion gegen Dämonen im Umkreis (Hinweis) | C |
| Strong Minded | 2 | PG 131 CB | ⬜ nur Text | Probe | – | Widerstand gegen Psi-Kräfte: Wiederholen (Knopf in der vergleichenden Probe) | A |
| Swift Attack | 2 | PG 131 CB | ✅ umgesetzt | Aktion | Aktion verlangt das Talent, mehrere Treffer | – | – |
| Tainted Psyker | 2 | PG 58 EI | ⬜ nur Text | Psi | – | Fokus-Probe: Verderbnis bis PR für +10 je Punkt, Phänomene +5 (Regler im Psi-Dialog) | B |
| Two-Weapon Wielder | 2 | PG 132 CB | ✅ umgesetzt | Angriff | Zweiter Angriff, beide −20 (je Spezialisierung) | – | – |
| Unarmed Specialist | 2 | PG 132 CB | ✅ umgesetzt | Angriff / Schaden | Waffenprofil: Deadly Natural Weapons, Schaden wiederholen | – | – |
| Warp Conduit | 2 | PG 132 CB | ✅ umgesetzt | Psi | Schicksalspunkt: +1d5 Psi-Rating, +30 auf Phänomene | – | – |
| Whirlwind of Death | 2 | PG 133 CB | ⬜ nur Text | Angriff | – | Halbaktion: Standardangriff gegen jeden Gegner im Nahkampf (mehrere Ziele im Angriffsdialog) | B |
| Witch Finder | 2 | PG 58 EI | ⬜ nur Text | Probe | – | Psinik gilt als bekannt (Rang 1) im Probe-Dialog ohne Training | A |
| Xenosavant | 2 | PG 63 EO | ⬜ nur Text | Probe | – | Forbidden Lore (Xenos) ungeübt statt Spezialistenfertigkeit | A |
| Adamantium Faith | 3 | PG 123 CB | ⬜ nur Text | Probe | – | Furcht/Pinning misslungen: GF −WpB; ≤0 = bestanden (1 GG) (Anzeige im Furcht-Dialog) | A |
| Aegis of Contempt | 3 | PG 57 EI | ⬜ nur Text | Wert | – | Verderbnis −1 für sich/Verbündete im Umkreis (Dialog beim Verderbnisgewinn) | B |
| Assassin Strike | 3 | PG 123 CB | ⬜ nur Text | Probe | – | Nach Nahkampfangriff: Akrobatik (+0) für halbe Bewegung (Knopf) | B |
| Bastion of Iron Will | 3 | PG 123 CB | ⬜ nur Text | Psi | – | +5 × PR auf vergleichende Probe gegen psionische Kräfte (Angebot) | A |
| Blademaster | 3 | PG 123 CB | ✅ umgesetzt | Angriff | Ein misslungener Angriff je Runde wird mit Klingenwaffe wiederholt | – | – |
| Crushing Blow | 3 | PG 125 CB | ✅ umgesetzt | Schaden | +½ WS-Bonus Nahkampfschaden | – | – |
| Daemonic Disruption | 3 | PG 60 EB | ⬜ nur Text | Angriff | – | Warp-Instability-Probe nach Treffer (Hinweis für die SL) | C |
| Dark Soul | 3 | PG 60 EB | ⬜ nur Text | Probe | – | Mutationsprobe automatisch bestehen gegen Malignancy (Verderbnisdialog) | B |
| Deathdealer | 3 | PG 125 CB | ✅ umgesetzt | Schaden | Kritisch +Wahrnehmungsbonus (Spezialisierung Nahkampf/Fernkampf) | – | – |
| Delicate Interrogation | 3 | PG 125 CB | ⬜ nur Text | Probe | – | Subtlety-Verlust −1d5 (Hinweis/Wurf im Verhördialog) | C |
| Divine Protection | 3 | PG 57 EI | ⬜ nur Text | Angriff | – | Spray trifft nur Feinde (Hinweis) | C |
| Eye of Vengeance | 3 | PG 127 CB | ✅ umgesetzt | Schaden | Schicksalspunkt: GG des Angriffs auf Schaden und Durchschlag | – | – |
| Favored by the Warp | 3 | PG 127 CB | ✅ umgesetzt | Psi | Zwei Phänomen-Würfe, Spieler wählt | – | – |
| Flash of Insight | 3 | PG 127 CB | ⬜ nur Text | Aktion | – | Schicksalspunkt für Hinweis (Knopf: SL gibt Hinweis) | C |
| Halo of Command | 3 | PG 127 CB | ⬜ nur Text | Probe | – | Reichweite 100 × FelB m (Hinweis) | C |
| Hammer Blow | 3 | PG 128 CB | ✅ umgesetzt | Schaden | Allout, einzelner Angriff: +½ StB Durchschlag, Concussive (2) | – | – |
| Hull Down | 3 | PG 62 EO | ⬜ nur Text | Fahrzeug | – | Größe −1 für Angriffe/Deckung bis zum nächsten Zug (Fahrzeug-Zustand) | B |
| Indomitable Conviction | 3 | PG 57 EI | ⬜ nur Text | Wert | – | Wahnsinn −1 für sich/Verbündete (Dialog beim Wahnsinnsgewinn) | B |
| Infused Knowledge | 3 | PG 128 CB | ⬜ nur Text | Probe | – | Alle Common/Scholastic Lore gelten als Rang 1 (Probe-Dialog) | A |
| Instrument of His Will | 3 | PG 61 EB | ✅ umgesetzt | Schaden | Schicksalspunkt nach Erfolg: +2×WpB Schaden, ignoriert RK | – | – |
| Into the Jaws of Hell | 3 | PG 57 EI | ⬜ nur Text | Probe | – | Furcht/Pinning misslungen: GF −FelB (Anzeige im Furcht-Dialog) | A |
| Iron Faith | 3 | PG 61 EB | ⬜ nur Text | Probe | – | Immun gegen Baneful Presence (Dialog: Abzug nicht anbieten) | A |
| Lightning Attack | 3 | PG 129 CB | ✅ umgesetzt | Aktion | Aktion verlangt das Talent, mehrere Treffer | – | – |
| Luminen Blast | 3 | PG 129 CB | ⬜ nur Text | Angriff | – | Waffenprofil: 1d10 + 2×WpB Energie, 10 m (Talent-Waffe) | B |
| Mastery | 3 | PG 130 CB | ⬜ nur Text | Probe | – | Schicksalspunkt: Probe gelingt bei Endmodifikator ≥ +0, GG = Charakteristikbonus (Knopf im Probe-Dialog) | A |
| Mighty Shot | 3 | PG 130 CB | ✅ umgesetzt | Schaden | +½ BF-Bonus (aufgerundet) Fernkampfschaden | – | – |
| Never Die | 3 | PG 130 CB | ⬜ nur Text | Wert | – | Kritische Abzüge ignorieren (Schicksalspunkt, bis Begegnungsende) | B |
| Preternatural Speed | 3 | PG 130 CB | ⬜ nur Text | Bewegung | – | Sturmangriff doppelte Bewegung (Bewegungsdialog) | A |
| Push the Limit | 3 | PG 63 EO | ⬜ nur Text | Probe | – | Operate +20 einmal je Runde, bei ≥4 GF Tabelle 7-32 (Knopf) | B |
| Sanctic Purity | 3 | PG 61 EB | ⬜ nur Text | Psi | – | Schicksalspunkt: Phänomen aus Sanctic Daemonology aufheben (Knopf auf der Phänomen-Karte) | A |
| Shield Wall | 3 | PG 61 EB | ⬜ nur Text | Verteidigung | – | Mit Schild einen misslungenen Parierversuch je Runde wiederholen (Knopf) | B |
| Sprint | 3 | PG 131 CB | ⬜ nur Text | Bewegung | – | Schnellere Bewegung im Kampf (Text unvollständig) | C |
| Step Aside | 3 | PG 131 CB | ⬜ nur Text | Verteidigung | – | Zusätzlicher Ausweich-/Parierversuch je Runde (Zähler) | B |
| Superior Chirurgeon | 3 | PG 131 CB | ⬜ nur Text | Probe / Heilung | – | Medicae +20 (Angebot), Abzug bei kritischem Schaden nur −10 (Heilungsdialog) | A |
| Target Selection | 3 | PG 132 CB | ✅ umgesetzt | Angriff | Kein Abzug beim Schießen in den Nahkampf | Aim-Aktion verhindert Treffer auf Freunde ist offen | B |
| Thunder Charge | 3 | PG 132 CB | ⬜ nur Text | Angriff | – | Sturmangriff mit Rüstung (Text unvollständig) | C |
| True Grit | 3 | PG 132 CB | ✅ umgesetzt | Schaden | Kritischen Schaden verringern (assign-damage, Bogen) | – | – |
| Two-Weapon Master | 3 | PG 132 CB | ✅ umgesetzt | Angriff | Keine Abzüge mit zwei einhändigen Waffen | – | – |
| Warp Lock | 3 | PG 133 CB | ⬜ nur Text | Psi | – | Phänomen 1× je Sitzung ignorieren (Knopf, 1d5 Energie am Kopf) | B |
| Binaric Screech | 3 | House Rule | ✅ umgesetzt | Kampf | Haywire-Feld (Tactical Actions) | Halbe Aktion, Tech-Use +10, Feld am sichtbaren Punkt ≤ 30 m | – |
| Weapon Intuition | 3 | PG 63 EO | ⬜ nur Text | Angriff | – | Abzug ungeübter Waffen −10 weniger (zusammen mit Weapon Training) | A |

## Merkmale (41)

| Merkmal | Quelle | Status | Würfeldialog | Wirkung heute im Spiel | Vorschlag: Angebot im Dialog | Umsetzbar |
|---|---|---|---|---|---|---|
| Amorphous | Merkmal | ⬜ nur Text | Wert | – | Größe ±1 als freie Aktion (Hinweis) | C |
| Amphibious | Merkmal | ⬜ nur Text | Wert | – | Nur Text | C |
| Auto-stabilized | Merkmal | ⬜ nur Text | Angriff | – | Zählt als abgestützt (Item-Effekt "braced" vorhanden, aber nicht für das Merkmal) | A |
| Baneful Presence | Merkmal | ⬜ nur Text | Probe | – | Willenskraftproben −10 im Umkreis X (Kästchen im Probe-Dialog) | B |
| Bestial | Merkmal | ⬜ nur Text | Probe | – | Überleben gelingt; WP-Probe bei Furcht (SL) | C |
| Blind | Merkmal | ⬜ nur Text | Angriff | – | Angriff: −30 WS (mit Blind Fighting −15) | A |
| Brutal Charge | Merkmal | ⬜ nur Text | Schaden | – | Sturmangriff: +X Schaden je Treffer (Kästchen im Schadensdialog) | A |
| Burrower | Merkmal | ⬜ nur Text | Bewegung | – | Nur Text | C |
| Crawler | Merkmal | ⬜ nur Text | Bewegung | – | Nur Text | C |
| Daemonic | Merkmal | 🟡 teilweise | Angriff / Wert | Erkennt Dämonen (Kästchen Dämonenjäger, Psi-Push); Zähigkeitsbonus +X nicht gerechnet | Zähigkeitsbonus +X im Schadensdialog des Trägers | B |
| Dark-sight | Merkmal | ⬜ nur Text | Angriff | – | Kein Abzug bei Dunkelheit (Sichtkästchen) | B |
| Deadly Natural Weapons | Merkmal | ✅ umgesetzt | Angriff | Natural Weapons ohne Primitive (rules/unarmed) | – | – |
| Fear | Merkmal | 🟡 teilweise | Probe | Spielwertung im Tactica-Import, kein Probe-Dialog beim Spieler | Furchtprobe der Spieler mit Abzug je Stufe (Dialog beim Auslösen) | B |
| Flyer | Merkmal | ⬜ nur Text | Bewegung | – | Nur Text | C |
| From Beyond | Merkmal | ⬜ nur Text | Probe | – | Immun gegen Furcht/Pinning (Probe entfällt) | A |
| Hoverer | Merkmal | ⬜ nur Text | Bewegung | – | Nur Text | C |
| Incorporeal | Merkmal | ✅ umgesetzt | Probe | +30 Stealth als Angebot im Probe-Dialog (data/item-effects.yml) | – | – |
| Machine | Merkmal | ✅ umgesetzt | Wert | Rüstung in allen Zonen (Stufe), Ammo-Regeln | – | – |
| Mechanicus Implants | Merkmal | ⬜ nur Text | Wert | – | Nur Text | C |
| Mind Lock | Merkmal | ⬜ nur Text | Probe | – | Nur Text | C |
| Multiple Arms | Merkmal | ✅ umgesetzt | Probe | +10 Athletik (Klettern, Schwimmen) als Angebot im Probe-Dialog (data/item-effects.yml) | – | – |
| Natural Armor | Merkmal | ✅ umgesetzt | Wert | Rüstung in allen Zonen (Stufe), zählt nicht mit Machine | – | – |
| Natural Weapons | Merkmal | ✅ umgesetzt | Angriff / Schaden | Unbewaffneter Angriff 1d10 + SB, kein Parieren (rules/unarmed) | – | – |
| Phase | Merkmal | ⬜ nur Text | Aktion | – | Nur Text | C |
| Psyker | Merkmal | ✅ umgesetzt | Psi | Psi-Rating und Fokus (Charakterbogen/Elite-Kauf) | – | – |
| Quadruped | Merkmal | ⬜ nur Text | Bewegung | – | Bewegung = AgB×2 (Bewegungswert) | B |
| Regeneration | Merkmal | 🟡 teilweise | Heilung | Nur in den Psi-Effekten (Kraft), Merkmal selbst nicht | Zähigkeitsprobe zu Beginn der Runde: Heilung X (Knopf im Kampf-Tracker) | B |
| Sanctioned | Merkmal | ✅ umgesetzt | Psi | Elite-Kauf und Psi-Start (rules/elite-purchase) | – | – |
| Size | Merkmal | 🟡 teilweise | Wert | Bildgröße (Art-Picker); Größenmodifikatoren für Angriffe werden nicht geprüft | Angriff: Größenmodifikator des Ziels (Tabelle) automatisch | B |
| Sonar Sense | Merkmal | ⬜ nur Text | Probe | – | Nur Text | C |
| Soul Bound | Merkmal | ⬜ nur Text | Wert | – | Nur Text | C |
| Stampede | Merkmal | ⬜ nur Text | Aktion | – | Nur Text | C |
| Stuff of Nightmares | Merkmal | ⬜ nur Text | Wert | – | Nur Text | C |
| Sturdy | Merkmal | ⬜ nur Text | Probe | – | +20 gegen Ringen/Niederschlagen/Takedown (Angebot im Verteidigungsdialog) | A |
| Touched by the Fates | Merkmal | ⬜ nur Text | Wert | – | NSC hat Schicksalspunkte (Eingabe) | C |
| Toxic | Merkmal | ✅ umgesetzt | Schaden | Toxic-Test nach Schaden (damage-data / attack-specials) | – | – |
| Undying | Merkmal | ⬜ nur Text | Wert | – | Immun gegen Krankheit/Gift (Dialog) | B |
| Unnatural Characteristic | Merkmal | ✅ umgesetzt | Wert | Feld "unnatural" je Charakteristik (Bonus, Wundenbonus) | – | – |
| Unnatural Senses | Merkmal | ⬜ nur Text | Probe | – | Nur Text | C |
| Warp Instability | Merkmal | ⬜ nur Text | Probe | – | Willenskraftprobe (SL) | C |
| Warp Weapons | Merkmal | ⬜ nur Text | Schaden | – | Rüstung wird ignoriert, außer Kraftfelder (Kästchen im Schadensdialog) | A |

## Offene Punkte für die Entscheidung

- Talente mit Spezialisierung (Resistance, Weapon Training, Hatred, Deathdealer, Lore, Inescapable Attack): Ein Angebot braucht die gewählte Spezialisierung im Namen („Name (Spezialisierung)“). Ob alle Bestandscharaktere sie so führen, ist ungeprüft.
- Wiederholungswürfe (Keen Intuition, Iron Resolve, Strong Minded, Clues from the Crowds, Blademaster): sinnvoll als Knopf **nach** der Probe, nicht als Kästchen davor. Dafür braucht der Probe-Dialog einen Weg zum zweiten Wurf (beim Angriff ist er für Blademaster schon da).
- Zustandsabhängige Talente (Frenzy, Hard Target, Double Tap, Step Aside, „einmal je Runde/Begegnung/Tag“): brauchen einen gespeicherten Zähler oder Zustand; Vorschlag erst nach einer Entscheidung über Zähler am Akteur.
- Werte, die vom Bogen berechnet werden (Sound Constitution, Armor-Monger, Daemonic Zähigkeitsbonus): kein Würfeldialog, sondern Ableitung im Charakterbogen.
