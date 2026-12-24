# Claude-Auftrag für Dark Maledictum – Schwer (X)

Implementiere die Hausregel auf einem eigenen Branch `claude/heavy-trait-logic` auf Basis des Daten-Commits von `codex/heavy-trait-data`. Keine Kompendien neu klassifizieren. Bestehende Mechaniken wiederverwenden. Implementierung und Tests selbstständig abschließen, keine automatischen Merges.

## Datenvertrag

- Waffen und Rüstungen verwenden `system.heavy` als ganzzahligen Mindest-SB. Fehlend oder 0 bedeutet keine Anforderung. Die bisherigen YAML-Quellen mit `data` werden von gulp in `system` überführt.
- Bei Rüstungen ersetzt `system.heavyUnpowered` den Grundwert nur bei explizit abgeschalteter oder leerer Energieversorgung. Bei aktivem oder unbekanntem Zustand gilt der Grundwert. Vorhandene Stromverwaltung verwenden, andernfalls einen persistenten Schalter anbieten. Keine Abschaltung beim bloßen Ablegen.
- Beide Werte im Datenmodell zulassen, beim Bearbeiten, Importieren, Kaufen und Übertragen erhalten. Niemals aus Waffenklasse Heavy, Name, Gewicht oder MRG-Quelltext ableiten.
- Für bestehende Welt- und Charakteritems eine idempotente Aktualisierung mit Vorschau per eindeutiger Kompendiumsherkunft anbieten. Manuelle Werte einschließlich expliziter 0 schützen. Vor Schema-Defaults auf tatsächlich gespeicherte Werte prüfen. Unklare Zuordnungen melden und überspringen.

## Regel

Vergleiche den aktuellen effektiven SB mit X. Natürlichen Bonus, Unnatural Strength, aktive Kräfte wie Iron Arm, Implantate, Ausrüstung und temporäre Änderungen über die bestehende SB-Berechnung genau einmal berücksichtigen. Keine reinen Stärketest-Boni. Bei SB >= X kein Malus. Ausrüsten und Kaufen bleiben möglich.

- Getragene Rüstung unter Mindest-SB gibt einmal −20 auf alle Agility-basierten Proben inklusive Dodge. Nur den höchsten aktiven Wert verwenden. Max Agility und Überlastung bleiben eigenständig.
- Nahkampf unter Mindest-SB gibt −20 auf WS-Proben mit dieser Waffe, einschließlich Parade. Fernkampf gibt −20 auf BS-Proben mit dieser Waffe. Keine Auswirkungen auf die Zweitwaffe, Schaden oder Rüstungspunkte.
- Brace, aktive Suspensors oder Bulging Biceps ignorieren Schwer bei Fernkampfwaffen. Bestehende Regeln zur Waffenklasse Heavy separat beachten. Bei gleichzeitigem −30 wegen fehlender Abstützung nur −30 statt −50. Fehlendes Waffentraining bleibt kumulativ.
- Bei Änderungen von SB, Effekten, Ausrüstung, Abstützung und Stromversorgung sofort aktualisieren und vor jeder Probe neu prüfen. Keine dauerhaften Abzüge auf Basiswerte schreiben.

## Oberfläche und Prüfung

Zeige Schwer (X), effektiven SB/X, Malus oder Ausnahmegrund im Item- und Charakterblatt, Manofactorum, Inventar, Würfeldialog und über die vorhandene Argon-Schnittstelle. DE/EN lokalisieren. Ohne ausgewählten Käufer nur Anforderung anzeigen. Falls Änderungen im separaten Argon-Repo nötig sind, Schnittstelle und offene Punkte benennen.

Teste Grenzwerte X−1/X/X+1, mehrere Rüstungsteile, Wegfall von Iron Arm, Stromwechsel, Waffenwechsel, Parade, Dodge, Ausnahmefälle, Modifikatorstapelung, fehlende Felder und wiederholte Migration. Pack-Build und vollständige Testsuite ausführen. Berichte über Tests, offene Punkte und Branch. Keine Änderungen an Preisen oder Marktchancen.

## Datenübersicht

Hausregelwerte. Die MRG-Importmetadaten bleiben unverändert. Multi-melta und Autocannon (MRG) erhalten gemäß DM-Definition 5 statt 4. Die übrigen MRG-Werte folgen dem gespeicherten Heavy-Merkmal. Bei zusätzlichen Grundbestandseinträgen sind die Werte redaktionelle Zuordnungen für DM.

