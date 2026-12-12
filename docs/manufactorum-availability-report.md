# Verfügbarkeit der handelbaren Kompendiumsgegenstände (nach der Konvertierung)

Erzeugt mit `node scripts/market-availability-report.mjs`. Konvertierung: DH2-Verfügbarkeit → vier Marktstufen (Hausregel, `rules/market/availability.mjs`).
Handelbare Typen: weapon, armour, ammunition, consumable, drug, tool, cybernetic, weaponModification, gear, forceField. Nicht enthalten: Talente, Merkmale, Psikräfte, Angriffsspezialitäten, Aptitudes, Tabellen.

## Alle handelbaren Gegenstände

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 80 | 21.2 % |
| Knapp | 59 | 15.6 % |
| Selten | 166 | 44.0 % |
| Exotisch | 70 | 18.6 % |
| Nicht zuordenbar | 2 | 0.5 % |
| **Gesamt** | **377** | |

## Nur Gegenstände mit Preis in `item-prices.yml` (also tatsächlich kaufbar): 375 von 377

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 80 | 21.3 % |
| Knapp | 59 | 15.7 % |
| Selten | 166 | 44.3 % |
| Exotisch | 70 | 18.7 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **375** | |

## Nach Kompendium

### ammo

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 14 | 16.5 % |
| Knapp | 15 | 17.6 % |
| Selten | 40 | 47.1 % |
| Exotisch | 16 | 18.8 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **85** | |

### armour

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 6 | 16.7 % |
| Knapp | 5 | 13.9 % |
| Selten | 15 | 41.7 % |
| Exotisch | 10 | 27.8 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **36** | |

### consumables

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 6 | 46.2 % |
| Knapp | 2 | 15.4 % |
| Selten | 5 | 38.5 % |
| Exotisch | 0 | 0.0 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **13** | |

### cybernetics

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 0 | 0.0 % |
| Knapp | 4 | 14.8 % |
| Selten | 22 | 81.5 % |
| Exotisch | 1 | 3.7 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **27** | |

### tools

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 19 | 44.2 % |
| Knapp | 8 | 18.6 % |
| Selten | 12 | 27.9 % |
| Exotisch | 4 | 9.3 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **43** | |

### weapon-mods

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 6 | 18.8 % |
| Knapp | 8 | 25.0 % |
| Selten | 16 | 50.0 % |
| Exotisch | 2 | 6.3 % |
| Nicht zuordenbar | 0 | 0.0 % |
| **Gesamt** | **32** | |

### weapons

| Verfügbarkeit | Anzahl | Prozentanteil |
|---|---:|---:|
| Verbreitet | 29 | 20.6 % |
| Knapp | 17 | 12.1 % |
| Selten | 56 | 39.7 % |
| Exotisch | 37 | 26.2 % |
| Nicht zuordenbar | 2 | 1.4 % |
| **Gesamt** | **141** | |

## Handels-Tags (automatische Zuordnung, nur kaufbare Gegenstände)

Hausregel-Konvention; ein Item-Flag `flags.dark-heresy-2nd.market.tags` überschreibt die Automatik.

- massProducedGoods: 85
- tools: 43
- technology: 32
- augmentation: 27
- highTechnology: 27
- medicine: 14
- consumables: 13
- simpleTools: 13
- electronics: 12
- forbiddenTechnology: 9
- clothing: 8
- survival: 7
- stationery: 5
- religious: 5
- food: 4
- luxury: 3
- diagnostics: 3
- industrialEquipment: 3
- scientificInstruments: 2
- devotionalItems: 2
- respiratoryProtection: 2
- informationSystems: 1
- dataSlates: 1

Ohne jedes Tag: 143 von 375 (z. B. Armoured Bodyglove, Feudal World Plate, Heavy Leathers, Obsidian Plate, Carapace Chestplate, Carapace Gauntlets)

## Nicht zuordenbar (Erwerb gesperrt)

- weapons: Improvised (Verfügbarkeit „“)
- weapons: Unarmed (Verfügbarkeit „“)

## Ohne Preis (nicht kaufbar): 2

- weapons: Improvised
- weapons: Unarmed
