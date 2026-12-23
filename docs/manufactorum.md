# Manufactorum – status of the implementation

Order: shop browser "Manufactorum" plus a location management in the Imperial clock. This page tracks what is built and what is still open.
Rule origin per datum: `RAW` (core book), `HOUSE_RULE` (ours), `CUSTOM` (GM), `DISABLED`. The page numbers come from the order; the German core book
was not available to the author, so they were not checked against it.

## Phase 1 – what already exists (reused, not rebuilt)
| Need | Existing |
|---|---|
| Solar balance and log | `rules/solar.mjs`, Solar account dialog, `actions/trade-flow.mjs` (one booking service, ids, rollback to "failed" / "inconsistent") |
| Plain buy / sell maths | `rules/trade.mjs` (quantity × confirmed unit price) |
| Prices | `src/data/item-prices.yml` → `system.price` of the pack items (items without a price cannot be bought) |
| One executor for shared work, exactly-once ledger | `actions/gm-executor*.mjs`, `rules/operations.mjs`, `docs/gm-coordination.md` |
| Time | world time in seconds (`game.time.worldTime`), `rules/world-clock.mjs` (`DAY`), clock UI `ui/world-clock.mjs` |
| Undo of hits | `rules/damage-undo.mjs` (pattern for a financial undo, not reusable as is) |
| Stack rule | creator equipment: stackable items → `quantity`, items with their own state → separate items |

## Phase 2 (current state): eleven availability stages

Since Phase 2 the market uses the **eleven Dark Heresy stages one to one** (Ubiquitous … Unique, `rules/market/stages.mjs`); the first version's conversion to four tiers is gone.

- **Matrix** (`STAGE_MATRIX`, 11 stages x 6 profiles) is the one central table; `MARKET_PROFILES`, `chanceFor` and everything else are derived from it. Near Unique: 1 % hive, 5 % forge; Unique is always 0 % (only by release of the GM).
- **Calculation order** (`availability.mjs evaluate()`): base stage of the item → a local fixed stage replaces it → craftsmanship (Poor -1, Common 0, Good +2, Best +4; price x0.5 / x1 / x2 / x4) → local modifier in single stages → everything is added before the result is limited to 0..10 → access rules → chance from the matrix. A stage Unique (original, or fixed by the GM) stays Unique: only a release opens it.
- **Local modifiers** are written in single stages (`steps` -10..+10, marker `unit: "stage"`). Old stored modifiers are read converted (`normalizeModifier`: `steps` x 2, `fixedTier` Verbreitet → Ubiquitous, Knapp → Scarce, Selten → Rare, Exotisch → Unique), so a world works before it is migrated. World specialisations are generated with +-2.
- **Access** (from the item flag `flags.dark-heresy-2nd.market`): `tradable: false` = system entry (Improvised, Unarmed): not in the catalogue, cannot be bought or sold, not even with a release; `access: "gm"` = SL exclusive (16 items): the rarity stays, a roll alone never opens it, a release of the GM opens the access and the roll still has to succeed.
- **Market list** `src/data/market-list.json` (made from the approved sheet *Marktliste* by `scripts/market-list/import-marktliste.py`, assigned by the stable item id): trade tags, access and tradable flag are written into the items by the compendium build (`scripts/market-list/inject-market.cjs`). A manual value in a pack source always wins; the build stops when a list entry has no item. Check: `npm run build && node scripts/market-list/verify-build.mjs`.
- **Tags**: priority 1 the list stored on the item (also an empty one), 2 structure of the item type, 3 name rules at the START of a word, only for items without any stored list. New tag `drugs`.
- **Selling** (variant B): 50 % of the quality-adjusted list price (rounded up); every voluntary halving makes the buyer two stages easier (`Math.max(0, stage - 2)`); a push is offered only after a failed search and only while the buyer is not ubiquitous.
- **Stock** (setting *Manufactorum: stock quantities*, default simple = unlimited): rules mode by profile and stage (`rules/market/stock.mjs`), custom mode by the GM; determined once per visit, item variant and area, reserved by the order together with the Solar booking and given back on failure or undo; hive/forge need the base quantity of the location (`stockBase`).
- **Migration of a world** is never started by itself (`rules/market/migration.mjs`, `market/migration-service.mjs`): `game.dh2Market.migration.dryRun()`, `.run()` (backup first, verification before writing), `.restore(i)`. Results, retry windows, releases, authorisations and notes are not changed by it (no free retry). Dry run on a synthetic old world: `node scripts/market-list/migration-dry-run.mjs`.
- Report of Phase 2: `docs/availability-audit/PHASE2-REPORT.md`.

