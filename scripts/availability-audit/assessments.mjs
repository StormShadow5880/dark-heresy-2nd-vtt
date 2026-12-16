/**
 * Availability audit (Phase 1): the individual judgements, written by hand after reading every item and comparing it inside its category.
 * Everything not listed here keeps its stored value ("Beibehalten"): the stored DH2 value is the primary reference (order, chapter 3).
 * Keys are `pack:name`. Nothing in this file is applied to the compendia; it only feeds the audit export.
 *
 * `to`     proposed availability (English name of the eleven-stage scale); omitted = keep the stored value
 * `status` hint (value kept, remark for the GM) | review (real data problem) | gmExclusive | nonTradable   (unchanged and error are derived by the build)
 * `conf`   high | medium | low
 * `why`    the individual reason (mandatory for every proposal)
 * `note`   observation for the column "Auffälligkeiten" (no change of the value)
 * `auth`   legal / faction restriction that should be modelled as an authorisation, not as availability (chapter 3, "Wichtige Abgrenzungen")
 */
export const ASSESSMENTS = {
    // ---------------------------------------------------------------------------------------------------- not regularly tradable
    'weapons:Improvised': { status: 'nonTradable', conf: 'high', note: 'Kein Preis (0) und keine Verfügbarkeit: bewusst nicht handelbar. Falls jemals handelbar, wäre Ubiquitous die richtige Stufe.' },
    'weapons:Unarmed': { status: 'nonTradable', conf: 'high', note: 'Kein Preis (0) und keine Verfügbarkeit: bewusst nicht handelbar (waffenloser Angriff).' },

    // ---------------------------------------------------------------------------------------------------- kept; hints for the GM (price/faction/law are NO reason to change a value)
    'ammo:Amputator Shells': { status: 'hint', conf: 'low', note: 'Preis 60 Solar bei Extremely Rare: Preis und Seltenheit passen im Kategorievergleich (Munition) nicht zusammen. Wert unverändert vorgeschlagen.' },
    'ammo:Tempest Bolt Shells': { status: 'hint', conf: 'low', note: 'Near Unique als Massenmunition (800 Solar) – andere Spezial-Boltmunition ist Rare bis Very Rare.' },
    'weapons:Axe of Retribution': { status: 'gmExclusive', conf: 'medium', note: 'Near Unique bei 500 Solar: Preis passt nicht (vermutlich Relikt-/Einzelstück). Als narrativer Gegenstand SL-exklusiv behandeln; Preis prüfen.' },
    'weapons:Graviton Grenade': { status: 'hint', conf: 'low', note: 'Near Unique als Granate (1000 Solar), die Graviton Gun (15000 Solar) ist nur Extremely Rare: Zubehör/Verbrauchsgut seltener als die Waffe selbst.' },
    'weapons:Rune Weapon (Sword)': { status: 'gmExclusive', conf: 'medium', note: 'Individuelle Runenwaffe (Near Unique, 10000 Solar): narrativer Einzelgegenstand.' },
    'weapons:Nemesis Daemon Hammer': { status: 'gmExclusive', conf: 'medium', note: 'Fraktionsgebundene Ordo-Malleus-Waffe.', auth: 'Ordo Malleus' },
    'weapons:Ordo Malleus Power Glaive': { status: 'gmExclusive', conf: 'medium', note: 'Fraktionsgebundene Ordo-Malleus-Waffe.', auth: 'Ordo Malleus' },
    'weapons:Santus Hammer': { status: 'gmExclusive', conf: 'medium', note: 'Benannte Relikt-Waffe (Near Unique).' },
    'weapons:Tempus Hammer': { status: 'gmExclusive', conf: 'medium', note: 'Benannte Relikt-Waffe (Near Unique).' },
    'weapons:Ebenus Hammer': { status: 'gmExclusive', conf: 'medium', note: 'Benannte Relikt-Waffe (Near Unique).' },
    'weapons:Animus Hammer': { status: 'gmExclusive', conf: 'medium', note: 'Benannte Relikt-Waffe (Near Unique).' },
    'weapons:Digi-Weapon': { status: 'gmExclusive', conf: 'medium', note: 'Verbotene Technologie, Einzelanfertigung (Near Unique).', auth: 'Verbotene Technologie' },
    'armour:Icon of the Just': { status: 'gmExclusive', conf: 'medium', note: 'Religiöses Kraftfeld, an die Ekklesiarchie gebunden.', auth: 'Ekklesiarchie' },
    'armour:Rosarius': { status: 'gmExclusive', conf: 'medium', note: 'Religiöses Kraftfeld, an die Ekklesiarchie gebunden.', auth: 'Ekklesiarchie' },
    'armour:Adepta Sororitas Power Armour': { status: 'gmExclusive', conf: 'medium', note: 'Fraktionsgebunden (Adepta Sororitas), Preis 1 Mio. Solar.', auth: 'Adepta Sororitas' },
    'armour:Praetor Armour': { status: 'gmExclusive', conf: 'medium', note: 'Fraktionsgebunden, Preis 1,5 Mio. Solar.', auth: 'Inquisition / Fraktion' },
    'armour:Power Field (Vehicle/Emplacement)': { status: 'gmExclusive', conf: 'medium', note: 'Fahrzeug-/Stellungsausrüstung, kein Personengegenstand (Near Unique).' },
    'cybernetics:Baleful Eye': { status: 'gmExclusive', conf: 'medium', note: 'Besonderes Augen-Implantat (Near Unique), narrativer Gegenstand.' },
    'armour:Militarum Tempestus Carapace': { status: 'hint', conf: 'medium', note: 'Fraktionsgebunden (Militarum Tempestus); Verfügbarkeit allgemein plausibel.', auth: 'Militarum Tempestus' },
    'armour:Enforcer Light Carapace': { status: 'hint', conf: 'medium', note: 'Fraktionsgebunden (Enforcer/Arbites); Verfügbarkeit allgemein plausibel.', auth: 'Arbites/Enforcer' },
    'armour:Imperial Guard Flak Armour': { status: 'hint', conf: 'medium', note: 'Fraktionsgebunden (Imperiale Armee); Verfügbarkeit allgemein plausibel.', auth: 'Imperiale Armee' },
    'weapon-mods:Custom Grip': { status: 'hint', conf: 'low', note: 'Preis 100 Solar bei Rare; vergleichbar einfaches Zubehör ist Average/Scarce. Wert unverändert vorgeschlagen (maßgefertigt?).' },
    'weapon-mods:Quick-Release': { status: 'hint', conf: 'low', note: 'Preis 100 Solar bei Rare; vergleichbar einfaches Zubehör ist Average/Scarce. Wert unverändert vorgeschlagen.' },
    'weapon-mods:Deactivated Safety Features': { status: 'hint', conf: 'medium', note: 'Preis 50 Solar bei Rare: Die Seltenheit ist rechtlicher Natur.', auth: 'Illegale Modifikation' },
    'weapon-mods:Fire Selector': { status: 'hint', conf: 'low', note: 'Preis 140 Solar bei Rare; vergleichbare mechanische Modifikationen sind Scarce/Average.' },
    'weapons:Photon Flash Grenade': { status: 'hint', conf: 'low', note: 'Rare bei 200 Solar, die Blind Grenade (gleicher Preis, gleiche Aufgabe) ist Scarce.' },
    'weapons:Stun Grenade': { status: 'hint', conf: 'low', note: 'Preis 200 Solar bei Common, die Frag Grenade kostet 50 Solar bei Common: Preis oder Stufe prüfen.' },
    'consumables:Tranq': { status: 'hint', conf: 'low', note: 'Abundant bei 30 Solar, das Gegenmittel De-Tox ist Rare bei 50 Solar: Verhältnis zwischen Medikamenten fragwürdig.' },
    'consumables:De-Tox': { status: 'hint', conf: 'low', note: 'Rare bei 50 Solar; Stimm (50 Solar) ist Average.' },
    'tools:Grapnel and Line': { status: 'hint', conf: 'low', note: 'Preis 550 Solar für Enterhaken mit Seil wirkt falsch (Preisstatus: Vorschlag); Common ist plausibel.' },
    'tools:Psy Focus': { status: 'hint', conf: 'low', note: 'Average, obwohl Psyker-Ausrüstung; ggf. Autorisierung statt Seltenheit.', auth: 'Psyker-Ausrüstung' },
    'tools:Excruciator Kit': { status: 'hint', conf: 'medium', note: 'Verhörausrüstung; rechtlich/fraktionsabhängig.', auth: 'Inquisition/Arbites' },
    'tools:Null Rod': { status: 'gmExclusive', conf: 'medium', note: 'Anti-Psyker-Gerät, Near Unique, Fraktion.', auth: 'Inquisition' },
    'tools:Stasis Cage.': { status: 'review', conf: 'high', note: 'Name endet auf einen Punkt („Stasis Cage.“): Datenfehler im Kompendium.' },
    'cybernetics:Cranial Armour': { status: 'hint', conf: 'low', note: 'Scarce, Subskin Armour (gleicher Preis 1200 Solar) ist Very Rare; Unterschied nicht aus der Funktion erklärbar.' },
    'consumables:Frenzon': { status: 'hint', conf: 'medium', note: 'Kampfdroge; rechtlich beschränkt.', auth: 'Verbotene Droge' },
    'consumables:Obscura': { status: 'hint', conf: 'medium', note: 'Verbotene Droge.', auth: 'Verbotene Droge' },
    'consumables:Spook': { status: 'hint', conf: 'medium', note: 'Verbotene Droge.', auth: 'Verbotene Droge' },
    'consumables:Slaught': { status: 'hint', conf: 'medium', note: 'Verbotene Droge.', auth: 'Verbotene Droge' },
};

