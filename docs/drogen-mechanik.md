# Drogenmechanik (DH2 Grundregelwerk S. 172–176, MRG S. 36–37)

Stand: umgesetzt und automatisch getestet, **noch nicht in Foundry geprüft**. Die manuelle Checkliste steht unten.

## Was das System tut

**Einnahme** (Gear-Reiter, Knopf „Benutzen“):
- Jeder Gegenstand wird über eine stabile `drugId` einer Droge zugeordnet. Die Core- und die MRG-Fassung derselben Droge haben dieselbe `drugId`, die Dosen zählen gemeinsam. Die Zuordnung läuft über den Namen (`De-Tox`, `De-tox (MRG)`, `Stimm`, `Stimm (MRG)` …) oder über das Item-Flag `drugId` (Überschreibung). Es werden keine Kompendiumseinträge gelöscht oder verändert, Preise und Herkunft bleiben.
- Ein Inhaler/Injektor hält **eine** Dosis (Core S. 176): ein zweites Laden in denselben Inhaler wird abgelehnt; nach der Benutzung ist die geladene Dosis weg, der Rest des Stapels ist nicht geladen. Laden, Herausnehmen und Benutzen sind gegen Doppelklick gesichert.
- Aktion: geladener Inhaler/Injektor = halbe Aktion, Einnahme von Hand = volle Aktion, Injektion (Stimm, Adrenaline Shot, Hyper-coagulant, Meta-regulant) ohne geladenen Inhaler/Injektor = nicht möglich. Außerhalb eines laufenden Kampfes wird keine Aktion gebucht. Die Aktion wird vor dem Verbrauch gebucht; lehnt die Aktionsbuchung ab, bleibt die Dosis erhalten.
- Vorab wird im Bestätigungsdialog angezeigt: Aktion, Dosis-Nummer, Zähigkeitsprobe mit Zielwert, Sperre und der Modifikator der späteren Suchtprobe.

**Übermäßiger Konsum** (GRW S. 173): Dosis 1 in 24 h automatisch; ab Dosis 2 Zähigkeitsprobe mit +10 und −10 je weiterer Dosis (Recaf −20 je weiterer Dosis, Modifikatorbegrenzung ±60). Misserfolg: Dosis verbraucht, keine Wirkung, die Droge wirkt 24 Stunden nicht (auch weitere Dosen sind dann verschwendet und werden ohne Probe protokolliert). Reine Genussmittel (Amasec, Lho-Sticks, Tranq) haben keine Probe.

**Abhängigkeit**: Suchtdrogen sind Frenzon, Obscura, Slaught, Spook, Stimm. Nach Ablauf der Wirkung: Willenskraftprobe +20, −5 je Dosis derselben Droge in den letzten sieben Tagen. Misserfolg = Abhängigkeit (pro Droge gespeichert, unabhängig vom Inventar). Entzugserscheinung: 1 Fatigue, wenn innerhalb von zwölf Stunden nach der letzten wirksamen Dosis keine weitere kommt (einmal je letzter Dosis, keine automatische Wiederholung). Entzugsversuch: einmal pro 24 Stunden, Willenskraft −30 **und** Zähigkeit −30, beide müssen gelingen (Knopf „Entzugsversuch“ im Panel).

**Wirkungen** (alle als Effekt mit Flag `drug`, ohne Änderung der Grundwerte; das Charakterblatt liest sie beim Berechnen):

| Droge | Sofort | Wirkung | Dauer | Ablauf |
|---|---|---|---|---|
| Amasec, Lho-Sticks, Tranq | – | nur Rollenspiel | – | – |
| Desoleum Fungus | +1 Fatigue | einmalige Umkehr der Ziffern eines W100 (Knopf, Ergebnis wird eingegeben) | 1W10 Runden | – |
| Recaf | −1 Fatigue | – | sofort | – |
| De-Tox | beendet alle Drogenwirkungen (ohne Nachwirkung und Suchtprobe), dann Benommen für max(0, 1W10 − ZB) Runden | – | sofort | – |
| Frenzon | – | Blutrausch sofort aktiv (bestehender Frenzy-Mechanismus, keine Vorbereitung, Talent nicht nötig) | 1W10 Minuten | Blutrausch endet ohne Probe; Suchtprobe |
| Obscura | – | Hinweis | 1W5 Stunden | Depression 1W10 Stunden (endet durch neue Dosis); Suchtprobe |
| Slaught | – | Beweglichkeitsbonus und Wahrnehmungsbonus +3 (nur Bonus, Charakteristik bleibt) | 2W10 Minuten | Zähigkeit +0, bei Misserfolg 1W5 Stunden −20 auf Beweglichkeits-/Wahrnehmungsproben; Suchtprobe |
| Spook | Willenskraft +0 | Nicht-Psyker: Psi-Wert 1, Kraft aus Tabelle 5-16 (SL); Psyker: Psi-Wert +1, +25 auf Psychic Phenomena (Hinweis) | 1W5 Stunden / 1 Stunde | bei Misserfolg 1W5 bzw. 1 Insanity; Suchtprobe |
| Stimm | – | Abzüge durch Fatigue ignoriert, nicht benommen werden | 3W10 Runden | +1 Fatigue, 1 Stunde −20 auf Stärke-/Zähigkeits-/Beweglichkeitsproben; Suchtprobe |
| Adrenaline Shot (MRG) | beendet Benommen | Abzüge durch Fatigue ignoriert | 1 Stunde | – |
| Hyper-coagulant (MRG) | beendet Blutung | – | 3 Stunden | Blutung kehrt zurück |
| Meta-regulant (MRG) | – | −20 auf Zähigkeitsproben des Patienten; +20 Medicae am Patienten von Hand | 1 Stunde | – |