Not implemented / open points are listed there. The text below is the history of the first version; where it says "four tiers", the Phase 2 rules above apply.

Found while analysing (first version):
- Items carry the Dark Heresy availability (11 stages, `system.availability`); the first version converted it to four tiers. That conversion is replaced by Phase 2.
- Craftsmanship values of items are `Poor / Common / Good / Best` (house rule, see above).

## Done (pure rules, tested in `test/market-rules.test.mjs`)
- Phase 3: the six official profiles (24 combinations tested), 31 world types with origin and pages, location kinds, reference worlds, `tradeStatus` (no location = no trade, nothing is assumed).
- Phase 4: modifier modes, priority 1–8, conflicts, the specialisation templates of the order as modifiers (origin world type = rank 8).
- Phase 5 (maths only): effective availability (full craftsmanship matrix), stock quantities, haggling, market status table, d100 roll, retry after one week of in-game time with open routes, new visit logic, countdown parts.
- Phase 15 / 18 (maths only): buy price chain, flaw, whole-Solar rounding per piece, sell offer, pushing the price.

## Not done yet
Phase 2 (location data model, world settings, clock extension), 5 (persistent store, chat card), 6 (catalog / compendium index), 7 (UI), 8 (cart and booking),
9 (selling flow, buyer search), 10 (GM releases), 11 (chat cards, history, undo), 12 (authoritative executor), 13 (settings, performance, localisation).
Nothing of the Foundry side runs yet; everything above is pure logic.

## Decisions of the table (all HOUSE_RULE unless noted)
1. DH2 availability → tiers: confirmed, with `Ubiquitous` added (table in `rules/market/availability.mjs`). Priority: explicit Manufactorum tier of the item → native IM tier → conversion → unknown = blocked and listed in the report. The DH2 value on the item is never changed. Statistics: `docs/manufactorum-availability-report.md` (`node scripts/market-availability-report.mjs`).
2. Craftsmanship (core book p. 121-122, RAW mechanics, translation of Poor / Good / Best is a house rule): Poor = 1 flaw (price halved up, one tier easier), Good = 1 quality (price ×2, one tier harder), Best = 2 qualities (×4, two tiers harder); exotic stays exotic. The quality is part of the variant key.
3. Selling (p. 120-121): list → craftsmanship → half (up) → buyer search → push (halve again, buyer one tier easier, only after a failed search) → location factor once → haggling (off by default) → quantity.
4. Trade tags: consolidated list of 26 keys (`worlds.mjs` `TRADE_TAGS`); one modifier at most is applied to an item, so overlapping tags never give a double bonus.
5. Stock quantities (p. 120): `rules/market/stock.mjs`, three modes (simple = default, rules, custom). Not wired up yet.
6. Haggling (p. 120): removed again (it was never wired into the window or the order flow). Skills: this system has Commerce (Int/Fel) and Logic (Int/Ag) but no "Persuade (Haggle)" / "Logic (Appraise)" – haggling uses `commerce`, appraising `logic` (constants, one place). Deviation to be confirmed.
7. The concept graphic did not arrive; the design values of the order are used.

## Still open
- Nothing of the Foundry side exists yet (see "Not done yet").

## Phase 2: Standortmodell und Uhr (Stand)

Fertig und getestet (`test/market-locations.test.mjs`, 11 Tests): `rules/market/location-model.mjs` (Standort mit Defaults, Validierung, öffentlich/privat getrennt, Reducer für anlegen/ändern/löschen/duplizieren/aktivieren/-none-, Besuchslogik, Beispielvorlagen Krathos IV / Gloria Imperialis / Codex Ferreus, nur auf Wunsch importierbar).

Foundry-Anbindung (NICHT in einem laufenden Foundry geprüft):
- `market/location-store.mjs`: öffentlicher Teil im Welt-Setting `market-state`, privater Teil (SL-Notizen, Modifikatoren, Sperren, Freigaben, Berechtigungen) in einem JournalEntry mit Standard-Berechtigung NONE (Spieler-Clients bekommen ihn nicht). Änderungen nur durch die SL.
- `market/location-window.mjs`: SL-Fenster (Liste links, Formular rechts, Inline-Style in den Designwerten, kein SCSS).
- Uhr: Standortzeile unter Datum/Uhrzeit ("-none-" ohne Standort), Tooltip mit öffentlichen Infos, SL-Klick öffnet die Verwaltung.
- Modul-Schalter `module-market`, Texte unter `DH2.Market` (de/en).