/**
 * Phase 1b: the individual reassessments of Phase 1 are WITHDRAWN. They rested on price and comparison inside the data set, which is no reason
 * to change a printed value (the DH2 value has priority). Five were refuted by the books (see SOURCE_CHECKS); the others wait for a source check.
 * Kept only for transparency (sheet "Zurückgezogene Vorschläge"); they are NOT proposals.
 */
export const FORMER_IDEAS = {
    'weapons:Staff': { to: 'Ubiquitous', conf: 'medium', why: 'Ein Stab ist ein Stück bearbeitetes Holz oder Metall ohne jede industrielle Infrastruktur; das ist die Definition von Ubiquitous. Die Skala hat sonst keinen elementaren Alltagsgegenstand, der sie füllt.' },
    'weapons:Warhammer': { to: 'Common', conf: 'low', why: 'Einfache, rein mechanische Nahkampfwaffe für 25 Solar; vergleichbare Waffen derselben Gruppe (Sword, Spear, Shield) sind Common. Scarce ist im Kategorievergleich nicht erklärbar (Preis ist zudem nur ein Vorschlag).' },
    'weapons:Krak Grenade': { to: 'Scarce', conf: 'medium', why: 'Das Krak Missile (gleiche Wirkung, braucht zusätzlich einen Werfer) ist Scarce, die Handgranate dagegen Rare. Bei Frag ist es umgekehrt (Granate Common, Rakete Average). Die Handgranate sollte nicht seltener sein als die Rakete.' },
    'weapons:Thunder Hammer': { to: 'Extremely Rare', conf: 'low', why: 'Listenpreis 2,5 Mio. Solar bei Very Rare, während Nemesis Daemon Hammer und Power-Glaive (ähnliche Preisklasse) Near Unique/Extremely Rare sind. Der Preis allein begründet keine Seltenheit; hier kommt hinzu, dass es ein Relikt der Space Marines ist (Fraktion → Autorisierung).', auth: 'Space-Marine-Relikt: Fraktions-/SL-Autorisierung' },
    'armour:Imperial Robes': { to: 'Plentiful', conf: 'medium', why: 'Einfache Gewandung für 10 Solar, handwerklich herstellbar; entspricht dem Kriterium „einfaches Massenprodukt des imperialen Alltags“. Average passt zu Fachhändlerware, nicht zu Kleidung.' },
    'consumables:Lho-Sticks': { to: 'Abundant', conf: 'medium', why: 'Alltagsgenussmittel für 5 Solar, genauso billig und verbreitet wie Recaf (Abundant). Common wäre für eine massenhaft gehandelte Droge des Alltags zu schwer.' },
    'consumables:Ration Pack': { to: 'Abundant', conf: 'medium', why: 'Grundnahrungsmittel für 10 Solar, in jeder Siedlung und jedem Militärlager zu bekommen; bei Recaf (5 Solar) steht bereits Abundant.' },
    'consumables:Amasec': { to: 'Common', conf: 'low', why: 'Gängiges Getränk für 30 Solar, vom Preis her kaum teurer als Tranq (30 Solar, Abundant). Average (Fachhändlerware) ist für ein Getränk eher streng. Vorschlag: eine Stufe leichter.' },
    'tools:Combi-tool': { to: 'Average', conf: 'medium', why: 'Allzweck-Handwerkzeug für 300 Solar, technologisch einfach. Rare ist im Kategorievergleich (Lascutter Average, Magnoculars Average) nicht begründbar; Average = Fachhändlerware.' },
    'tools:Laud Hailer': { to: 'Average', conf: 'medium', why: 'Einfacher Megafon-Verstärker für 100 Solar; das Vox-caster (1000 Solar, Scarce) ist die technisch aufwendigere Variante. Eine Stufe leichter ist im Vergleich stimmig.' },
    'tools:Disguise Kit': { to: 'Scarce', conf: 'medium', why: 'Verkleidungsset für 100 Solar bei Very Rare: Preis und Aufwand sind gering, Auspex (1000 Solar) steht bei Scarce. Die Seltenheit entsteht eher aus Legalität (Infiltration) als aus der Herstellung.' },
    'tools:Multi Compass': { to: 'Rare', conf: 'low', why: 'Near Unique bei 400 Solar ist im Verhältnis von Preis, Funktion und Kategorie (Navigationsgerät) nicht erklärbar; kein „historisches Relikt“. Vorschlag Rare; Prüfung gegen das Regelbuch nötig.' },
    'tools:Stummer': { to: 'Scarce', conf: 'low', why: 'Spezial-Infiltrationsgerät für 1000 Solar bei Average; gleicher Preis wie Auspex und Vox-caster (beide Scarce). Average (Standardausrüstung) wirkt zu leicht.' },
    'tools:Combat Vest': { to: 'Average', conf: 'medium', why: 'Einfache Trageweste für 100 Solar ohne Schutzwirkung; Scarce ist im Vergleich (Flak Vest Average, Clip/Drop Harness Common) nicht begründbar.' },
    'weapon-mods:Pistol Grip': { to: 'Average', conf: 'medium', why: 'Mechanisches Zubehör für 50 Solar; vergleichbares einfaches Zubehör (Telescopic Sight 50 Solar, Tripod/Bipod 30 Solar) ist Average. Rare ist nicht erklärbar.' },
    'weapon-mods:Silencer': { to: 'Average', conf: 'medium', why: 'Plentiful ist zu leicht für ein Waffenzubehör, das Fachhandel voraussetzt (400 Solar). Die Beschränkung ist rechtlich, nicht technisch: besser als Autorisierung abbilden (siehe Spalte Auffälligkeiten).', auth: 'Schalldämpfer: rechtlich beschränkt (Autorisierung statt Seltenheit)' },
    'weapon-mods:Targeter': { to: 'Scarce', conf: 'medium', why: 'Dasselbe Gerät als eigenständiges Werkzeug (Hand-Held Targeter, 500 Solar) ist Scarce; der Aufsatz sollte nicht seltener sein als das Handgerät.' },
};

