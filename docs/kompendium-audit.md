# Kompendium-Audit: 75 Textkorrekturen und die tatsächliche Mechanik

Grundlage: Auditpaket „DM-Kompendium-Audit“ (Textpatch gegen `main` 002f7c4, Prüfauftrag „Claude-Regelprüfung“). Der Patch wurde mit `git apply --check` gegen den aktuellen `main` geprüft (fehlerfrei) und danach angewendet. **Nicht in Foundry geprüft.** Keine Buchtexte übernommen; die Texte sind die redaktionellen Fassungen des Pakets.

## Vorgehen und Ergebnis in Kürze

1. **Textpatch getrennt** (Commit `Compendium: editorial rule texts …`): nur `data.description` bzw. `data.benefit` von 75 Einträgen in sechs Dateien. Geprüft per Skript gegen den Stand davor: gleiche Reihenfolge, Namen und Typen, **kein anderes Feld** (Voraussetzungen, Kosten, Preise, Verfügbarkeit, Bilder) verändert. Preise stehen in `src/data/item-prices.yml`/`market-list.json` und sind unberührt. IDs und UUIDs werden beim Build aus den Namen erzeugt und ändern sich nicht.
2. **Textparser:** Die Mechanik wird **nirgends** aus den Beschreibungen gelesen (Suche über `src/module` nach Auswertung von `description`/`benefit`): nur der Markt-Import (MRG, `rules/market/mrg.mjs`, liest die eigenen Importdaten) und die Darstellung psychischer Kräfte. Die Texte ändern daher keine Regel von selbst. Fest verdrahtete Texte, die von den neuen Fassungen abwichen, gab es an drei Stellen und sie wurden angepasst (Jaded-Dialog, Displacer-Field-Notiz, Notizen der Waffenmodifikationen).
3. **Mechanik gegen die Fälle der Prüfung:** 21 Pflichtfälle (P1) und die Gruppen P2 einzeln geprüft. Gefundene Unterschiede wurden korrigiert und mit Tests belegt (`test/compendium-audit.test.mjs`, 29 Fälle, dazu die angepassten `test/quadruped.test.mjs` und `test/drug-flow.test.mjs`). Bestehende Hausregeln blieben.

Waffenmodifikationen sind datengetrieben (`src/data/weapon-mod-effects.yml`): eine eingebaute Kopie nimmt die Wirkung **nach dem Namen** aus dieser Datei. Änderungen dort wirken daher auf vorhandene Actor-Kopien sofort (außer bei Kopien mit dem Flag `customEffects`), die Beschreibung der Actor-Kopien bleibt wie sie war (Kompendiumeinträge sind Kopien, es gibt keinen Abgleich). Neue Importe bekommen den neuen Text.

## Status der P1-Fälle

