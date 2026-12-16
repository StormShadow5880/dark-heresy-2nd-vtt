# Dark Maledictum – Availability Audit (Phase 1)

Status: **Phase 1 geliefert, nichts freigegeben, nichts migriert.** Es wurden weder Kompendiumsdaten noch Preise noch die produktive Marktmechanik verändert. Phase 2 (neue Matrix, Qualitätsindex, Verkauf, Lager) beginnt erst nach deiner Freigabe.

## Dateien

| Datei | Inhalt |
|---|---|
| `Dark_Maledictum_Availability_Audit.xlsx` | Prüfarbeitsmappe, 12 Blätter (siehe unten). Hier prüfst und korrigierst du. |
| `dark-maledictum-availability-audit.json` | Maschinenlesbarer Export (alle 377 Gegenstände, Struktur wie im Auftrag, plus Statistik). |
| `simulations.json` | Rohdaten der Simulationen (Verkauf, Lager, Munition). |
| `../../scripts/availability-audit/` | `build-audit.mjs` (JSON erzeugen), `build-audit-xlsx.py` (Excel erzeugen), `import-audit.py` (Validierung + Migrationsdatensatz), `simulate.mjs`, `scale.mjs` (elf Stufen, Matrix), `assessments.mjs` (alle Einzelbewertungen mit Begründung). |
| `../../test/availability-audit.test.mjs` | 6 Tests: Skala, Matrix (66 Werte), Vollständigkeit/Begründungen, Munitionsableitung, Schreibschutz, Importscript. |

Neu erzeugen: `node scripts/availability-audit/build-audit.mjs && node scripts/availability-audit/simulate.mjs && python3 scripts/availability-audit/build-audit-xlsx.py` (Python: `pip install openpyxl`; Node: `npm install`).

## So prüfst du

1. Blatt **Gegenstände** öffnen (fixierte Kopfzeile, Autofilter). Gelb hinterlegt = tatsächliche Änderung gegenüber dem Systemwert; Spalte U zeigt den Prüfstatus.
2. Eigene Entscheidung in **Spalte Y** (Dropdown mit den elf Stufen). Leer = Vorschlag (O) gilt. **Spalte Z** (Formel) ist die finale Verfügbarkeit, AA/AB Index und deutscher Name. Statistik, Marktverfügbarkeit und Kategorien rechnen live damit.
3. Speichern, dann validieren:

```bash
python3 scripts/availability-audit/import-audit.py docs/availability-audit/Dark_Maledictum_Availability_Audit.xlsx --out migration.json
```

   Das Script prüft Header, UUIDs, Namen, Preise, den gesicherten Altwert (Spalte M), und dass Y nur eine der elf Stufen enthält. Fehler → Exit-Code 1, nichts wird geschrieben. Mit `--approve` markierst du alle gültigen Zeilen als freigegeben (deine ausdrückliche Zustimmung). Es schreibt **nur** die Datei hinter `--out` (nie nach `src/`), enthält ein `backup` aller Altwerte und ändert keine Kompendien.

## Blätter der Arbeitsmappe

1 Gegenstände (Spalten A–Z wie im Auftrag, zusätzlich AA/AB) · 2 Statistik · 3 Änderungen · 4 Manuelle Prüfung · 5 Marktverfügbarkeit (Chancen auf allen sechs Profilen, live aus der finalen Stufe) · 6 Datenqualität · 7 Kategorien (Verteilung je Hauptkategorie, bisher/neu) · 8 Munition (Vorschlag) · 9 Verkauf (Simulation) · 10 Lagerbestand (Vorschlag) · 11 Stufen (Skala, Matrix, Qualität) · 12 Lesehilfe.

## Ergebnis der Bestandsaufnahme

| Kennzahl | Wert |
|---|---:|
| Analysierte Gegenstände (8 handelbare Typen in 7 Kompendien) | 377 |
| davon handelbar (Preis > 0 und Verfügbarkeit) | 375 |
| Herkunft DH2 (Quelle im Datensatz: Grundregelwerk und Enemies Within/Without/Beyond) | 145 |
| Herkunft IM (nur über den Preisstatus „IM-Tabellenpreis“ belegt) | 47 |
| Herkunft DM (aus den Waffendaten erzeugte Standardmunition) | 59 |
| Herkunft OTHER / UNKNOWN | 0 / 126 |
| Unveränderte Bewertungen | 301 (299 davon mit gültigem Wert) |
| Vorgeschlagene Änderungen | **76** (17 Einzelbewertungen + 59 Munition nach IM-S.-132-Regel) |
| Fehlende Verfügbarkeit / fehlender Preis | 2 / 2 (Improvised, Unarmed: bewusst nicht handelbar) |
| Mögliche Dubletten (Einträge) | 9 (4 Gruppen) |
| Manuell zu prüfen (Blatt 4) | 38 |
| Handelstag-Korrekturen | 34 |

