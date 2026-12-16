# Dark Maledictum – Availability Audit (Phase 1b)

Status: **Phase 1b geliefert. Keine Migration, kein Merge, keine Änderung an Kompendien, Preisen oder der produktiven Marktmechanik.** Die Freigabe einzelner Regelentscheidungen (Verkauf, Lager, Modifikatoren) ist keine Freigabe der Gesamtmigration.

## Das Wichtigste vorab: Quellenabdeckung

**Ich hatte kein Regelbuch.** Im Container gibt es kein DH2-Grundregelwerk, kein Imperium-Maledictum-Grundregelwerk und keines der drei Supplements (Enemies Within / Without / Beyond); es gibt keine Internetquelle dafür, die ich verwenden dürfte oder erreichen könnte. Deshalb:

| Prüfstatus | Anzahl | Bedeutung |
|---|---:|---|
| **VERIFIED** | **5** | Combi-tool, Disguise Kit, Multi Compass, Stummer, Laud Hailer. **Von dir am Regelwerk geprüft**, nicht von mir; so dokumentiert („SL, Rückmeldung zu Phase 1“). IM-Klassen nach deinen Angaben (IM S. 151): Selten / Exotisch / Exotisch / Verbreitet / offen. DH2-Seite wurde nicht genannt und bleibt leer. |
| MATCHED | 98 | Über den Preis einem Eintrag der IM-Preistabelle des Projekts zugeordnet. Die Verfügbarkeit ist damit **nicht** am Buch geprüft. |
| CUSTOM | 59 | Aus den Waffendaten erzeugte Standardmunition (Dark-Maledictum-Erweiterung). |
| UNVERIFIED | 215 | Kein Abgleich möglich. Eine Quellenangabe im Item-Datensatz („DH2 – 151“, „PG 42 EI“) genügt nicht für VERIFIED; sie steht für 145 Gegenstände (DH2 Grundregelwerk 83, Enemies Within 32, Enemies Beyond 20, Enemies Without 10) und bleibt eine Behauptung des Datensatzes. |
| DERIVED / CONFLICT | 0 / 0 | Kein Gegenstand abgeleitet, kein Widerspruch festgestellt. |

Ich habe keine Quellenangaben, Seiten oder Verfügbarkeiten ergänzt, die ich nicht belegen kann. **Ein vollständiger Regelbuchabgleich ist mit meinen Mitteln nicht möglich.** Er ist aber jetzt in der Mappe vorbereitet: Du trägst im Blatt „Gegenstände“ Status (AC), Quelle (AD), Seite (AE), offizielle DH2-Stufe (AF) und IM-Klasse (AG) ein (Dropdowns). Spalte AH zeigt sofort, ob der Datensatz abweicht (`NEIN`); das Importscript prüft alles und meldet Abweichungen als CONFLICT-Hinweis.

Nebenbefund aus deinen fünf Werten: Das Disguise Kit ist DH2 *Very Rare*, IM *Exotisch*. Die bisherige Vier-Stufen-Zuordnung (Very Rare → „Selten“) hätte es also falsch eingeordnet; die Überlappungstabelle deines Auftrags (Exotisch = VR–UN) und die elf Stufen lösen das.

## Neubewertung korrigiert