| Quelle | Gegenstand | Feld | SB |
|---|---|---|---:|
| weapons/weapons.yml | Godwyn-Deaz Heavy Bolter | heavy | 4 |
| weapons/weapons.yml | Heavy Bolter | heavy | 4 |
| weapons/weapons.yml | Psycannon | heavy | 4 |
| weapons/weapons.yml | Chainaxe | heavy | 3 |
| weapons/weapons.yml | Eviscerator | heavy | 4 |
| weapons/weapons.yml | Integration Cannon | heavy | 5 |
| weapons/weapons.yml | Silverseine Launcher | heavy | 4 |
| weapons/weapons.yml | Cerberus Heavy Flamer | heavy | 4 |
| weapons/weapons.yml | Heavy Flamer | heavy | 4 |
| weapons/weapons.yml | Force Staff | heavy | 3 |
| weapons/weapons.yml | Missile Launcher | heavy | 4 |
| weapons/weapons.yml | Castigator Heavy Crossbow | heavy | 3 |
| weapons/weapons.yml | Drakes Claw | heavy | 3 |
| weapons/weapons.yml | Flail of Chastisement | heavy | 3 |
| weapons/weapons.yml | Great Weapon | heavy | 3 |
| weapons/weapons.yml | Longflame | heavy | 3 |
| weapons/weapons.yml | Spear | heavy | 3 |
| weapons/weapons.yml | Staff | heavy | 3 |
| weapons/weapons.yml | Warhammer | heavy | 3 |
| weapons/weapons.yml | Omnissian Axe | heavy | 4 |
| weapons/weapons.yml | Power Axe | heavy | 4 |
| weapons/weapons.yml | Power Fist | heavy | 4 |
| weapons/weapons.yml | Thunder Hammer | heavy | 5 |
| weapons/weapons.yml | Autocannon | heavy | 5 |
| weapons/weapons.yml | Hand Cannon | heavy | 4 |
| weapons/weapons.yml | Heavy Stubber | heavy | 4 |
| armour/armour.yml | Feudal World Plate | heavy | 3 |
| armour/armour.yml | Obsidian Plate | heavy | 4 |
| armour/armour.yml | Carapace Chestplate | heavy | 4 |
| armour/armour.yml | Enforcer Light Carapace | heavy | 3 |
| armour/armour.yml | Militarum Tempestus Carapace | heavy | 4 |
| armour/armour.yml | Adepta Sororitas Power Armour | heavyUnpowered | 5 |
| armour/armour.yml | Heavy Power Armour | heavyUnpowered | 5 |
| armour/armour.yml | Light Power Armour | heavyUnpowered | 5 |
| armour/armour.yml | Praetor Armour | heavyUnpowered | 5 |
| weapons/mrg.yml | Viridan Mk II Chain Halberd | heavy | 4 |
| weapons/mrg.yml | Heavy Rock Cutter | heavy | 4 |
| weapons/mrg.yml | Heavy Rock Drill | heavy | 4 |
| weapons/mrg.yml | Heavy Rock Saw | heavy | 4 |
| weapons/mrg.yml | Servo Claw | heavy | 4 |
| weapons/mrg.yml | Compliance Pattern Power Maul | heavy | 4 |
| weapons/mrg.yml | Mining Laser | heavy | 5 |
| weapons/mrg.yml | Multi-melta | heavy | 5 |
| weapons/mrg.yml | RX-9 Rivet Gun | heavy | 3 |
| weapons/mrg.yml | RX-9 ‘Forgestamp’ Pattern Rivet Gun | heavy | 4 |
| weapons/mrg.yml | Deluge Fluid Cannon | heavy | 4 |
| weapons/mrg.yml | Seismic Cannon | heavy | 5 |
| weapons/mrg.yml | Lascutter (MRG) | heavy | 4 |
| weapons/mrg.yml | Autocannon (MRG) | heavy | 5 |
| armour/mrg.yml | Macharian Honour Guard Armour | heavy | 4 |
| armour/mrg.yml | Void Armour | heavy | 4 |
| armour/mrg.yml | Heavy Protection Suit | heavy | 4 |