Prüfstatus: 🟢 256 · 🔵 67 · 🟡 36 · 🔴 2 · 🟣 16. Nicht handelbare Kompendiumseinträge (nicht analysiert): 122 Talente, 115 Psikräfte, 41 Traits, 40 Angriffsspezialitäten, 19 Aptitudes.

### Wichtige Grenzen der Datenlage (bitte lesen)

* **Im System steht bei jedem Gegenstand nur die elfstufige DH2-Verfügbarkeit.** Die IM-Verfügbarkeit (Spalte L) ist nirgends gespeichert; ich habe sie **nicht** aus dem Gedächtnis ergänzt. Die Spalte ist leer.
* **Ich konnte kein Regelbuch gegenprüfen.** „Hoch“ heißt „Quelle im Datensatz, nicht beanstandet“, nicht „am Buch verifiziert“. Die Einzelbewertungen sind Kategorievergleiche, keine Buchzitate.
* **Deutsche Gegenstandsnamen existieren im System nicht** (Spalte E leer). Die Lokalisierung der Stufen läuft über `Stufen`/Lang-Dateien.
* **Herkunft:** 126 Gegenstände ohne Quellenfeld (alle Spezialmunition, viele Rüstungen, Cybernetik, Werkzeuge, Waffenmodifikationen, Drogen) sind `UNKNOWN`. Viele davon sind vermutlich DH2-Kernregeln, belegt ist es nicht. Die UUIDs sind mit dem Algorithmus des Pack-Builds (`gulpfile.js`) berechnet und in einem gebauten System zu stichprobenartig zu prüfen.
* **Lücken im Kompendium** (Blatt 6): keine Kleidung, keine Dienstleistungen, keine Devotionalien, kaum Alltagsgüter. Deshalb ist Ubiquitous nur mit 1 und Abundant mit 9 Gegenständen belegt; die obere Skala bleibt dünn, bis es Alltagsgegenstände gibt. Eine künstliche Gleichverteilung wurde nicht erzwungen.

## Vorgeschlagene Einzelbewertungen (17)

Jede mit individueller Begründung in Spalte S. Preise in Solar.

| Gegenstand | Kompendium | Bisher | Vorschlag | Preis | Sicherheit | Status |
|---|---|---|---|---:|---|---|
| Staff | weapons | Plentiful | **Ubiquitous** | 25 | Mittel | 🔵 |
| Imperial Robes | armour | Average | **Plentiful** | 10 | Mittel | 🔵 |
| Lho-Sticks | consumables | Common | **Abundant** | 5 | Mittel | 🔵 |
| Ration Pack | consumables | Plentiful | **Abundant** | 10 | Mittel | 🔵 |
| Combi-tool | tools | Rare | **Average** | 300 | Mittel | 🔵 |
| Laud Hailer | tools | Scarce | **Average** | 100 | Mittel | 🔵 |
| Combat Vest | tools | Scarce | **Average** | 100 | Mittel | 🔵 |
| Pistol Grip | weapon-mods | Rare | **Average** | 50 | Mittel | 🔵 |
| Amasec | consumables | Average | **Common** | 30 | Niedrig | 🟡 |
| Warhammer | weapons | Scarce | **Common** | 25 | Niedrig | 🟡 |
| Krak Grenade | weapons | Rare | **Scarce** | 60 | Mittel | 🟡 |
| Disguise Kit | tools | Very Rare | **Scarce** | 100 | Mittel | 🟡 |
| Stummer | tools | Average | **Scarce** | 1000 | Niedrig | 🟡 |
| Targeter (Aufsatz) | weapon-mods | Rare | **Scarce** | 500 | Mittel | 🟡 |
| Silencer | weapon-mods | Plentiful | **Average** | 400 | Mittel | 🟡 |
| Multi Compass | tools | Near Unique | **Rare** | 400 | Niedrig | 🟡 |
| Thunder Hammer | weapons | Very Rare | **Extremely Rare** | 2 500 000 | Niedrig | 🟡 |

