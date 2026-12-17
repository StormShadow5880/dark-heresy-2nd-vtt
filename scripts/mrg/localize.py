#!/usr/bin/env python3
"""One-time conversion of the MRG pack sources (src/packs/mrg-*/mrg.yml): English labels and plain-text descriptions.
The item sheet shows `system.description` as plain text, so the HTML of the import package is turned into text; the German labels and house-rule notes
of the package are translated. The English book text is not touched. Idempotent: running it again changes nothing."""
import html, json, re, sys

ROOT = 'src/packs/'
WORDS = {'Mietpersonal': 'Hirelings', 'Raumreise': 'Voidship Travel', 'Recherche': 'Research'}
LABELS = {
    'Tabelleneintrag / Quelle': 'Table entry / source', 'Originaleintrag': 'Original entry', 'Kontext und Gruppenregeln': 'Context and group rules',
    'Gemeinsame Regel': 'Shared rule', 'Reiseregeln': 'Travel rules', 'Mietpersonal · Preis je Mission': 'Hirelings · Price per mission',
    'Primäre Fraktion': 'Primary faction', 'Probe': 'Test', 'Typisches Ergebnis': 'Typical result',
    'Dark Maledictum · Hausregeln und Importhinweise': 'Dark Maledictum · House rules and import notes',
}
IM_TOKENS = [('Qualität / Einheit', 'Quality / unit'), ('Qualität', 'Quality'), ('Verfügbarkeit', 'Availability'), ('Last', 'Enc'), ('Schaden', 'Damage'),
             ('Spezialisierung', 'Specialisation'), ('Reichweite', 'Range'), ('Verwendung', 'Used with'), ('Schutz', 'Protection'), ('Zonen', 'Zones'), ('Merkmale', 'Traits')]