Grenzen: Welttyp-Namen sind noch automatisch aus den Schlüsseln erzeugt (englisch, auch in de.json) und müssen übersetzt werden; Sondermodifikatoren, Sperren und Freigaben sind im Fenster noch nicht bearbeitbar (kommt mit Phase 10); Fenstergröße/Design ungeprüft.

## Phase 5: Verfügbarkeit speichern, würfeln, Chatkarte (Stand)

Rein und getestet (`test/market-availability-store.test.mjs`, 6 Tests): `rules/market/availability-store.mjs` – Ergebnisse je Marktgebiet und Variante (nicht je Charakter), Plan einer Probe (fehlend / gesperrt / immer / exotisch / gefunden / warten / würfeln), Wiederholung nach `canRetry` (neuer Besuch oder 7 Spieltage mit offenen Handelswegen; zurückgestellte Uhr gibt keine neue Chance), Zurücksetzen je Eintrag / Gebiet / alles.

Foundry (ungeprüft): `market/availability-service.mjs` – Welt-Setting `market-availability`, Anfrage eines Spielers per Socket, **nur der Executor-GM würfelt** (d100, Treffer bei Wurf ≤ Chance), `runOnce` mit Operations-ID gegen Doppelklick, Chatkarte ohne SL-Interna. Aufruf bis zur Oberfläche (Phase 7): `game.dh.market.requestCheck({ item, actor })`, SL: `game.dh.market.resetAvailability({ areaId, key })`.

Grenzen: Item-Tags kommen aus `flags.dark-heresy-2nd.market.tags` bis der Katalog (Phase 6) klassifiziert; Exotisch wird nicht gewürfelt (nur SL); Lagermenge/Feilschen noch nicht angebunden.

## Phase 6: Katalog (Stand)

Rein und getestet (`test/market-catalog.test.mjs`, 5 Tests): `rules/market/catalog.mjs` – handelbare Typen, Eintrag aus Index-Daten (Preis, Marktstufe über die Konvertierung oder explizit, Qualitätsvariante, Probleme `no-price` / `no-availability` / `no-tags`), vorsichtige Tag-Automatik nach Typ und Name (Item-Flag `flags.dark-heresy-2nd.market.tags` hat Vorrang, auch eine leere Liste), Suche (Text, Kategorie, Unterkategorie, Tag, Stufe, Preis, nur Kaufbare, Schlüsselmenge, Sortierung, Seiten), Facetten, Problemliste.

Foundry (ungeprüft): `market/catalog-service.mjs` – baut den Katalog aus dem Index der System-Kompendien (keine Dokumente geladen), Cache, Neuaufbau bei Änderungen an Kompendium-Items; enthält keine SL-Daten. Aufruf bis zur Oberfläche: `game.dh.market.searchItems(filter, options)`, `game.dh.market.catalogReport()`.

Tag-Bericht in `docs/manufactorum-availability-report.md`: von 375 kaufbaren Gegenständen haben 143 kein Tag (v. a. Waffen und Rüstungen; sie werden über Kategorie / Unterkategorie / Item moduliert). Die Automatik ist eine Hausregel-Konvention und per Item-Flag überschreibbar; ein Pflege-Dialog für Tags fehlt noch.

## Phase 7: Manufactorum-Fenster (Stand)

Rein und getestet (`test/market-row-view.test.mjs`, 4 Tests): `rules/market/row-view.mjs` – Status, Marktstufe, Chance und Preis (Qualität, Standortfaktor, aufgerundet) einer Katalogzeile. Ein Spieler-Client kennt die SL-Modifikatoren nicht: Zeilen ohne gespeichertes Ergebnis zeigen dort „Ungeprüft“, auch wenn die SL „immer verfügbar“ / „exotisch“ / „gesperrt“ sähe (erst die Probe deckt das auf).

Foundry (ungeprüft): `market/manufactorum-window.mjs` – ApplicationV2 1100 × 680 (Minimum 900 × 550 per CSS), Kopf (Ort, Handelsstatus, Charakterwahl) / Spalten 19 % Filter · 53 % Waren · 28 % Detail / Fuß (Solar). Filter: Text, Kategorie, Tag, Stufe (nur SL), Höchstpreis, Sortierung, nur Kaufbare; Seiten. Detail mit Listen- und Ortspreis und Knopf „Verfügbarkeit prüfen“ (Phase 5). Das Fenster folgt Standort- und Verfügbarkeitsänderungen. Aufruf: Szenensteuerung (Token-Werkzeuge, Knopf Laden-Symbol) oder `game.dh.market.open()`.