/**
 * Values checked against the printed books BY THE GM (user feedback after Phase 1). Claude had no rulebook available and has verified nothing itself.
 * `im: null` = the IM entry is still open. Pages: IM German core book p. 151 as named by the GM; the DH2 page was not given.
 */
export const SOURCE_CHECKS = {
    'tools:Combi-tool': { dh2: 'Rare', im: 'Selten' },
    'tools:Disguise Kit': { dh2: 'Very Rare', im: 'Exotisch' },
    'tools:Multi Compass': { dh2: 'Near Unique', im: 'Exotisch' },
    'tools:Stummer': { dh2: 'Average', im: 'Verbreitet' },
    'tools:Laud Hailer': { dh2: 'Scarce', im: null },
};
export const SOURCE_CHECK_META = { by: 'SL (Nutzer), Rückmeldung zu Phase 1', dh2Book: 'Dark Heresy 2 Core Rulebook (Seite nicht angegeben)', imBook: 'Imperium Maledictum Grundregelwerk (deutsch), S. 151' };

/** Duplicate / variant groups of the compendia (same thing under several entries) */
export const DUPLICATE_GROUPS = [
    { keys: ['tools:Glow-globe/stab light', 'tools:Glow-Globe', 'tools:Stablight'], note: 'Drei Einträge für dasselbe Leuchtmittel (Glow-globe, Stablight, Kombi-Eintrag). Gleiche Verfügbarkeit (Abundant) und gleicher Preis.' },
    { keys: ['weapons:Psyk-Out Grenade#1', 'weapons:Psyk-Out Grenade#2'], note: 'Zwei Einträge aus Enemies Within (PG 44 EI) und Enemies Beyond (PG 41 EB) mit gleichen Werten.' },
    { keys: ['weapons:Desoleum Power Blade#1', 'weapons:Desoleum Power Blade#2'], note: 'Vollständig doppelter Eintrag (gleiche Quelle PG 42 EO).' },
    { keys: ['weapons:Knife#1', 'weapons:Knife#2'], note: 'Absichtlich zwei Varianten (Nahkampf / Wurf), gleiche Werte.' },
];