* **Es gibt keine Einzelneubewertung mehr.** Der gespeicherte DH2-Wert bleibt bei allen 375 handelbaren Gegenständen (Excel: Spalte O = Systemwert, Blatt „Änderungen“ leer).
* Deine fünf Werte sind verbindlich und markiert (Blatt „Entscheidungen“). Meine fünf Vorschläge dazu waren falsch.
* Die übrigen 12 Vorschläge aus Phase 1 sind **zurückgezogen**. Sie beruhten auf Preis und Vergleich innerhalb des Datensatzes, was ausdrücklich kein Änderungsgrund ist. Zur Nachvollziehbarkeit stehen alle 17 im Blatt „Zurückgezogene Vorschläge“ (nicht als Vorschläge; die fünf widerlegten sind rot markiert). Einer davon, Combat Vest (Scarce), steht außerdem laut `docs/equipment-sources.md` mit Core Rulebook S. 170 im Datensatz.
* Preis-/Seltenheits-Auffälligkeiten, Fraktions- und Rechtshinweise bleiben als **Hinweis** in Spalte X (kein Änderungsgrund, kein Statuswechsel). 16 Gegenstände sind weiterhin 🟣 SL-exklusiv (benannte Relikte, Fraktionsausrüstung; Wert unverändert, Einstufung ist mein Vorschlag ohne Quelle).
* Prüfstatus jetzt: 🟢 349 · 🟣 16 · 🟡 10 · ⚪ 2 · 🔴 0 · 🔵 0. Das Blatt „Manuelle Prüfung“ listet 28 (Datenprobleme und Hinweise mit niedriger Sicherheit).

## Entscheidungen des SL (festgehalten, nicht umgesetzt)

| Thema | Entscheidung |
|---|---|
| Verkauf | Variante B: jede bestätigte Halbierung verbessert die Käuferverfügbarkeit um **zwei** Stufen; Untergrenze Ubiquitous; Unique bleibt gesperrt (SL). |
| Lager | Tabelle UB/AB unbegrenzt, PL ×4, CM ×3, AV ×2, SC ×1, RA/VR ×½ aufgerundet, ER/NU genau 1, Unique nur SL-Freigabe. „Unbegrenzt“ gilt nur für die Stückzahl nach erfolgreicher Marktprüfung. Der vereinfachte Lagermodus bleibt als Systemeinstellung. |
| Bestehende lokale Modifikatoren | `steps` × 2 (−1 → −2). Nur bestehende lokale Modifikatoren. Neue SL-Modifikatoren in einzelnen Stufen. |
| Fertigungsqualität | Poor −1, Good +2, Best +4 unverändert. |
| Nicht handelbar | Improvised und Unarmed. |
| Standardmunition | Separater Hausregelvorschlag. |
| Dubletten | Nur Analyse. |

**Modifikator-Migration** (vorbereitet, **nicht verdrahtet**): `src/module/rules/market/modifiers.mjs` und `migration.mjs` (Phase 2, ersetzt das fruehere Skript). Rein funktional (verändert die Eingabe nicht), **idempotent** über den Marker `unit: "stage"`, fasst nur `mode: "steps"` an. 3 Tests. Zwei Punkte für Phase 2, die du bewusst entscheiden solltest:
1. **`fixedTier`-Modifikatoren** nennen eine der vier alten Klassen. Sie werden gemeldet, nicht verändert; welche Stufe z. B. „fixedTier: rare“ künftig meint, ist nicht festgelegt (Vorschlag: nach der Überlappungstabelle der Mitte der Klasse, also Selten → Rare).
2. **Weltenspezialisierungen** (leichter/schwerer) sind keine gespeicherten Daten, sondern werden in `modifiers.mjs` mit ±1 erzeugt. Dieser Generator muss in Phase 2 ebenfalls auf ±2 umgestellt werden, sonst halbiert sich ihre Wirkung stillschweigend.
Außerdem begrenzt `clampSteps` heute auf ±2; für ×2 und „jede einzelne Stufe konfigurierbar“ muss die Grenze angehoben werden.

## Handelstags (Kapitel 7)

Alle Vorschläge wurden gegen die Gegenstandsbeschreibung gelesen (196 von 377 haben eine) und gegen einen **strengeren Klassifikator** geprüft (`strict-classify.mjs`, nur Audit): Treffer nur am Wortanfang („ration“ trifft nicht „Integ-ration“, „servo“ nicht „Re-servo-ir“, „photo“ nicht „Photon“), Waffen/Munition bekommen aus dem Namen keine Werkzeug-, Kleidungs-, Schreib-, Nahrungs- oder Messgeräte-Tags, Rüstungen nur echte Kleidung als „clothing“, Drogen „medicine“ nur bei Heilwirkung. Ergebnis (Blatt „Tag-Prüfung“, mit Beleg je Zeile):