| Eintrag (Core S.) | Status | Was gefunden wurde / Datei / Test |
|---|---|---|
| Displacer Field 169 | **korrigiert** (Notiz) · Automatik offen | Die Effektnotiz nannte „1 Corruption **pro Runde**“ (alter Text). Jetzt: 1 Corruption **insgesamt**, Handlungsverlust bei unerwarteter Aktivierung, Streuung auf festen Boden. `src/data/item-effects.yml`. Das Streuen und die Abwesenheit sind nicht automatisiert (nur Notiz). Test: Audit „Displacer Field“. |
| Toxic 139 | offen (keine Automatik) | Das Creature-Trait wird nur als Text gezeigt; die Waffenqualität Toxic (`attack-specials`, Tox Dispenser) ist getrennt und unverändert. |
| Bestial 134 | offen (keine Automatik) | Nur Text. Keine Probenlogik vorhanden, daher keine Abweichung. |
| Sonar Sense 138 | offen (keine Automatik) | Nur Text (und Kreationsdaten). |
| Blind 134 | bereits korrekt | `rules/sight.mjs`: BS scheitert, WS −30, mit Blind Fighting −15, normale Dunkelheit getrennt. Test vorhanden und im Audit ergänzt. |
| Fear 136 | bereits korrekt · **dokumentierter Konflikt** | Stufen 1–4 = +0/−10/−20/−30. Shock-Aufschlag: Die Tabelle „Fear“ im Kompendium sagt „+10 je Misserfolgsgrad **nach dem ersten**“, der neue Trait-Text „+10 je Misserfolgsgrad“. Das System folgt der Tabelle (bestehende, getestete Regel). Entscheidung nötig, falls der Trait-Text gelten soll (`fearTableBonus` in `rules/probe-offers.mjs`, eine Zeile). |
| Jaded 128 | **korrigiert** (Dialogtext) | `JADED_TEXT` nannte nur Leichen/Blutvergießen. Jetzt: banale Schrecken einschließlich als banal einzuordnender Xenos-Schrecken, keine generelle Xenos-Ausnahme, die Spielerin sagt, der SL entscheidet (Dialog unverändert). |
| Soul Bound 138 | bereits korrekt | Extra-W10 ersetzt genau eine der beiden Stellen, kein Neuwurf, nur bei Perils (`warp-manager.mjs`), nicht bei Psychic Phenomena. |
| Unnatural Characteristic 139 | bereits korrekt | Bonus +X, halbes X aufgerundet als zusätzliche EG nur bei Erfolg (`rules/tactical/degrees.mjs`). |
| Touched by the Fates 139 | bereits korrekt (Umfang begrenzt) | Fate-Maximum aus dem Trait (`rule-gaps.mjs`, `acolyte.mjs`); Verbrennen von Fate bleibt SL-Entscheidung. Righteous Fury nur Text. |
| Daemonic 135 | bereits korrekt | Nur der zusätzliche X-Bonus entfällt gegen Force, Psi, Heilig und Daemonic-Angreifer, der normale TB bleibt (`daemonicToughness`); Force wird am Waffentyp erkannt, unabhängig vom Schadenstyp (Energy). |
| Natural Weapons 137 / Deadly 135 | bereits korrekt · Rest offen | Keine Parade (`rules/opposed-melee.mjs`), Primitive (7), bei Deadly und Unarmed Specialist ohne (`rules/unarmed.mjs`). Die Immunität gegen Power Field (Zerstörung) ist nicht automatisiert. |
| Reinforced 164 / Power Field 148 | **korrigiert** (Notiz) · Automatik offen | Die Zerstörung einer Waffe durch einen Power-Field-Parry ist im System nicht automatisiert (keine Probe, daher keine 40/41-Grenze im Code). Die Notiz der Modifikation nennt jetzt ausdrücklich die **Nahkampf**waffe und 41+, und „+1 Schaden“ für zweckentfremdete Fernkampfwaffen. Gewicht +20 % unverändert. |
| Mono 163 | **korrigiert** | Früher: PEN +2 und „kein Primitive“ **immer**, die Einschränkung war nur ein Hinweis. Jetzt beides nur, solange **kein Power Field** wirkt (`when: lacksSpecial: Power Field`, `rules/weapon-mod-model.mjs`); wird bei jedem Angriff aus der Lage berechnet, nichts wird gespeichert, kein doppelter Bonus, Schadenstyp spielt keine Rolle. |
| Suspensors 164 | **korrigiert** | Die Effektdatei hatte nur den Hinweis zum Abstützen. Jetzt zusätzlich Gewicht ×0,5. Das Abstützen bleibt in `rules/bracing.mjs` (aktive Suspensors). Die MRG-Variante „Suspensor (Support)“ ist ein eigener Eintrag und unverändert. |
| Quick Draw 131 | bereits korrekt | Frei für Pistol, Basic, einhändige Nahkampfwaffen; nicht Heavy oder zweihändig; Holstern bleibt Halbaktion (`rules/hud-handling.mjs`). |
| Superior Chirurgeon 131 | bereits korrekt | +20 Medicae, Erste Hilfe bei Heavy ohne Malus, bei Critical −10 (`rules/rule-gaps.mjs`, `healing-manager.mjs`). |
| Frenzy 127 | bereits korrekt | Vorbereitungsrunde, +10/−20 (Minimum 1), kumulativ, Austritt per WP; Frenzon als Sonderfall (`activateFrenzy`/`dropFrenzy`). |
| Two-Weapon Wielder 132 | bereits korrekt | Zwei Einhandwaffen, −20 je Angriff (Ambidextrous −10), gemischt beide Spezialisierungen, eine Buchung (`rules/combat-talents.mjs`). |
| Fluid Action 163 | **korrigiert** | Der zusätzliche EG wurde auf die **Grade des gesamten Angriffs** (`rollData.dos`, `ruleDos`) addiert und wirkte damit über die Trefferzahl hinaus (z. B. auf vergleichende Proben). Jetzt zählt er nur für die Trefferzahl (`rules/burst-hits.mjs`, `rolls/action-data.mjs`), nur bei erfolgreichem Semi-Auto-Burst, mit Hinweis im Ergebnis. |
| Compact 162 | bereits korrekt · Rundung offen | Schaden −1, kein PEN-Abzug, Reichweite ⌊½⌋, Magazin ⌈½⌉, Gewicht ½, Auffinden −20, gewaltsamer Ausbau nur als Hinweis. Das Buch nennt keine Rundungsrichtung: Magazin bleibt aufgerundet (offene Entscheidung, in der Datei markiert). |

## Status der P2-Gruppen