Grenzen: Warenkorb und Kauf (Phase 8), Verkauf (Phase 9) fehlen; Design nur per Inline-Style in den vorgegebenen Farben, nicht im Browser geprüft; die Spieler-Statusanzeige ist bewusst zurückhaltend (s. o.).

## Phase 8: Warenkorb und Kauf (Stand)

Rein und getestet (`test/market-cart.test.mjs`, 6 Tests): `rules/market/cart.mjs` (Warenkorb: zusammenführen, Menge, entfernen, Grenzen; `planOrder`: ganz oder gar nicht – jede Position muss jetzt kaufbar sein (Status gefunden / immer), gültigen Preis und Menge haben, Summe ≤ Guthaben) und `actions/market-order-flow.mjs` (eine Solar-Buchung für die ganze Bestellung mit `book`/`unbook` des bestehenden Solar-Kontos, alle Gegenstände in **einer** Operation, bei Fehler wird Solar zurückgebucht; gleiche Bestellnummer bucht nie zweimal, auch nicht parallel).

Foundry (ungeprüft): `market/order-service.mjs` – der Client schickt nur Schlüssel und Mengen; der Executor-GM lädt die Gegenstände aus den System-Kompendien, entscheidet Status und Preis **neu** (mit den SL-Modifikatoren, Kaufpreis-Faktor, Kauf erlaubt?), prüft, dass der Benutzer den Charakter besitzt, und bucht über `runOnce` mit der Bestellnummer. Gegenstände werden wie beim bestehenden Kauf (`itemsForLine`, `cloneItemData`) angelegt. Im Fenster: „In den Warenkorb“ (Menge), Warenkorb unter dem Detail mit Menge/Entfernen/Summe, „Kaufen“ nur bei kaufbarem Warenkorb und genug Solar.

Grenzen: Feilschen und Lagermenge sind nicht angebunden; Freigaben/Berechtigungen der SL (Phase 10) fehlen, solche Gegenstände sind nicht kaufbar; ein Kauf ohne Verfügbarkeitsprobe ist nicht möglich (Status „Ungeprüft“); kein Rückgängig (Phase 11).

## Phase 9: Verkauf und Käufersuche (Stand)

Rein und getestet (`test/market-sale.test.mjs`, 5 Tests): `rules/market/sale.mjs` – Käuferchance (Marktstufe des Gegenstands am Ort; Modifikatoren mit fester Chance / „immer“ zählen; jeder Push macht den Käufer eine Stufe leichter, die Leiter läuft durch Exotisch), Vorprüfung (Preis, Daten, gesperrt, angelegt, Menge, Bestand), Sperre nach gescheiterter Suche wie bei der Verfügbarkeit (neuer Besuch oder 7 Spieltage bei offenen Handelswegen), Ergebnis-Datensatz (gefunden → Angebot nach `sellOffer`: Liste → Qualität → halbieren (aufrunden) → Pushes → Verkaufsfaktor des Ortes), Push nur nach Fehlschlag und solange der Käufer nicht „verbreitet“ ist.

Foundry (ungeprüft): `market/sale-service.mjs` – Schritte `sale-search`, `sale-push`, `sale-accept`, `sale-cancel`; **nur der Executor-GM würfelt und bucht**; offene Angebote im Welt-Setting `market-sales`; ein Angebot gilt nur im Besuch, in dem es entstand; Push prüft die erwartete Push-Zahl (Doppelklick = ein Push). Annehmen geht über den bestehenden Verkaufsfluss (`actions/trade.mjs` `sellItem` → `trade-flow.mjs`: Solar zuerst, dann Entfernen, bei Fehler zurückgebucht; Verkaufs-ID = Buchungs-ID). Fenster: Umschalter Kaufen / Verkaufen, Besitzliste des Charakters (angelegte Gegenstände sind nicht verkäuflich), Detail mit Menge, „Käufer suchen“, „Preis senken (Push)“, „Angebot annehmen“, „Ablehnen“.

Grenzen: das Feilschen-Bonus beim Verkauf ist aus (Standard) und nicht verdrahtet; ein Verkaufsangebot ist nicht an eine NPC-Händlerstufe gebunden; Behälter mit Inhalt (Rucksack) werden nicht gesondert behandelt; kein Rückgängig (Phase 11).

## Phase 10: Freigaben, Sperren, Berechtigungen (Stand)

