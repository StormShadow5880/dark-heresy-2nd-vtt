# Manufactorum Phase 2 – Abschlussbericht

Branch: `claude/laughing-lamport-6ctx7m`. **Nichts in main gemergt, die Kampagnenwelt wurde nicht migriert.**

## 1. Geaenderte Dateien
55 Dateien (Details: `git diff --stat`). Neu: `rules/market/stages.mjs`, `rules/market/migration.mjs`, `market/stock-service.mjs`, `market/migration-service.mjs`, `src/data/market-list.json`, `scripts/market-list/*`, `test/market-phase2.test.mjs`, Helfer/Fixtures. Geaendert: Regelmodule (profiles, availability, modifiers, pricing, sale, stock, cart, catalog, release, row-view, location-model, worlds), Services, Fenster, Lang (de/en), gulpfile, Doku. Entfernt: altes `modifier-migration.mjs` samt Test (jetzt in `src`).

## 2. Tests
`npm test`: 1038 Tests, 1036 bestanden, 0 fehlgeschlagen, 2 uebersprungen (wie zuvor). Phase-2-Suite: 31 Tests (66 Matrixzellen, 44 Handwerk, 377/359/16/2, Migration, fixedTier, +-2, Limits, Unique-Sperre, `-none-`, 0 %/100 %, Near Unique, 7-Tage-Retry, Push um zwei Stufen, Lager + Undo, Mehr-GM, gleichzeitige Spieler, Build behaelt Zuordnung).

## 3. Build
`npx gulp build` fehlerfrei; alle Packs kompiliert.

## 4. Verteilung der 11 Stufen (gebaut)
Allgegenwaertig 0, Reichlich 5, Ueppig 16, Gewoehnlich 29, Durchschnittlich 30, Knapp 59, Selten 74, Sehr selten 92, Extrem selten 41 (36+5 SL), Beinahe einzigartig 29 (18+11 SL), Einzigartig 0. Zugang: regulaer 359, SL-exklusiv 16, nicht handelbar 2 = 377.

## 5. UUID-Pruefung
`scripts/market-list/verify-build.mjs`: 377 gebaut, 377 per UUID zugeordnet, keine Fehler, keine Namenskollisionen.

## 6. Nicht eindeutig zuordenbare Items
Keine. Namensdoppel (Psyk-Out Grenade, Desoleum Power Blade, Knife; Glow-globe/Stablight) haben je eigene UUIDs und wurden nicht zusammengefuehrt oder veraendert; der Creator verweist teils per Name (`creator/data.mjs`, `finalize.mjs`).

## 7. Migrationsbericht
Migration ist nur manuell (`game.dh2Market.migration.dryRun()/run()/restore(i)`), mit Backup vorher (Einstellung + Dateidownload), idempotent per Marker `unit:"stage"`. Alte Modifikatoren werden zusaetzlich beim Lesen korrekt umgerechnet, eine nicht migrierte Welt rechnet also richtig.

## 8. Dry-Run (synthetische Altwelt, `migration-dry-run.json`)
4 Orte (3 geaendert); 14 Modifikatoren (9 Schritte verdoppelt, 4 fixedTier: Verbreitet→Allgegenwaertig 0, Knapp→Knapp 5, Selten→Selten 6, Exotisch→Einzigartig 10); 5 Ergebnisse (2 umbenannt, alle behalten, 3 laufende Retry-Fenster unberuehrt); 2 Verkaufsdatensaetze (1 umbenannt); unberuehrt: 1 Freigabe, 1 Berechtigung, 1 gesperrtes Item. Eingabe unveraendert, Verifikation ohne Probleme, idempotent, Backup-Round-Trip ok. Die echte Kampagnenwelt wurde nicht angefasst.

## 9. Technische Grenzen
- Nichts in einem laufenden Foundry getestet; UI/Services nur per Unit-Tests und gerendertem Stub-Fenster.
- Warenkoerbe liegen nur im Client-Speicher, der Executor validiert alles beim Bestellen neu.
- Einzigartig-Kaeufersuche folgt der normalen Formel (max(0, Stufe-2)).
- SL-exklusive Items brauchen nach Freigabe weiterhin einen erfolgreichen Wurf (Freigabe = Zugang).
- Stadt/Fabrik im Regelmodus braucht `stockBase` am Ort, sonst Ablehnung `stock-config`.
- Standard-Munitionsregel aus dem Audit ist verworfen (Audit-Doku bleibt historisch).

## 10. Screenshots
`docs/availability-audit/screenshots/preview-{gm,player,detailGm,detailPlayer}.png`