| Gruppe | Status | Befund |
|---|---|---|
| Bewegung 134, 136–138 | **korrigiert** | Größe wird zuerst angewendet, Minimum 1 (vorher konnte die Bewegung ≤ 0 werden). Quadruped verdoppelte nur den Beweglichkeitsbonus und rechnete die Größe danach; jetzt (AB + Größe) × 2 und +2 m je **vollständigem** Beinpaar über vier (vorher pauschal +2 ab fünf Beinen). Crawler halbiert aufgerundet nach der Größe. `rules/size.mjs`, `documents/base-actor.mjs`, Tests. Flyer/Hoverer (X) und Amorphous-Größenwechsel: keine Automatik (offen). |
| Brutal Charge, Baneful, Mind Lock, Multiple Arms | bereits korrekt | Brutal Charge je Treffer im Charge-Zug (`rules/trait-damage.mjs`); Baneful −10 im Radius (`rules/test-offers.mjs`); Mind Lock Routine (+20) Intelligence (`rules/mind-lock.mjs`, GM entscheidet über Anweisung/Befehlsgeber); Multiple Arms +10 Athletics (Effekt), die Talentanforderung bleibt (nicht automatisiert aufgehoben). |
| Schutzregeln 136–139 | **korrigiert** | Machine und Natural Armour stapeln nicht (höherer Wert). Fehler: das Mutations-Trait hieß „Natural **Armour**“, der Abzug las nur „Natural **Armor**“ – die Mutation „Bestial Hide“ gab **keine** Rüstung. Jetzt beide Schreibweisen (`rules/trait-armour.mjs`). Incorporeal (+30 Stealth), Stuff of Nightmares, Warp Weapons wie im Text. Für Machine wurde keine Feuerimmunität abgeleitet. |
| Backpack Ammo Supply, Auxiliary Grenade Launcher, Deactivated Safety | **korrigiert** (Daten) | Clip ×5 bestand. Hinweis zu Klemmer (ein Standardmagazin) und fünf Minuten Nachladen ergänzt; Aux Launcher jetzt **+2,5 kg** im Gewicht (neue Operation `add weight`); Deactivated Safety mit neuem Text. Das Verbot des Nachladens im Kampf ist ein Hinweis, keine Sperre. |
| Fire Selector, Expanded Magazine, Modified Stock | bereits korrekt | Expanded ⌈½⌉ Zuwachs; Modified Stock +2/+4 bei Aim 10/20 und addierbar mit anderen Aim-Effekten; Fire Selector bleibt Hinweis (drei Sorten, Wahl am Zugbeginn nicht automatisiert). |
| Zielvorrichtungen 164–165 | **korrigiert** | Die Regel „nur eine Zielvorrichtung, Omni-Scope eingeschlossen“ wurde beim Einbau **nicht** geprüft. Jetzt lehnt `canInstall` eine zweite Zielvorrichtung ab (`rules/weapon-mod-install.mjs`); bereits eingebaute bleiben. Sacred Inscriptions: +10 insgesamt als Hinweis (Pinning nicht automatisiert). Targeter auf den **finalen** Malus (`reducePenalty`). |
| Quick-Release vs. Rapid Reload | Rapid Reload korrekt · Quick-Release offen | Rapid Reload halbiert abgerundet bis Free (getestet). Quick-Release („eine halbe Aktion weniger, mindestens eine halbe“) ist nur Hinweis, nicht automatisiert. |
| Tox Dispenser | bereits korrekt | 10 Anwendungen, Toxic (2) nur aktiv, Aktivierung ohne gebuchte Aktion (frei); „eine Runde“ wird von Hand beendet (Hinweis), Nachfüllen ohne Requisition nur als Text. |
| Inhaler/Injector 176, Desoleum 172 | **korrigiert** | Der Inhaler nahm beliebig viele Drogen: jetzt **eine** Dosis; nach der Benutzung ist sie weg; Laden/Herausnehmen/Benutzen gegen Doppelklick gesichert. Desoleum: +1 Fatigue sofort, einmalige Ziffernumkehr (Knopf), 1W10 Runden. `combat/drug-use.mjs`, Tests. |

## Was offen bleibt oder zu entscheiden ist

1. **Fear/Shock:** Trait-Text („+10 je Misserfolgsgrad“) gegen Tabellentext („nach dem ersten“). System folgt der Tabelle.
2. **Compact:** Rundung des Magazins (aufgerundet angenommen).
3. **Nicht automatisiert, nur Text/Hinweis:** Toxic (Trait), Bestial, Sonar Sense, Displacer-Streuung, Power-Field-Zerstörung und -Immunität, Reinforced-40/41-Probe, Quick-Release, Fire-Selector-Auswahl, Sacred Inscriptions, Flyer/Hoverer (X), Amorphous.
4. **Unarmed Specialist:** „zählt als bewaffnet“ wird von der Bewaffnungsabfrage (`targetArmedState`) nicht ausgewertet (der Aufrufer entscheidet; bestehende Regel, unverändert).
5. **Iron Resolve** (Enemies Beyond, Vorzeichen) bleibt offen bis zum Buchbeleg.
6. Live-Prüfung in Foundry: Angriffsdialog mit Mono (Power Field an/aus), Fluid Action (Trefferzahl), Suspensors/Aux Launcher (Gewicht), Einbau zweier Zielvorrichtungen, Mutation „Bestial Hide“ (Rüstung), Quadruped-Bewegung mit Größe ≠ 4, Inhaler mit zwei Drogen; vorhandene Actor-Kopien (Gewicht, Mono, Suspensors ändern sich durch die Daten) und neue Importe getrennt ansehen.