Rein und getestet (`test/market-release.test.mjs`, 4 Tests): `rules/market/release.mjs` (Hausregeln; das Regelwerk sagt nur, dass die SL entscheidet, S. 119). **Sperre**: Item-Schlüssel oder ganze Kategorie am Ort. **Freigabe** (schlägt eine Sperre, Genehmigungspflicht, Berechtigungspflicht und Exotisch): für alle oder einen Charakter, dauerhaft oder einmalig (wird durch den Kauf verbraucht; die Freigabe für den Charakter wird zuerst verbraucht). **Berechtigung**: Modifikator-Modus `authorization` verlangt einen Schlüssel (`authKey`, sonst der Schlüssel des Geltungsbereichs), den die SL dem Charakter gibt (Flag `market.authorizations`). Die Prüfung `gate()` macht aus einer Sperre einen `unavailable`-Modifikator und wirkt in Probe, Kauf und Verkauf.

Foundry (ungeprüft): Probe und Bestellung des Executors nutzen `gate()`; eine freigegebene Ware braucht keine Probe, eine genehmigungs- oder berechtigungspflichtige meldet das in der Chatkarte. SL-Werkzeuge im Detail des Fensters: für alle / Charakter / einmal freigeben, Freigaben widerrufen, sperren / Sperre aufheben; Knopf „Berechtigungen“ für den gewählten Charakter; im Standortfenster eine JSON-Liste der Modifikatoren (rohe Bearbeitung, geprüft beim Speichern). Sperren und Freigaben liegen im privaten Teil des Standorts (Spieler lesen sie nie).

Grenzen: Ein Spieler-Client kennt die SL-Daten nicht; er darf deshalb „Ungeprüft“-Waren in den Warenkorb legen, der Executor entscheidet beim Kauf (sonst Hinweis „gerade nicht kaufbar“). Die Modifikatoren werden nur als JSON bearbeitet, es gibt keinen grafischen Editor und keine Konfliktanzeige im Fenster. Genehmigungspflichtige Waren werden nur über die Freigabe kaufbar (keine Anfrage-Funktion der Spieler an die SL).

## Phase 11: Chatkarten, Verlauf, Rückgängig (Stand)

Chatkarten gibt es für Verfügbarkeitsprobe (Phase 5), Einkauf (Phase 8), Verkaufssuche (Phase 9) und Rückgängig; sie enthalten keine SL-Daten (keine Modifikatoren, Sperren, Freigaben).

Rein und getestet (`test/market-history.test.mjs`, 3 Tests): `rules/market/history.mjs` – Verlauf (200 Einträge, neueste zuerst; die SL sieht alles, ein Spieler nur die Einträge seiner Charaktere), Planung des Rückgängigmachens. **Einkauf rückgängig**: Solar kommt zurück, die gekauften Gegenstände werden entfernt – nur wenn jeder noch da ist und mindestens die gekaufte Menge vorhanden ist (sonst „Ware nicht mehr da / teilweise verbraucht“). **Verkauf rückgängig**: das Erlös-Solar wird zurückgenommen (der Charakter muss es noch haben), der Gegenstand kommt zurück (als Menge auf den Rest oder aus einem Schnappschuss).

Foundry (ungeprüft): `market/history-service.mjs` – Welt-Setting `market-history` (nichts Geheimes), Schnappschüsse der verkauften Gegenstände im versteckten SL-Journal, Rückgängig nur durch die SL und nur auf dem Executor; eigene Buchung `undo:<Eintrag>` (Geld zuerst, bei Fehler der Gegenseite zurückgebucht), Eintrag wird als rückgängig markiert, Chatkarte. Fenster: Reiter „Verlauf“ mit Rückgängig-Knopf (Bestätigung).

Grenzen: nur die letzten 200 Geschäfte; ein verbrauchter oder weiterverkaufter Gegenstand lässt sich nicht rückgängig machen (Absicht: kein stilles Verfälschen); Gegenstände mit Inhalt (Behälter) werden aus dem Schnappschuss als Ganzes wiederhergestellt; Verfügbarkeitsproben und SL-Freigaben stehen nicht im Verlauf (nur Geschäfte).

## Phase 12: Mehrspielersicherheit (Stand)

Rein und getestet (`test/market-guard.test.mjs`, 4 Tests): `rules/market/guard.mjs` – Form jeder Anfrage wird geprüft und bereinigt (Typ, Operations-ID, Benutzer, Mengen 1..9999, höchstens 50 Positionen, Texte gekürzt; **ein vom Client mitgeschickter Preis wird verworfen**), Markt-Stempel (Ort + Besuch). (Ratenbegrenzung und Revisionsprüfung wurden entfernt, siehe unten.)