* **41 Korrekturen bestätigt** (u. a. Lho-Sticks/Amasec/Obscura/Spook/Slaught/Frenzon nicht „medicine“; Integration Cannon, Quillgun, Photon Flash Grenade, alle „…Hammer“-Waffen, die Flak-/Mesh-Umhänge; zusätzlich drei Standardmagazine, die denselben Namensfehler erbten). Neu gegenüber Phase 1: Desoleum Fungus ist laut Beschreibung eine Droge (nicht Nahrung); Combi-tool/Multikey erhalten „simpleTools“, Laud Hailer „electronics“, Writing Kit „stationery“.
* **3 strittig, keine Änderung vorgeschlagen:** De-Tox, Tranq (strikte Regel würde „medicine“ entfernen; Beschreibung: Gegenmittel bzw. Straßendroge) und Mould Suit (keine Beschreibung). Hier entscheidest du.
* Der produktive Klassifikator ist unverändert; sein Austausch gehört in Phase 2.

## Nicht handelbare Gegenstände (Kapitel 8)

Improvised und Unarmed sind in der Mappe ⚪ „Nicht regulär handelbar“ (JSON: `tradable: false`), werden bei der Migration nicht berührt und bleiben als Systemgegenstände erhalten. **Das Ausblenden aus der Katalogansicht habe ich nicht umgesetzt**, weil es die produktive Mechanik berührt (Auftrag: unverändert bis zur Freigabe). Vorschlag für Phase 2: Item-Flag `flags.dark-heresy-2nd.market.tradable = false`, das `buildEntry`/`searchCatalog` respektiert; der Katalog zeigt solche Einträge dann nicht (kein Löschen, die Waffen funktionieren weiter).

## Dubletten (Kapitel 9)

Blatt „Dubletten“, Vergleich der vollständigen Item-Daten, UUIDs und Quellen. **Nichts wurde zusammengeführt.**

| Gruppe | Befund | Empfehlung |
|---|---|---|
| Psyk-Out Grenade (2×) | Regelwerte identisch; nur die Quelle unterscheidet sich (PG 44 EI / PG 41 EB). | Zusammenführbar, zweite Quelle als Nebenangabe. |
| Desoleum Power Blade (2×) | Identisch bis auf `damageType`: „Energy“ gegenüber „E“. Beide Einträge PG 42 EO. | Vermutlich Datenfehler im zweiten Eintrag; prüfen, ob „E“ im Waffensystem erkannt wird, bevor zusammengeführt wird. |
| Glow-globe / Glow-Globe / Stablight (3×) | Regelwerte gleich; Beschreibung, Quelle und Gewicht unterschiedlich (zwei Einträge stammen aus der sekundären Ausrüstungsliste, Core S. 176, laut `docs/equipment-sources.md` nicht am Buch geprüft; Namen werden vom Charakter-Assistenten aufgelöst). | Nicht ohne Prüfung des Assistenten zusammenführen. |
| Knife (2×) | Bewusst zwei Varianten (Nahkampf/Wurf: Klasse, Reichweite, Feuerrate). | Behalten. |

Eine automatische Suche nach gleichen normalisierten Namen fand keine weiteren Gruppen.

## Standardmunition (Kapitel 10) – getrennt

Der Hausregelvorschlag (Munition = nächstbessere bisherige Marktklasse) steht **nicht** mehr in den Einzelwerten: Excel-Spalten AK/AL, JSON `houseRuleAmmo`, Blatt „Munition (Hausregel)“ mit allen 59 Einträgen und den Chancen je Profil vorher/nachher. Im Importscript wirkt er nur mit `--apply-ammo-rule`.