/** Sub categories of the tools (the compendium has only the type "tool"); main category for tools is "Ausrüstung" */
export const TOOL_SUBCATEGORY = {
    'Medizinische Ausrüstung': ['Medi-kit', 'Diagnostor', 'Field Suture', 'Inhaler/Injector'],
    'Kommunikationsgeräte': ['Comm Leech', 'Vox-caster', 'Micro-bead', 'Laud Hailer', 'Signal Jammer', 'Screamer'],
    'Sensorik und Elektronik': ['Auspex/Scanner', 'Magnoculars', 'Pict Recorder', 'Dataslate', 'Hand-Held Targeter', 'Holo-Spectus', 'Monotask Servo-Skull', 'Adaptive Logis-Engine', 'Multi Compass', 'Chrono'],
    'Werkzeug': ['Combi-tool', 'Lascutter', 'Demolition Kit', 'Writing Kit', 'Auto Quill', 'Static Generator'],
    'Überleben und Bewegung': ['Grapnel and Line', 'Grav Chute', 'Magboots', 'Clip/Drop Harness', 'Glow-globe/stab light', 'Glow-Globe', 'Stablight', 'Combat Vest'],
    'Infiltration und Verhör': ['Multikey', 'Disguise Kit', 'Stummer', 'Excruciator Kit', 'Manacles'],
    'Psyker-Ausrüstung': ['Psy Focus', 'Null Rod', 'Stasis Cage.'],
    'Sonstiges': ['Regicide Set'],
};