Foundry (ungeprüft): `market/intake.mjs` ist der einzige Eingang auf dem Executor: Form → Modul an → **Markt-Stempel** (zieht die SL die Gruppe während des Kaufs weiter, wird nichts gebucht, der Käufer bekommt einen Hinweis) → **eine gemeinsame Warteschlange** für Probe, Kauf, Verkauf und Rückgängig (vorher hatte jeder Dienst eine eigene; zwei Dienste hätten das Solar desselben Charakters gleichzeitig lesen und schreiben können) → Operations-ID läuft nur einmal (`runOnce`). Die Verfügbarkeitsprobe lädt nur Gegenstände (keine anderen Dokumente).

Bereits vorher da: Besitzprüfung des Charakters durch den Executor, Preise und Kaufrecht werden dort neu entschieden, Operations-ID gegen Doppelklick, Wiederholung der Anfrage bis zur Bestätigung (Executor-Wechsel), Warnung ohne SL.

Nicht geprüft / Grenzen: das Verhalten bei zwei echten GM-Fenstern, bei Verbindungsabbruch mitten in der Buchung und bei wechselndem Executor ist nur im Entwurf und mit den bestehenden Tests des Executor-Kerns abgesichert, nicht in einem laufenden Foundry. Die Ratenbegrenzung nutzt die echte Uhr (Schutz vor Flut, keine Spielzeit-Regel). Ein Verbindungsabbruch zwischen Solar-Buchung und Anlegen der Gegenstände wird wie im bestehenden Handel über „unklare Operationen“ gemeldet, nicht automatisch repariert.

## Phase 13: Abschlussbericht (§30)

### Neue und geänderte Dateien
- **Regeln (rein, getestet)** `src/module/rules/market/`: `profiles`, `worlds`, `location`, `location-model`, `modifiers`, `availability`, `availability-store`, `retry`, `pricing`, `stock`, `haggle`, `catalog`, `row-view`, `cart`, `sale`, `release`, `history`, `guard`.
- **Foundry-Anbindung** `src/module/market/`: `location-store`, `location-window`, `availability-service`, `catalog-service`, `manufactorum-window`, `order-service`, `sale-service`, `history-service`, `intake`; Buchungsfluss `src/module/actions/market-order-flow.mjs`.
- **Geändert:** `ui/world-clock.mjs` (Standortzeile), `hooks-manager.mjs` (Registrierung, Szenenknopf, `game.dh.market`), `dark-heresy-settings.mjs` (Einstellungen), `modules.mjs` (`market`), `rules/state-flags.mjs` (Flag `market`), `lang/de.json` / `lang/en.json` (`DH2.Market`).
- **Werkzeug / Berichte:** `scripts/market-availability-report.mjs`, `docs/manufactorum-availability-report.md`.

### Wiederverwendete Funktionen
Solar-Konto `rules/solar.mjs` (`book`, `unbook`), Executor `actions/gm-executor.mjs` (`isExecutor`, `runOnce`, `sendRequest`), Verkaufsfluss `actions/trade.mjs` / `trade-flow.mjs` (`sellItem`), `accountOf`, `cloneItemData`, `itemsForLine`, `quantityOf`, Uhrmathematik `rules/world-clock.mjs` (`DAY`), Moduleschalter `moduleOn`, `tr`, Item-Preise `item-prices.yml`.

### Regeln des Regelwerks (RAW) und Hausregeln
- **RAW (Imperium Maledictum, Grundregelwerk):** Verfügbarkeitsstufen und Chancen je Welttyp-Profil (S. 119; Verbreitet / Knapp / Selten / Exotisch, Welttypen Primitiv, Feudal, Agrar, Schrein, Hive, Schmiede), neuer Versuch bei neuem Planeten oder nach einer Woche mit offenen Handelswegen (S. 119), Lagermengen als Option (S. 120), Handeln und Schätzen (S. 120), Käufersuche, Verkaufspreis = Hälfte, Push (S. 120–121), Qualität Gut / Beste / Schlecht (S. 121–122).
- **Hausregeln:** Konvertierung der DH2-Verfügbarkeit in die vier Stufen (Ubiquitous → Verbreitet … Unique → Exotisch), Profilzuordnung der zusätzlichen Welttypen und Schiffsarten (Seitenangaben der Namen in `worlds.mjs`), Spezialisierungsvorlagen, 26 Handels-Tags und ihre Namens-Automatik, Standortfaktoren für Kauf und Verkauf, Sperren / Freigaben / Berechtigungen, Verlauf und Rückgängig, Qualitäten Poor/Good/Best als Fehler/Merkmal, Händlerstufen.