Die 🟡-Einträge sind echte Entscheidungen für dich (Vorschlag steht, ist aber unsicher). Weitere 27 Gegenstände sind 🟡 **ohne** Änderungsvorschlag (Preis/Stufe wirkt widersprüchlich, siehe Blatt 4), 16 sind 🟣 SL-exklusiv (benannte Relikte, Fraktions- und Ordo-Ausrüstung, Wert unverändert). Rechtliche und Fraktionsbeschränkungen (Schalldämpfer, Drogen, Ordo-/Ekklesiarchie-Ausrüstung u. a., 20 Gegenstände) sind als **Autorisierungshinweis** in Spalte X notiert und **nicht** in die Seltenheit eingerechnet.

Die Handelstag-Korrekturen betreffen Fehltreffer der Namensautomatik (z. B. Lho-Sticks/Amasec als „medicine“, „Integration Cannon“ als „food/survival“ wegen „ration“, alle „…Hammer“ als „simpleTools“); sie stehen in Spalte W und ändern nichts an der Verfügbarkeit.

## Munition (Kapitel 6)

**Ist-Zustand:** Die IM-S.-132-Regel („Standardmunition eine Stufe besser als die Waffe“) ist im System **nicht umgesetzt**. Die 59 erzeugten Standardmagazine (`build-standard-ammo.mjs`) tragen exakt die Verfügbarkeit ihrer Waffe; im Markt gibt es keine Waffen-Munitions-Verknüpfung. Die 26 handgeschriebenen Spezialmunitionen (Man-Stopper, Hot-Shot-Packs …) haben eigene DH2-Werte und bleiben unberührt.

**Vorschlag:** Die Munition rutscht in die nächstbessere der vier bisherigen Marktstufen (Verbreitet = UB–AV, Knapp = SC, Selten = RA–VR, Exotisch = ER–UN); ist die Waffe bereits Verbreitet, eine Stufe leichter:

| Waffe | UB | AB | PL | CM | AV | SC | RA | VR | ER | NU |
|---|---|---|---|---|---|---|---|---|---|---|
| Standardmunition | UB | UB | AB | PL | CM | AV | SC | SC | VR | VR |

Unique-Waffen: Munition bleibt SL-Freigabe. Abgeleitet wird immer von der **vorgeschlagenen** Waffenstufe; bei einer Korrektur der Waffe muss die Munition neu abgeleitet werden (Phase 2: Ableitung zur Migrationszeit statt Tabellenwert). Blatt 8 zeigt alle 59 Paare. Alternative, falls dir „Waffe minus 1“ lieber ist: einfacher, aber bei Very Rare und Near Unique bleibt die Munition im selben IM-Tier wie die Waffe.

## Empfehlung Verkauf / Preis drücken (Kapitel 14)

Simuliert über alle 6 Profile und alle Stufen (Blatt 9), Vergleich mit der bisherigen Vier-Stufen-Leiter („Alt“), Stufen Scarce bis Near Unique:

| | Alt | A (1 Stufe) | **B (2 Stufen)** | C (3 Stufen) |
|---|---:|---:|---:|---:|
| Ø Abweichung der Chance nach 1 Push von „Alt“ (Prozentpunkte) | – | 16,5 | **9,2** | 19,2 |
| Ø Abweichung nach 2 Pushes | – | 31,8 | **9,2** | 15,3 |
| Ø Chance, bis 3 Pushes einen Käufer zu finden | 100 % | 73,8 % | **97,2 %** | 100 % |
| Ø erwarteter Erlösanteil (1,0 = reguläres Angebot) | 0,452 | 0,348 | **0,445** | 0,501 |

**Empfehlung: Variante B.** Sie reproduziert die bisherige Wirkung am genauesten (fast identischer Erlös, Käufer praktisch immer findbar). A macht Push für seltene Ware fast wirkungslos (nur 74 % Käuferfindung, Erlös stark unten); C macht jede Ware nach zwei Pushes sicher verkäuflich und entwertet die Seltenheit. Offen für die Umsetzung: Unique darf durch Push nie verkäuflich werden (die Simulation hebt es rechnerisch an, in der Umsetzung bleibt es gesperrt/SL).

## Empfehlung Lagerbestände (Kapitel 15)

Bis zur Freigabe bleibt alles bei „unbegrenzt“ (Modus `simple`). Vorschlag für die elf Stufen (Blatt 10), Ankerpunkte der IM-Regel bleiben erhalten (Average ×2 = bisher „Verbreitet“, Scarce ×1, Rare/Very Rare ×½):