/** Trade-tag corrections. The automatic classification (rules/market/catalog.mjs) has false positives; `drop` removes, `set` replaces. */
export const TAG_FIXES = {
    'consumables:Lho-Sticks': { set: ['luxury', 'consumables'], why: 'Genussmittel, keine Medizin' },
    'consumables:Amasec': { set: ['luxury', 'food', 'consumables'], why: 'Getränk, keine Medizin' },
    'consumables:Recaf': { set: ['food', 'consumables'], why: 'Getränk, keine Medizin' },
    'consumables:Desoleum Fungus': { set: ['consumables'], why: 'Beschreibung: Droge (Rauschwirkung), weder Nahrung noch Medizin' },
    'consumables:Obscura': { set: ['consumables'], why: 'Droge, keine Medizin; kein Luxusgut' },
    'consumables:Frenzon': { set: ['consumables'], why: 'Kampfdroge, keine Medizin' },
    'consumables:Slaught': { set: ['consumables'], why: 'Droge, keine Medizin' },
    'consumables:Spook': { set: ['consumables'], why: 'Droge, keine Medizin' },
    'ammo:Ataractic Quill': { drop: ['stationery'], why: 'Munition (Dart), kein Schreibwerk' },
    'ammo:Veneum Quill': { drop: ['stationery'], why: 'Munition (Dart), kein Schreibwerk' },
    'weapons:Quillgun': { drop: ['stationery'], why: 'Waffe, kein Schreibwerk' },
    'weapons:Integration Cannon': { drop: ['food', 'survival'], why: 'Namensbestandteil „ration“ täuscht (Integ-ration)' },
    'weapons:Gorgon Chemical Flamer': { drop: ['scientificInstruments'], why: 'Waffe, kein Messgerät' },
    'weapons:Graviton Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Animus Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Force Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Nemesis Daemon Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Santus Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Tempus Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Ebenus Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Thunder Hammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Omnissian Axe': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Power Axe': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Axe of Retribution': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Warhammer': { drop: ['simpleTools'], why: 'Waffe, kein Werkzeug' },
    'weapons:Photon Flash Grenade': { drop: ['electronics'], why: '„Photon“ ist kein Elektronikbauteil' },
    'armour:Flare Shield': { drop: ['survival'], why: 'Kraftfeld, kein Überlebensgerät' },
    'armour:Flak Cloak': { drop: ['clothing'], why: 'Rüstung, keine Kleidung' },
    'armour:Flak Coat': { drop: ['clothing'], why: 'Rüstung, keine Kleidung' },
    'armour:Light Flak Cloak': { drop: ['clothing'], why: 'Rüstung, keine Kleidung' },
    'armour:Mesh Cloak': { drop: ['clothing'], why: 'Rüstung, keine Kleidung' },
    'armour:Chainmail Suit': { drop: ['clothing'], why: 'Rüstung, keine Kleidung' },
    'tools:Magboots': { drop: ['clothing'], why: 'Ausrüstung, keine Kleidung' },
    'cybernetics:Internal Reservoir': { drop: ['industrialEquipment'], why: 'Namensbestandteil „servo“ täuscht (Re-servo-ir)' },
};