### Welttypen
36 Typen (6 amtlich, 13 mit belegtem Namen, 16 weitere des Dark Maledictum, „Eigener Typ“ ohne Profil); 12 Standortarten (Planet, Orbitalschiff, Handelsschiff, Station, Kriegsschiff, Freihändler, Explorator, Handelshafen, Mechanicus-Station, Space Hulk, Wrack, anderes Schiff). Tote Welt, Kryptawelt, Space Hulk, Wrack = kein Handel. Zusätzlich ein Standort kann ein Profil von Hand setzen.

### Migration
Keine Datenmigration. Es gibt von selbst **keinen** Standort (`-none-`); bestehende Welten, Charaktere und Gegenstände bleiben unverändert (neues Flag nur bei Berechtigungen). Neue Welt-Einstellungen: `module-market`, `market-state`, `market-availability`, `market-sales`, `market-history`; ein verstecktes SL-Journal „Manufactorum (GM)“ entsteht erst beim ersten Speichern eines Standorts.

### Tests
Neue Testdateien: 11 (`test/market-*.test.mjs`), 76 Tests (Regeln 23, Standorte 11, Verfügbarkeitsspeicher 6, Warenkorb und Buchung 6, Katalog 5, Verkauf 5, Texte 5, Zeilenansicht 4, Freigaben 4, Sicherheit 4, Verlauf 3), alle grün. Gesamtlauf `npm test`: 853 Tests, 840 grün, **11 rot – dieselben 11 wie auf main** (Kompendium-/Vorlagen-Tests, nicht Teil dieses Auftrags). Nichts davon prüft Foundry selbst.

### Nicht geprüft / Grenzen
Kein einziger Foundry-Teil (Fenster, Sockets, Settings, Journal-Sichtbarkeit, Chat) wurde in einem laufenden Foundry oder Browser ausgeführt; das Aussehen ist nur per Inline-Style in den Designwerten umgesetzt (SCSS lässt sich hier nicht bauen). Spieler-Clients kennen SL-Daten nicht und zeigen „Ungeprüft“. Es fehlen: grafischer Modifikatoren-Editor mit Konfliktanzeige, Pflege-Dialog für Handels-Tags, Lagermengen im Kauf, Feilschen / Schätzen (die Regelfunktionen sind getestet, aber nicht im Fenster angebunden), Händlerstufe in der Oberfläche, Konzeptgrafik (kam nie an).

### Nicht abbildbar
Dienstleistungen (Tag `services`) sind keine Gegenstände und tauchen im Katalog nicht auf; die Gegenstände „Improvised“ und „Unarmed“ (Waffen ohne Preis und Verfügbarkeit) sind nicht handelbar; Gegenstände ohne Preis in `item-prices.yml` sind nicht kaufbar.

### Offene Entscheidungen
1. Soll ein Spieler eine Freigabe bei der SL anfragen können?
2. Soll die Tag-Automatik per Dialog gepflegt werden (jetzt nur Flag am Gegenstand)?
3. Lagermengen: Modus „einfach / Regeln / eigen“ ist als Logik fertig, aber noch nicht im Kauf.

### Kurzanleitung für die SL
1. Einstellungen → Modul „Manufactorum“ an (Standard), Neuladen.
2. In der Imperialen Uhr auf die Standortzeile klicken (SL) → Standort anlegen: Welt, Ort, Art, Welttyp, ggf. Marktprofil; „Handel aktiv“ erst, wenn das Profil gültig ist. Beispiele (Krathos IV, Gloria Imperialis, Codex Ferreus) lassen sich importieren, sie sind nie von selbst aktiv. „Spezialisierungen übernehmen“ kopiert die Vorlage des Welttyps.
3. Standort aktivieren (die Gruppe ist da). „Neuer Besuch“ erlaubt neue Verfügbarkeitswürfe; eine andere Welt zählt von selbst als neuer Besuch.
4. Manufactorum öffnen (Laden-Symbol in den Szenenwerkzeugen): Spieler wählen Ware, drücken „Verfügbarkeit prüfen“, legen Gefundenes in den Warenkorb und kaufen; Verkauf: Käufer suchen, ggf. Preis senken, Angebot annehmen.
5. Als SL: Freigeben / Sperren am Gegenstand, Berechtigungen am Charakter, Modifikatoren im Standortfenster (JSON), Verlauf mit Rückgängig.

## Nachtrag: gemeinsame Verfügbarkeit, Warenkorb-Modal, Filter