SENT = {
    'Kein Inventargegenstand.': 'Not an inventory item.', 'Kuriosität ohne Verkaufspreis': 'Curio without a sale price',
    'SL-Prüfung vor Verwendung.': 'GM review before use.', 'Handel gesperrt.': 'Trade locked.', 'N Hand/Hände': 'N hand(s)', 'SL-Freigabe': 'GM release',
    'Im Text beschrieben.': 'Described in the text.', 'Preis und Verfügbarkeit vor dem Handel festlegen.': 'Set price and availability before trading.',
    'Bezugspreis nötig': 'Reference price needed', 'N Last je N Einheiten': 'N Enc per N units', 'Namensgleichheit prüfen': 'Check name match',
    'Manuell abwickeln.': 'Handle manually.', 'Platzieren / Kontakt, kein Wurf.': 'Placement / contact, no roll.', 'N/N des Systemwechsels': 'N/N of the inter-system price',
    'Bei Schaden Stärkeprobe (+N), bei Misslingen zu Boden.': 'On damage, Strength Test (+N); on failure, knocked prone.',
    '+N AP gegen Blast oder Scatter, einmal je Treffer.': '+N AP against Blast or Scatter, once per hit.',
    'Industrieschutz bei passender Gefahr nach SL-Entscheid.': 'Industrial protection against a fitting hazard, as decided by the GM.',
    'Synskin.': 'Synskin.', 'Kein zusätzlicher Schutz durch Stapeln.': 'No extra protection from stacking.',
    '+N AP bereits eingerechnet.': '+N AP already included.', 'Schnelle Bewegung bei niedriger oder fehlender Schwerkraft.': 'Fast movement in low or no gravity.',
    'Warpwarnung über Visier.': 'Warp warning via visor.', '+N gegen visuelle Warpeffekte, −N auf Sichtproben bei aktivem Filter.': '+N against visual warp effects, −N on sight Tests while the filter is active.',
    'Profil verknüpfen': 'Link profile', 'Modus prüfen': 'Check mode', 'Griffweise prüfen': 'Check grip', 'Mögliche Variante': 'Possible variant',
    'Überladung optional +N Schaden für insgesamt N Ladungen.': 'Optional overcharge: +N damage for a total of N charges.', 'Keine weitere Überladung.': 'No further overcharge.',
    'Defensive nur beim Parieren im Nahkampf.': 'Defensive only when parrying in melee.', 'Ersetzt Schaden durch Snare (N).': 'Replaces damage with Snare (N).',
    'Flame hinzufügen.': 'Add Flame.', 'Gerichtete Wirkung nur am Zielobjekt.': 'Directed effect on the target object only.',
    'Direktschaden nur bei Kontakt.': 'Direct damage only on contact.', 'Im Radius von N m nur Brandprobe.': 'Within N m only a fire Test.',
    'Nur bei direktem Kontakt.': 'Only on direct contact.', 'Brennbares Material kann Feuer fangen.': 'Flammable material can catch fire.',
    'Im Radius von N m bei Einatmen Furcht (N).': 'Within N m on inhaling: Fear (N).', 'Kein Direktschaden.': 'No direct damage.',
    'Durchschlag +N, Unstable.': 'Penetration +N, Unstable.', 'Eingeklappt −N auf Entdecken der Waffe.': 'Folded: −N on spotting the weapon.',
    '+N auf kurze Distanz.': '+N at short range.', '+N auf Sichtproben gegen Wärmeziele.': '+N on sight Tests against heat targets.',
    'Ziel würfelt Beweglichkeit −N, bei Fehlschlag eine Runde blind.': 'Target rolls Agility −N; on failure blind for one round.',
    'Von hinten N statt N AP an jeder Zone.': 'From behind N instead of N AP on every zone.', 'Seitlich N AP.': 'From the side N AP.', 'Richtung vor Treffer bestimmen.': 'Decide the direction before the hit.',
    'Versiegelter Anzug.': 'Sealed suit.', '−N auf Schleichen.': '−N on Stealth.', '+N AP auf abgedeckte Zonen.': '+N AP on covered zones.',
    'Sperrt weitere Modifikationen.': 'Blocks further modifications.', 'Außer Mesh −N auf Schleichen.': 'Except Mesh: −N on Stealth.',
    'Helmscanner bis N m.': 'Helmet scanner up to N m.', '+N auf Wahrnehmung mit Scanner.': '+N on Awareness with the scanner.',
    '+N AP gegen Flame oder Scatter.': '+N AP against Flame or Scatter.', 'Bildaufzeichnung ohne Kampfbonus.': 'Image recording without combat bonus.',
    '+N auf Widerstand gegen Blendung.': '+N on resisting blinding.', 'Bei kritischem Kopf- oder Gliedmaßentreffer Schwere +N.': 'On a critical head or limb hit, severity +N.',
    'Mindeststärkebonus um N senken, mindestens N.': 'Reduce the minimum Strength Bonus by N, to a minimum of N.', 'Kein pauschaler Tabellenpreis': 'No flat table price',
    'Eigener MRG-Eintrag, Bestandseintrag:': 'Own MRG entry, existing entry:', 'Manuell abwickeln. N * SB': 'Handle manually. N * SB',
}
STATUS = {'Katalog': 'Catalogue', 'DM-Prüfung': 'DM review', 'SL': 'GM', 'Ohne Preis': 'No price', 'Profil': 'Profile', 'Preisregel': 'Price rule'}
CATEGORY = {'Fernkampf': 'Ranged Weapons', 'Bücher': 'Books', 'Werkzeuge': 'Tools', 'Nahkampf': 'Melee Weapons', 'Mechanische Diener': 'Servo-skulls', 'Regionale Spezialitäten': 'Regional Specialities',
            'Kleidung': 'Clothing', 'Verkleidungen': 'Disguises', 'Augmetik': 'Augmetics', 'Rüstungen': 'Armour', 'Tragesysteme': 'Carrying Systems', 'Proviant': 'Provisions', 'Medizin': 'Medicine',
            'Granaten & Sprengmittel': 'Grenades & Explosives', 'Waffenmodifikationen': 'Weapon Modifications', 'Rüstungsmodifikationen': 'Armour Modifications', 'Raumanzüge': 'Void Suits',
            'Medizinpakete': 'Medicae Packs', 'Medikamente': 'Drugs', 'Spezialmunition': 'Special Ammunition', **WORDS}

def words(s):
    for k, v in WORDS.items(): s = s.replace(k, v)
    return s

def pages(s):  # "S. 13" -> "p. 13"
    return re.sub(r'\bS\. (?=\d)', 'p. ', s)