| Stufe | UB | AB | PL | CM | AV | SC | RA | VR | ER | NU | UN |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Faktor auf die Basismenge | ∞ | ∞ | ×4 | ×3 | ×2 | ×1 | ×½ | ×½ | 1 | 1 | SL |

* Alltägliche Verbrauchsgüter (UB/AB): unbegrenzt; ein Vorrat von 2 Rationspaketen auf einer Feudalwelt wäre unsinnig.
* Professionelle Ausrüstung (CM–SC) und seltene Gegenstände (RA/VR): wie heute oder minimal großzügiger (PL ×4, CM ×3).
* Extremely Rare / Near Unique: immer genau **1 Stück**, unabhängig von der Basismenge – keine „Fundgrube“ auf Fabrik-/Makropolwelten, auch wenn die SL dort eine große Basismenge nennt.
* Folge der neuen Matrix: ER/NU sind erstmals ohne SL-Freigabe erhältlich (Makropol 10 %/1 %, Fabrik 15 %/5 %). Das ist beabsichtigt, aber eine spürbare Änderung gegenüber „Exotisch = immer Freigabe“.

## Abschätzung der Auswirkungen auf die Implementierung (Phase 2)

* **Reine Regelmodule** (`src/module/rules/market/`): `profiles.mjs` (TIERS 4 → 11 Stufen, Matrix, `shiftTier`/`chanceFor`), `availability.mjs` (Mapping, Qualitätsverschiebung Poor −1/Good +2/Best +4 statt −1/+1/+2, `evaluate`, `exotic`-Sonderfälle → „Unique = gesperrt“), `modifiers.mjs` (Modus `fixedTier`, `steps` jetzt in elf Stufen), `pricing.mjs` (`buyerTierAfterPushes` → Stufen, Variante B), `stock.mjs` (Faktorentabelle), `sale.mjs`, `catalog.mjs` (Filter/Sortierung nach Stufe). Geschätzt 8–10 Dateien, davon 3 mit echter Logikänderung.
* **Oberfläche:** `manufactorum-window.mjs`, `location-window.mjs` (Stufen-Dropdowns, Anzeige), `availability-service.mjs`, Lang-Dateien (`DH2.Market.Tier.*` von 4 auf 11 Einträge, de + en).
* **Gespeicherte Daten:** Verfügbarkeitsergebnisse, Verkaufsprotokolle und GM-Modifikatoren speichern Stufen-Schlüssel der vier Marktstufen (`widespread` …) und `steps`. Das braucht eine versionierte Migration (Schlüssel `marketRulesVersion`) oder einen Lesepfad für Altdaten. Ein bestehendes `steps: −1` bedeutete „ein Marktstufe leichter“ (≈ 2–3 neue Stufen); der Auftrag legt −1 neu als eine Stufe fest. Das ist eine inhaltliche Bedeutungsänderung bestehender SL-Einstellungen und sollte bewusst entschieden werden.
* **Tests:** `market-rules`, `market-locations`, `market-sale` und `market-i18n` müssen umgeschrieben bzw. erweitert werden; die im Auftrag genannten 66 + 44 Kombinationen sind als Tabellen-Tests direkt ableitbar. Aufwand: etwa so groß wie die Tests der ursprünglichen Phase 1–3 des Manufactoriums.
* **Nicht betroffen:** Preise, Item-IDs, Charakterinventare, Standorte/Weltentypen/Profile, Wiederholungsfristen, Persistenz pro Besuch.
* **Risiken:** (1) Doppelanwendung überlappender Tags und Orts-Modifikatoren (Auftrag Kap. 17); (2) die Bedeutung bestehender `steps`-Modifikatoren (siehe oben); (3) Fehlbewertungen in den 🟡-Zeilen wirken sich unmittelbar auf die Chancen aus (z. B. Near Unique → Rare: von 1 % auf 35 % auf Makropolwelten).

## Offene Punkte für dich

1. Die 17 Einzelbewertungen und 27 offenen 🟡-Zeilen durchsehen (Spalte Y).
2. 126 Gegenstände ohne Quellenangabe: Herkunft ergänzen, wenn bekannt.
3. Entscheidungen zu Munition (Tabelle), Verkauf (Variante), Lager (Faktorentabelle).
4. Dubletten: Glow-globe/Glow-Globe/Stablight, Psyk-Out Grenade (2×), Desoleum Power Blade (2×) – zusammenführen oder behalten?
5. Soll Ubiquitous mit weiteren Alltagsgegenständen aufgefüllt werden (Kompendium-Lücke)?