- **Ein Ergebnis für alle:** Verfügbarkeit gilt je Marktgebiet und Besuch, nicht je Charakter. `rules/market/preroll.mjs` würfelt den ganzen Markt einmal aus (Findet-Ergebnisse bleiben, Fehlschläge nur im neuen Besuch / nach einer Woche neu); Einstellung `market-autoroll` (Standard an) macht das beim Start eines Besuchs, die SL kann es mit „Markt auswürfeln“ von Hand tun. Berechtigungs-, Genehmigungs- und freigegebene Waren entscheidet der Executor beim Kauf.
- **Veraltet gelesen:** `market/fresh.mjs` – der Executor liest direkt nach einem Schreiben seine eigene neueste Kopie (nummeriert), nicht den noch nicht synchronisierten Cache. Das war die wahrscheinlichste Ursache für „SC1 nicht verfügbar, SC2 verfügbar“, wenn zwei Spieler fast gleichzeitig prüfen; die Ursache ist nicht in Foundry nachgestellt.
- Fenster: Vorschaubild und Beschreibung, Warenkorb als Modal (Knopf mit Anzahl im Kopf), „Nur verfügbare“ filtert nach Marktstatus, Filter reagieren beim Tippen, kompakter Kopf.

## Nachtrag: außertourliche Beschaffung (Einflusstest nach DH2)

Ablauf: Ein Spieler beantragt für eine **nicht gefundene** Ware („Nicht gefunden“ / „Wiederholbar“) eine Beschaffung (Knopf im Detail). Die SL sieht die Anfrage im Reiter „Anfragen“ (Zähler im Knopf, Hinweis beim Eingang), kann einen Modifikator setzen und **genehmigen und würfeln** oder ablehnen. Der Executor würfelt einen **Einflusstest** des Charakters mit Modifikator nach Verfügbarkeit und Qualität der Ware. Erfolg = einmalige Freigabe der Ware für diesen Charakter (Phase 10), der Spieler sieht sie als kaufbar und kauft normal; die Freigabe wird beim Kauf verbraucht. Ein Versuch je Charakter, Ware und Besuch (eine abgelehnte Anfrage darf wiederholt werden); eine Anfrage verfällt, wenn die Gruppe weiterzieht.

**PRÜFEN:** Die Modifikatortabelle (`AVAILABILITY_MODIFIER`, `CRAFTSMANSHIP_MODIFIER` in `rules/market/acquisition.mjs`) stammt aus meiner Erinnerung an das DH2-Grundregelwerk, **nicht** aus einer Datei des Projekts: Ubiquitous +70, Abundant +50, Plentiful +30, Common +20, Average +10, Scarce 0, Rare −10, Very Rare −20, Extremely Rare −30, Near Unique −50, Unique −70; Qualität Poor +10, Good −10, Best −30. Bitte mit dem Buch vergleichen und dort an einer Stelle korrigieren; die Tests prüfen nur die Mechanik. Nicht abgebildet: Maßstab/Menge der Ware, Folgen eines Fehlschlags (z. B. Einfluss-Verlust) und eine Wartezeit nach Fehlschlag – die SL entscheidet das über die Genehmigung.


## Vereinfachung (Entfernte Kontrollen)
Für einen Tisch mit einer SL wurden entfernt: Haggling (`haggle.mjs`, Preisparameter, `haggleEnabled`, `dealerLevel`), die Ratenbegrenzung (`throttle`), die Revisionsprüfung der Standorte (`revConflict`), die interne `busy`-Sperre der Kauf- und Dienstablaufs (die gemeinsame Warteschlange und die Prüfung der Operations-ID im Solar-Log verhindern Doppelbuchungen) sowie die Filter Tag, Marktstufe und Höchstpreis im Kauf-Fenster. Bestand, Verkauf mit Käufersuche und Beschaffung blieben bestehen.

## Orders while no GM is online
A player's order is kept on the own character (flag `marketQueue`, at most 15 items (order lines) in all orders together, `rules/market/order-queue.mjs`) instead of failing. Nothing is booked while it waits.
As soon as a GM client is there (start of a GM window, or a GM logs in) the executor shows the waiting orders to the GM in a popup (per character, one tick per order, all ticked at first). The ticked orders run with the usual
checks of that moment; the others are rejected and the player gets a whisper. Closing the popup leaves everything waiting. The checks (price, availability, stock, Solar, release) are those of that moment. If the market has changed since the order was made (another location or visit) it is refused
with the usual message. An order never runs twice (it leaves the queue first, and its id is run once). Withdrawing: `queuedOrders(actor)` / `withdrawQueued(actor, orderId)`
in `market/order-service.mjs` (no button in the window yet). Tickets are not queued: they stay with the GM client.