| Waffe | UB | AB | PL | CM | AV | SC | RA | VR | ER | NU |
|---|---|---|---|---|---|---|---|---|---|---|
| Munition | UB | UB | AB | PL | CM | AV | SC | SC | VR | VR |

Auswirkung (Statistik, Spalte „mit Munitionsregel“): die Munition wird erheblich leichter beschaffbar. Scarce wächst von 59 auf 80 Einträge, Rare sinkt von 74 auf 64, Very Rare von 92 auf 87, Extremely Rare von 41 auf 34, Near Unique von 29 auf 24. Beispiel Boltgun-Magazin (Very Rare → Scarce) auf einer Makropolwelt: Chance von 20 % auf 75 %. Der Ist-Zustand (Munition = Waffenwert) ist gleichzeitig der Stand, der heute im System gilt.

## Dateien

| Datei | Inhalt |
|---|---|
| `Dark_Maledictum_Availability_Audit.xlsx` | 17 Blätter: Gegenstände (A–AL) · Statistik · Änderungen · Manuelle Prüfung · Marktverfügbarkeit · Datenqualität · Kategorien · **Quellenabdeckung · Zurückgezogene Vorschläge · Dubletten · Tag-Prüfung** · Munition (Hausregel) · Verkauf (Simulation) · Lagerbestand (freigegeben) · **Entscheidungen** · Stufen · Lesehilfe |
| `dark-maledictum-availability-audit.json` | Schema `…/2`: je Gegenstand `sourceCheck` (Status, Prüfer, Quelle, Seite, offizielle DH2/IM-Werte, Übereinstimmung), `houseRuleAmmo`, `tradable`; dazu `decisions`, `sourceCoverage`, `withdrawnProposals`, `duplicateAnalysis`, `tagReview`. |
| `simulations.json` | Rohdaten Verkauf/Lager/Munition. |
| `scripts/availability-audit/` | `build-audit.mjs`, `build-audit-xlsx.py`, `import-audit.py` (Migrationsdatensatz v2), `strict-classify.mjs`, `simulate.mjs`, `scale.mjs`, `assessments.mjs` |
| `test/availability-audit*.test.mjs` | 12 Tests (Skala, 66-Werte-Matrix, Vollständigkeit, fünf verifizierte Werte, nicht handelbar, Munition getrennt, Dubletten, Schreibschutz, Importscript inkl. Ablehnung ungültiger Eingaben, Modifikator-Migration idempotent, strenge Tag-Regeln) |

Neu erzeugen: `node scripts/availability-audit/build-audit.mjs && node scripts/availability-audit/simulate.mjs && python3 scripts/availability-audit/build-audit-xlsx.py`. Prüfen: `python3 scripts/availability-audit/import-audit.py <xlsx> --out migration.json` (nur diese Datei wird geschrieben, nie nach `src/`; Exit 1 bei Fehlern).

## Offen für dich

1. Quellenabgleich der restlichen 372 Gegenstände (Spalten AC–AG). Wenn du magst, beginne mit den 98 MATCHED und den 26 handgeschriebenen Spezialmunitionen.
2. Drei strittige Tag-Fälle (De-Tox, Tranq, Mould Suit); `fixedTier`-Umrechnung; Obergrenze für `steps`.
3. Dubletten: Psyk-Out zusammenführen? Desoleum-`damageType` „E“ klären?
4. Soll der Katalog-Ausschluss von Improvised/Unarmed als Item-Flag umgesetzt werden (Phase 2)?
5. Hausregel Standardmunition: übernehmen, ablehnen oder variieren?
6. Dein Hinweis zu den fehlenden Kompendien (Alltag, Lebensmittel, Kleidung, Devotionalien, Unterkünfte/Dienste, Transport, Luxus, Schreibwaren) ist übernommen; ein Ausbauplan wäre ein eigener Auftrag.