def sentence(s):
    """translates one sentence; numbers are kept in order"""
    nums = re.findall(r'\d+(?:[.,]\d+)?', s)
    key = re.sub(r'\d+(?:[.,]\d+)?', 'N', s)
    if key in SENT:
        out = SENT[key]; it = iter(nums)
        return re.sub(r'N(?![a-z])', lambda m: next(it, 'N'), out) if 'N' in out else out
    return s

def note(text):
    """a house-rule paragraph / note: sentence by sentence, parts separated by ' · '"""
    if ' • ' in text: return text
    text = text.replace('Eigener MRG-Eintrag, Bestandseintrag:', 'Own MRG entry, existing entry:')
    parts = []
    for part in text.split(' · '):
        sents = re.split(r'(?<=\.)\s+', part)
        parts.append(' '.join(sentence(x) for x in sents))
    return ' · '.join(parts)

def im_line(text):
    toks = text.split(' · ')
    out = []
    for t in toks:
        for g, e in IM_TOKENS:
            if t == g or t.startswith(g + ' '):
                t = e + t[len(g):]; break
        out.append(t)
    return ' · '.join(out)

def heading(h):
    h = html.unescape(h)
    for g, e in LABELS.items():
        if h == g or h.startswith(g + ' · ') or h.endswith(' · ' + g): h = h.replace(g, e)
    h = re.sub(r'^W100 · ', 'D100 · ', h)
    return pages(words(h))

def convert(desc):
    if '<' not in desc:  # already text: only the house-rule lines may still need a translation (idempotent)
        head, sep, dm = desc.partition('Dark Maledictum · House rules and import notes')
        return head + sep + '\n'.join(note(l) for l in dm.split('\n')) if sep else desc
    blocks, dm = [], False
    for m in re.finditer(r'<(h3|h4|p)>(.*?)</\1>|<hr>', desc, flags=re.S):
        if m.group(0) == '<hr>': blocks.append('----------'); continue
        tag, body = m.group(1), re.sub(r'</?strong>', '', m.group(2))
        if tag in ('h3', 'h4'):
            h = heading(body); blocks.append(h); dm = h.startswith('Dark Maledictum · House rules')
        else:
            body = html.unescape(body)
            if body.startswith('Tabelleneintrag / Quelle'): body = pages(body.replace('Tabelleneintrag / Quelle', 'Table entry / source'))
            elif body.startswith('IM · '): body = im_line(body)
            elif dm: body = note(body)
            blocks.append(words(body) if body.startswith(('Table entry', 'IM · ')) else body)
    return '\n\n'.join(blocks)

def load(path): return [json.loads(x) for x in open(path, encoding='utf8').read().split('\n---\n')]
def save(path, docs): open(path, 'w', encoding='utf8').write('\n---\n'.join(json.dumps(d, ensure_ascii=False) for d in docs))

import glob
for p in sorted(glob.glob(f'{ROOT}*/mrg.yml')):
    if p.endswith('mrg-tables/mrg.yml'): continue
    docs = load(p)
    for d in docs:
        d['name'] = words(d['name'])
        s = d['system']; s['description'] = convert(s['description']); s['source'] = pages(s.get('source', ''))
        m = d['flags']['dark-heresy-2nd']['mrg']
        for k in ('nameImport', 'service'):
            if isinstance(m.get(k), str): m[k] = words(m[k])
        if isinstance(m.get('name'), str): m['name'] = words(m['name'])
        for k in ('notes', 'effectDM', 'details'):
            if isinstance(m.get(k), str): m[k] = note(m[k])
        if m.get('status') in STATUS: m['status'] = STATUS[m['status']]
        if m.get('category') in CATEGORY: m['category'] = CATEGORY[m['category']]
        if m.get('conversion') == 'DM-Hausregel': m['conversion'] = 'DM house rule'
        for sec in m['handbook']['sections']: sec['label'] = heading(sec['label'])
    save(p, docs)
p = f'{ROOT}mrg-tables/mrg.yml'; docs = load(p)
for d in docs:
    d['name'] = d['name'].replace('Kuriositäten', 'Curios'); d['description'] = pages(d['description'])
save(p, docs)