**Zeit**: Foundry-Weltzeit. Runden-Effekte laufen in Kampfrunden des Kampfes, in dem sie genommen wurden (Ablauf beim Rundenwechsel), sonst auf der Uhr (6 s je Runde). Endet der Kampf, werden die übrigen Runden in Uhrzeit umgerechnet. Die Auswertung macht nur die aktive GM-Instanz, nacheinander, auch nach Neuladen und Zeitsprüngen (beim Start, bei Weltzeit-Änderung, Rundenwechsel, Kampfende). Jeder Effekt wird vor seinen Folgen beansprucht (`processed`), dadurch keine Doppelauslösung. Eine neue Dosis derselben Droge ersetzt den laufenden Effekt, sie stapelt nicht.

**Endgründe** (eindeutig getrennt): `expired` (Nachwirkung und Suchtprobe), `purged` (De-Tox: nichts folgt), `refreshed` (neue Dosis), `cancelled` (z. B. Depression durch neue Dosis). Nur `expired` startet etwas, es gibt keine Effektketten.

**Daten**: ein Actor-Flag `drugState` (Dosenprotokoll der letzten sieben Tage, Sperren, Abhängigkeiten). Alte Dosen und abgelaufene Sperren werden beim Einnehmen und beim Uhr-Lauf bereinigt.

## Hausregeln (Dark Maledictum)
- MRG-Umrechnung: 1 SL = 10 Punkte; Fortitude = Zähigkeitsprobe; „Fatigued“ = DH2-Fatigue. Die Medicae-Probe +40 des MRG entfällt.
- Hyper-coagulant: Blutung kehrt nach exakt drei Stunden zurück.
- Volle Aktion für Einnahme von Hand; Injektion nur mit Inhaler/Injektor.
- Die Konflikte Core/MRG bei De-Tox und Stimm sind zugunsten der DH2-Mechanik aufgelöst.

## Bekannte Einschränkungen
- **Stimm:** Die Unterdrückung von Abzügen durch Schaden und kritischen Schaden ist nicht automatisiert (das System rechnet diese Abzüge nicht auf Charakteristiken); ignoriert werden die Fatigue-Abzüge, und Benommen wird verhindert.
- **Spook:** Tabelle 5-16 liegt nicht im Kompendium; die Kraft wird vom SL bestimmt. Psychic-Phenomena-Zuschlag nur als Hinweis.
- **Desoleum Fungus:** Der Würfelworkflow wird nicht verändert; die Umkehr ist ein Knopf, der das gewürfelte Ergebnis entgegennimmt und das umgekehrte anzeigt.
- **Meta-regulant:** +20 Medicae am Patienten von Hand. **Obscura:** die Wirkung im Kampf (Halluzinogen-Granate) von Hand. **Poisoned** existiert im System nicht (De-Tox zeigt nur den Hinweis).
- Drogen wirken nur auf den Nutzer, nicht auf einen anderen Empfänger.
- Ein aufgebrauchter Stapel wird (als Verbrauch) gelöscht. Die Kompendiumseinträge bleiben unverändert (auch die doppelten MRG-Fassungen; sie zählen über die `drugId` mit).
- Die Nachwirkung eines Effekts, der am selben Tag abläuft, an dem der Charakter als Token-Actor ohne Verknüpfung unter einer anderen Szene liegt, wird nur für Szenen gefunden, die Foundry geladen hat.

## Manuelle Foundry-Checkliste
1. Charakter mit Inhaler/Injektor und je einer Dosis Stimm, Slaught, Recaf, De-Tox, Adrenaline Shot anlegen.
2. Stimm ohne Laden benutzen: Warnung „nur injizierbar“, Dosis bleibt.
3. Stimm laden (Fläschchen), im Kampf benutzen: halbe Aktion gebucht, Dialog zeigt die Suchtprobe, Effekt im Panel „Aktive Substanzen“ mit Restrunden.
4. Charakter beim Stimm-Effekt betäuben (Zustand Benommen hinzufügen): wird abgelehnt.
5. Fatigue 3 setzen: während Stimm gelten die Abzüge nicht, danach wieder.
6. Runden weiterschalten bis zum Ablauf: Chatkarte, +1 Fatigue, Effekt „Stimm-Absturz“ (−20 auf S/Z/B-Proben), Willenskraftprobe.
7. Bei Misserfolg: Abhängigkeit im Panel; Weltzeit um 12 Stunden vorstellen: genau 1 Fatigue, nicht wiederholt.
8. Entzugsversuch: zwei Proben; zweiter Versuch am selben Tag gesperrt; nach 24 Stunden wieder möglich.
9. Slaught: Beweglichkeits- und Wahrnehmungsbonus +3 auf dem Blatt (Wert bleibt); nach Ablauf Zähigkeitsprobe.
10. Recaf dreimal an einem Tag: Probe mit −10, −30; Misserfolg sperrt 24 Stunden.
11. De-Tox bei laufendem Stimm: Stimm endet ohne Absturz, Benommen für 1W10 − ZB Runden.
12. Weltzeit um 8 Tage vorstellen: Dosenprotokoll leer, Abhängigkeit bleibt.
13. Seite neu laden mitten im Effekt: Restdauer stimmt, nichts doppelt.
14. Mit zwei GM-/Spieler-Clients: Ablauf nur einmal (eine Chatkarte, ein Absturz).
