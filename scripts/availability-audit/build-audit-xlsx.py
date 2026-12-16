#!/usr/bin/env python3
"""Availability audit, Phase 1: builds Dark_Maledictum_Availability_Audit.xlsx from the audit JSON (READ ONLY for the repository).
Usage: python3 scripts/availability-audit/build-audit-xlsx.py        (needs: pip install openpyxl)
"""
import json, sys, pathlib
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter as L
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule, ColorScaleRule

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'docs' / 'availability-audit'
data = json.loads((OUT / 'dark-maledictum-availability-audit.json').read_text(encoding='utf-8'))
sim = json.loads((OUT / 'simulations.json').read_text(encoding='utf-8'))
items = data['items']; scale = data['scale']; stats = data['statistics']
N = len(items); LAST = N + 1

STATUS = {'unchanged': '🟢 Beibehalten', 'reassessed': '🔵 Neubewertung', 'review': '🟡 Prüfung erforderlich', 'error': '🔴 Fehler', 'gmExclusive': '🟣 SL-exklusiv', 'nonTradable': '⚪ Nicht regulär handelbar'}
CONF = {'high': 'Hoch', 'medium': 'Mittel', 'low': 'Niedrig'}
FILL = {k: PatternFill('solid', fgColor=c) for k, c in {'head': '1B1B1B', 'sub': 'E8E1CC', 'chg': 'FFF2CC', 'green': 'E2F0D9', 'blue': 'DDEBF7', 'yellow': 'FFF2CC', 'red': 'F8CBAD', 'purple': 'E4DFEC', 'grey': 'F2F2F2'}.items()}
STATUS_FILL = {'unchanged': FILL['green'], 'reassessed': FILL['blue'], 'review': FILL['yellow'], 'error': FILL['red'], 'gmExclusive': FILL['purple'], 'nonTradable': FILL['grey']}
HFONT = Font(bold=True, color='C4A962'); BOLD = Font(bold=True)
thin = Side(style='thin', color='BFBFBF'); BOX = Border(left=thin, right=thin, top=thin, bottom=thin)

def header(ws, row, titles, widths=None):
    for i, t in enumerate(titles, 1):
        c = ws.cell(row=row, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True, vertical='center'); c.border = BOX
    if widths:
        for i, w in enumerate(widths, 1): ws.column_dimensions[L(i)].width = w
    ws.row_dimensions[row].height = 32

def sheet(wb, title, titles, widths, freeze='A2'):
    ws = wb.create_sheet(title); header(ws, 1, titles, widths); ws.freeze_panes = freeze; return ws

wb = Workbook(); wb.remove(wb.active)
wb.calculation.fullCalcOnLoad = True

# ------------------------------------------------------------------ Stufen (lists, matrix)
ws_s = wb.create_sheet('Stufen')
# created now so formulas can refer to it; moved to the end later

# ------------------------------------------------------------------ 1 Gegenstände
G = 'Gegenstände'
cols = ['Item-ID', 'UUID', 'Kompendium', 'Gegenstandsname Englisch', 'Gegenstandsname Deutsch', 'Hauptkategorie', 'Unterkategorie', 'Regelherkunft', 'Regelbuch / Seite (sofern belegbar)', 'Listenpreis (Solar)', 'DH2-Verfügbarkeit laut Datensatz (nicht verifiziert)', 'Offizielle IM-Verfügbarkeit (nur verifiziert)', 'Aktuelle Systemverfügbarkeit', 'Bisherige Manufactorum-Verfügbarkeit (4 Stufen)', 'Vorgeschlagene neue Verfügbarkeit', 'Neue Verfügbarkeit Deutsch', 'Neuer Verfügbarkeitsindex', 'Veränderung in Stufen', 'Begründung / Bewertungsgrundlage', 'Bewertungssicherheit', 'Prüfstatus', 'Vorhandene Handelstags', 'Vorgeschlagene Handelstags', 'Auffälligkeiten', 'Manuelle SL-Korrektur', 'Finale freigegebene Verfügbarkeit', 'Finaler Index', 'Finale Verfügbarkeit Deutsch', 'Status Quellenabgleich', 'Verifizierte Regelquelle', 'Seitenangabe', 'Offizielle DH2-Verfügbarkeit (verifiziert)', 'Offizielle IM-Verfügbarkeit (verifiziert)', 'Übereinstimmung mit Datensatz', 'Begründung abweichender Bewertungen', 'Vorschlagsart', 'Hausregel Standardmunition (separat)', 'Hausregel Index']
widths = [26, 38, 14, 30, 22, 22, 24, 11, 34, 12, 16, 16, 16, 18, 16, 18, 10, 10, 60, 12, 20, 28, 28, 60, 18, 18, 9, 18, 14, 34, 22, 18, 18, 14, 40, 22, 20, 9]
ws = sheet(wb, G, cols, widths, 'E2')
TIER_DE = {'widespread': 'Verbreitet', 'scarce': 'Knapp', 'rare': 'Selten', 'exotic': 'Exotisch'}
for r, it in enumerate(items, 2):
    page = it['sourceBook']
    row = [it['itemId'], it['itemUuid'], it['compendium'], it['name'], it['nameDe'] or None, it['category'], it['subcategory'], it['source'], page, it['priceSolar'], it['originalDh2Availability'], it['originalImAvailability'], it['originalAvailability'],
           TIER_DE.get(it['currentManufactorumAvailability']) if it['currentManufactorumAvailability'] else None,
           it['proposedAvailability'], it['proposedAvailabilityDe'] if 'proposedAvailabilityDe' in it else None, it['proposedIndex'], it['changeSteps'], it['reason'], CONF[it['confidence']], STATUS[it['reviewStatus']], ', '.join(it['tagsCurrent']) or None, ', '.join(it['tagsProposed']) or None, '; '.join(it['flags']) or None, None]
    sc = it['sourceCheck']; hr = it['houseRuleAmmo']
    ext = [None, None, None, None, None, None, None, None, None, None]
    ext[0] = sc['status']; ext[1] = ' / '.join(x for x in [sc.get('dh2Book') if sc['status'] == 'VERIFIED' else None, sc.get('imBook')] if x) or None; ext[2] = sc.get('page')
    ext[3] = sc['officialDh2']; ext[4] = sc['officialIm']
    ext[7] = {'houseRuleStandardAmmo': 'Hausregelvorschlag Standardmunition (separat)', 'none': 'keine'}[it['proposalType']]
    if hr and hr['proposedIndex'] is not None: ext[8] = hr['proposedAvailability']; ext[9] = hr['proposedIndex']
    for c, v in enumerate(row, 1): ws.cell(row=r, column=c, value=v)
    for c, v in enumerate(ext, 29): ws.cell(row=r, column=c, value=v)
    ws.cell(row=r, column=34, value=f'=IF(AF{r}="","",IF(AF{r}=M{r},"ja","NEIN"))')
    ws.cell(row=r, column=26, value=f'=IF(Y{r}<>"",Y{r},O{r})')
    ws.cell(row=r, column=27, value=f'=IFERROR(MATCH(Z{r},Stufen!$B$2:$B$12,0)-1,"")')
    ws.cell(row=r, column=28, value=f'=IFERROR(INDEX(Stufen!$C$2:$C$12,AA{r}+1),"")')
    ws.cell(row=r, column=10).number_format = '#,##0'
# stage german name for column P
by_en = {s['en']: s for s in scale}
for r, it in enumerate(items, 2):
    ws.cell(row=r, column=16, value=by_en[it['proposedAvailability']]['de'] if it['proposedAvailability'] else None)
    cur = by_en.get(it['originalAvailability'] or '')
    chg = it['proposedAvailability'] is not None and (cur is None or it['proposedIndex'] != cur['index'])
    for c in range(15, 20):
        if chg: ws.cell(row=r, column=c).fill = FILL['chg']
    ws.cell(row=r, column=21).fill = STATUS_FILL[it['reviewStatus']]
    ws.cell(row=r, column=18).number_format = '+0;-0;0'
    for c in (19, 24, 9, 22, 23): ws.cell(row=r, column=c).alignment = Alignment(wrap_text=True, vertical='top')
    for c in range(1, 39): ws.cell(row=r, column=c).border = BOX
    for c in (30, 31, 35): ws.cell(row=r, column=c).alignment = Alignment(wrap_text=True, vertical='top')
ws.auto_filter.ref = f'A1:AL{LAST}'
dv = DataValidation(type='list', formula1='=Stufen!$B$2:$B$12', allow_blank=True, showErrorMessage=True, errorTitle='Ungültige Stufe', error='Bitte eine der elf Verfügbarkeitsstufen wählen.')
ws.add_data_validation(dv); dv.add(f'Y2:Y{LAST}')
dv2 = DataValidation(type='list', formula1='"VERIFIED,MATCHED,DERIVED,UNVERIFIED,CONFLICT,CUSTOM"', allow_blank=True, showErrorMessage=True, errorTitle='Ungültiger Status', error='VERIFIED, MATCHED, DERIVED, UNVERIFIED, CONFLICT oder CUSTOM.')
dv3 = DataValidation(type='list', formula1='=Stufen!$B$2:$B$12', allow_blank=True, showErrorMessage=True)
dv4 = DataValidation(type='list', formula1='"Verbreitet,Knapp,Selten,Exotisch,offen"', allow_blank=True, showErrorMessage=True, errorTitle='Ungültig', error='Verbreitet, Knapp, Selten, Exotisch oder offen.')
for d_, rng in ((dv2, f'AC2:AC{LAST}'), (dv3, f'AF2:AF{LAST}'), (dv4, f'AG2:AG{LAST}')):
    ws.add_data_validation(d_); d_.add(rng)
ws.conditional_formatting.add(f'AC2:AC{LAST}', FormulaRule(formula=['$AC2="VERIFIED"'], fill=PatternFill('solid', bgColor='C6E0B4')))
ws.conditional_formatting.add(f'AC2:AC{LAST}', FormulaRule(formula=['$AC2="CONFLICT"'], fill=PatternFill('solid', bgColor='F8CBAD')))
ws.conditional_formatting.add(f'AH2:AH{LAST}', FormulaRule(formula=['$AH2="NEIN"'], fill=PatternFill('solid', bgColor='F8CBAD')))
ws.conditional_formatting.add(f'Y2:Y{LAST}', FormulaRule(formula=['$Y2<>""'], fill=PatternFill('solid', bgColor='C6E0B4')))
ws.conditional_formatting.add(f'Z2:AB{LAST}', FormulaRule(formula=['$Y2<>""'], font=Font(bold=True, color='375623')))
ws.conditional_formatting.add(f'Z2:AB{LAST}', FormulaRule(formula=['AND($Y2="",$Z2<>$M2,$Z2<>"")'], fill=PatternFill('solid', bgColor='FFF2CC')))

# ------------------------------------------------------------------ Stufen (scale + matrix + craft)
for i, t in enumerate(['Index', 'Englisch', 'Deutsch', 'Kürzel', 'Marktstufe bisher (4 Stufen)', 'Urzeit', 'Feudal', 'Agrar', 'Schrein', 'Makropol', 'Fabrik'], 1):
    c = ws_s.cell(row=1, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True)
TIER_OF_INDEX = ['widespread'] * 5 + ['scarce', 'rare', 'rare', 'exotic', 'exotic', 'exotic']
MATRIX = {'ubiquitous': [100]*6, 'abundant': [90,95,100,100,100,100], 'plentiful': [75,85,95,100,100,100], 'common': [60,75,90,95,100,100], 'average': [40,55,75,85,95,100], 'scarce': [15,30,45,60,75,90], 'rare': [0,5,15,25,35,45], 'veryRare': [0,0,5,10,20,30], 'extremelyRare': [0,0,0,5,10,15], 'nearUnique': [0,0,0,0,1,5], 'unique': [0]*6}
# the build script holds the table; take it from the JSON of the first item of each stage is not possible, so it is repeated here and cross-checked below
for s in scale:
    r = s['index'] + 2
    vals = [s['index'], s['en'], s['de'], s['abbr'], TIER_DE[TIER_OF_INDEX[s['index']]]] + [v / 100 for v in MATRIX[s['key']]]
    for i, v in enumerate(vals, 1):
        c = ws_s.cell(row=r, column=i, value=v)
        if i >= 6: c.number_format = '0%'
# NOTE: rows start at 2 for index 0, so Stufen!B2:B12 = Englisch of index 0..10
ws_s.cell(row=14, column=1, value='Die Prozentwerte sind die vom Auftrag vorgegebene Hausregel der Phase 2 (noch NICHT im System aktiv).').font = BOLD
ws_s.cell(row=16, column=1, value='Fertigungsqualität (Phase 2, Hausregel)').font = BOLD
for i, (q, f, m) in enumerate([('Poor', '× 0,5', -1), ('Common', '× 1', 0), ('Good', '× 2', 2), ('Best', '× 4', 4)], 17):
    ws_s.cell(row=i, column=1, value=q); ws_s.cell(row=i, column=2, value=f); ws_s.cell(row=i, column=3, value=m)
ws_s.cell(row=16, column=2, value='Preisfaktor'); ws_s.cell(row=16, column=3, value='Indexmodifikator')
for i, w in enumerate([8, 18, 20, 8, 24, 9, 9, 9, 9, 9, 9], 1): ws_s.column_dimensions[L(i)].width = w
ws_s.freeze_panes = 'A2'

# matrix check against the order's table (66 values)
assert len([v for row in MATRIX.values() for v in row]) == 66

# ------------------------------------------------------------------ 2 Statistik
st = wb.create_sheet('Statistik')
st.column_dimensions['A'].width = 70; st.column_dimensions['B'].width = 16
for i, w in enumerate([14, 14, 14, 30], 3): st.column_dimensions[L(i)].width = w
def gr(col): return f"'{G}'!{col}$2:{col}${LAST}"
rows = [
    ('Gesamtzahl analysierter Gegenstände', f'=COUNTA({gr("A")})'),
    ('Anzahl handelbarer Gegenstände (Preis > 0 und Verfügbarkeit vorhanden)', f'=COUNTIFS({gr("J")},">0",{gr("M")},"<>")'),
    ('Anzahl nicht regulär handelbarer Gegenstände', f'=COUNTIF({gr("U")},"⚪*")'),
    ('Anzahl bisheriger DH2-Gegenstände (Quelle im Datensatz)', f'=COUNTIF({gr("H")},"DH2")'),
    ('Anzahl übernommener IM-Gegenstände (nur über den Preisstatus belegt)', f'=COUNTIF({gr("H")},"IM")'),
    ('Anzahl eigener Gegenstände (DM, aus Waffendaten erzeugte Standardmunition)', f'=COUNTIF({gr("H")},"DM")'),
    ('Anzahl Gegenstände sonstiger Regelquellen (OTHER)', f'=COUNTIF({gr("H")},"OTHER")'),
    ('Anzahl Gegenstände mit nicht feststellbarer Herkunft (UNKNOWN)', f'=COUNTIF({gr("H")},"UNKNOWN")'),
    ('Quellenabgleich VERIFIED (am Regelwerk durch den SL geprüft)', f'=COUNTIF({gr("AC")},"VERIFIED")'),
    ('Quellenabgleich MATCHED (IM-Preistabelle)', f'=COUNTIF({gr("AC")},"MATCHED")'),
    ('Quellenabgleich DERIVED', f'=COUNTIF({gr("AC")},"DERIVED")'),
    ('Quellenabgleich UNVERIFIED', f'=COUNTIF({gr("AC")},"UNVERIFIED")'),
    ('Quellenabgleich CONFLICT', f'=COUNTIF({gr("AC")},"CONFLICT")'),
    ('Quellenabgleich CUSTOM', f'=COUNTIF({gr("AC")},"CUSTOM")'),
    ('Anzahl unveränderter Bewertungen (final = aktuell)', f'=SUMPRODUCT(({gr("Z")}={gr("M")})*({gr("M")}<>""))'),
    ('Anzahl vorgeschlagener / beschlossener Einzeländerungen (final ≠ aktuell)', f'=SUMPRODUCT(({gr("Z")}<>{gr("M")})*({gr("Z")}<>""))'),
    ('Zurückgezogene Einzelvorschläge aus Phase 1 (Blatt „Zurückgezogene Vorschläge“)', len(data['withdrawnProposals'])),
    ('Hausregelvorschläge Standardmunition (separat, nicht in den Einzelwerten)', f'=COUNTIF({gr("AJ")},"Hausregel*")'),
    ('Anzahl fehlender Verfügbarkeiten', f'=COUNTBLANK({gr("M")})'),
    ('Anzahl fehlender Preise', f'=COUNTIF({gr("J")},"<=0")'),
    ('Anzahl möglicher Dubletten (Einträge in Dublettengruppen)', f'=COUNTIF({gr("X")},"*Mögliche Dublette*")'),
    ('Anzahl manuell zu prüfender Gegenstände (Blatt „Manuelle Prüfung“)', "=COUNTA('Manuelle Prüfung'!A2:A1000)"),
    ('Anzahl Handelstag-Änderungsvorschläge', f'=SUMPRODUCT(({gr("V")}<>{gr("W")})*1)'),
]
st['A1'] = 'Kennzahlen'; st['A1'].font = HFONT; st['A1'].fill = FILL['head']; st['B1'] = 'Wert'; st['B1'].font = HFONT; st['B1'].fill = FILL['head']
for i, (k, f) in enumerate(rows, 2):
    st.cell(row=i, column=1, value=k); st.cell(row=i, column=2, value=f)
D0 = len(rows) + 4  # title row of the distribution block
st.cell(row=D0, column=1, value='Verteilung der elf Stufen').font = BOLD
for i, t in enumerate(['Verfügbarkeit', 'Bisher', 'Neu (final)', 'Differenz', 'Anteil neu', 'Neu mit Munitionsregel (separat, statisch)'], 1):
    c = st.cell(row=D0 + 1, column=i, value=t); c.font = HFONT; c.fill = FILL['head']
F1, F2 = D0 + 2, D0 + 12
for i, s_ in enumerate(scale, F1):
    st.cell(row=i, column=1, value=s_['en'])
    st.cell(row=i, column=2, value=f'=COUNTIF({gr("M")},A{i})')
    st.cell(row=i, column=3, value=f'=COUNTIF({gr("Z")},A{i})')
    st.cell(row=i, column=4, value=f'=C{i}-B{i}'); st.cell(row=i, column=4).number_format = '+0;-0;0'
    st.cell(row=i, column=5, value=f'=IFERROR(C{i}/SUM($C${F1}:$C${F2}),0)'); st.cell(row=i, column=5).number_format = '0.0%'
    st.cell(row=i, column=6, value=stats['distribution'][i - F1]['withAmmoRule'])
st.cell(row=F2 + 1, column=1, value='Summe der elf Stufen').font = BOLD
for c in (2, 3): st.cell(row=F2 + 1, column=c, value=f'=SUM({L(c)}{F1}:{L(c)}{F2})')
st.cell(row=F2 + 2, column=1, value='Nicht auf elf Stufen vergleichbare Altwerte (leer oder ungültig)')
st.cell(row=F2 + 2, column=2, value=f'=COUNTA({gr("A")})-B{F2+1}'); st.cell(row=F2 + 2, column=3, value=f'=COUNTA({gr("A")})-C{F2+1}')
st.cell(row=F2 + 4, column=1, value='Hinweise').font = BOLD
for i, t in enumerate(['„Bisher“ = in den Kompendien gespeicherte DH2-Stufe (elf Stufen). Die vier Marktstufen sind eine Ableitung und stehen in Spalte N des Blatts „Gegenstände“.',
                        'Die Statistik rechnet live mit der Spalte „Finale freigegebene Verfügbarkeit“: SL-Korrekturen in Spalte Y fließen sofort ein.',
                        'Standardmunition wird von der Waffe abgeleitet; ändert sich die Waffe, ändert sich die abgeleitete Munition erst in der Phase-2-Migration, nicht automatisch in dieser Tabelle.'], F2 + 5):
    st.cell(row=i, column=1, value=t)
st.freeze_panes = 'A2'

# ------------------------------------------------------------------ 3 Änderungen (individual only; the ammunition rule is separate)
ch_titles = ['Item-ID', 'Gegenstand', 'Kompendium', 'Hauptkategorie', 'Bisher', 'Neu (Vorschlag)', 'Stufen', 'Begründung', 'Sicherheit', 'Prüfstatus', 'Quellenstatus']
wc = sheet(wb, 'Änderungen', ch_titles, [26, 34, 14, 22, 15, 16, 8, 90, 11, 22, 14])
chg = [it for it in items if it['proposedIndex'] is not None and by_en.get(it['originalAvailability'] or '', {}).get('index') != it['proposedIndex']]
for r, it in enumerate(chg, 2):
    vals = [it['itemId'], it['name'], it['compendium'], it['category'], it['originalAvailability'], it['proposedAvailability'], it['changeSteps'], it['reason'], CONF[it['confidence']], STATUS[it['reviewStatus']], it['sourceCheck']['status']]
    for c, v in enumerate(vals, 1):
        cell = wc.cell(row=r, column=c, value=v); cell.border = BOX; cell.alignment = Alignment(wrap_text=True, vertical='top')
if not chg:
    wc['A2'] = 'Keine Einzeländerung vorgeschlagen (Phase 1b): Der gespeicherte DH2-Wert bleibt bei allen Gegenständen. Die 17 Vorschläge aus Phase 1 sind zurückgezogen (Blatt „Zurückgezogene Vorschläge“). Der Hausregelvorschlag für Standardmunition steht getrennt im Blatt „Munition (Hausregel)“.'
    wc['A2'].alignment = Alignment(wrap_text=True, vertical='top'); wc.merge_cells('A2:K4')
wc.auto_filter.ref = f'A1:K{max(len(chg), 1)+1}'

# ------------------------------------------------------------------ 4 Manuelle Prüfung
wm = sheet(wb, 'Manuelle Prüfung', ['Item-ID', 'Gegenstand', 'Kompendium', 'Aktuell', 'Vorschlag', 'Sicherheit', 'Prüfstatus', 'Grund der Prüfung / Auffälligkeiten', 'Begründung'], [26, 34, 14, 15, 15, 11, 22, 80, 70])
man = [it for it in items if it['confidence'] == 'low' or it['reviewStatus'] in ('review', 'error')]
man.sort(key=lambda i: ({'error': 0, 'review': 1}.get(i['reviewStatus'], 2), i['compendium'], i['name']))
for r, it in enumerate(man, 2):
    vals = [it['itemId'], it['name'], it['compendium'], it['originalAvailability'], it['proposedAvailability'], CONF[it['confidence']], STATUS[it['reviewStatus']], '; '.join(it['flags']) or None, it['reason']]
    for c, v in enumerate(vals, 1):
        cell = wm.cell(row=r, column=c, value=v); cell.border = BOX; cell.alignment = Alignment(wrap_text=True, vertical='top')
    wm.cell(row=r, column=7).fill = STATUS_FILL[it['reviewStatus']]
wm.auto_filter.ref = f'A1:I{len(man)+1}'

# ------------------------------------------------------------------ 5 Marktverfügbarkeit (live from the final availability)
wk = sheet(wb, 'Marktverfügbarkeit', ['Gegenstand', 'Verfügbarkeit (final)', 'Urzeit', 'Feudal', 'Agrar', 'Schrein', 'Makropol', 'Fabrik'], [36, 18, 9, 9, 9, 9, 10, 9], 'C2')
for r in range(2, LAST + 1):
    wk.cell(row=r, column=1, value=f"='{G}'!D{r}")
    wk.cell(row=r, column=2, value=f"='{G}'!Z{r}")
    for c in range(3, 9):
        wk.cell(row=r, column=c, value=f'=IFERROR(INDEX(Stufen!{L(c+3)}$2:{L(c+3)}$12,MATCH($B{r},Stufen!$B$2:$B$12,0)),"")').number_format = '0%'
wk.auto_filter.ref = f'A1:H{LAST}'
wk.conditional_formatting.add(f'C2:H{LAST}', ColorScaleRule(start_type='num', start_value=0, start_color='F8CBAD', mid_type='num', mid_value=0.5, mid_color='FFF2CC', end_type='num', end_value=1, end_color='C6E0B4'))
wk.cell(row=1, column=10, value='Chancen = Dark-Maledictum-Hausregel der Phase 2 (noch nicht aktiv). Sie folgen der Spalte „Finale Verfügbarkeit“; die Qualitäts- und Ortsmodifikatoren sind hier NICHT eingerechnet (Grundverfügbarkeit, Qualität Common, neutral).').alignment = Alignment(wrap_text=True)
wk.column_dimensions['J'].width = 60

# ------------------------------------------------------------------ 6 Datenqualität
wq = sheet(wb, 'Datenqualität', ['Art', 'Item-ID', 'Gegenstand', 'Detail'], [28, 28, 34, 100])
kinds = [('Mögliche Dublette', 'Mögliche Dublette'), ('Fehlender Preis', 'Preis fehlt'), ('Fehlende Verfügbarkeit', 'Verfügbarkeit fehlt'), ('Ungültige Verfügbarkeit', 'Ungültige Verfügbarkeit'), ('Name mit Satzzeichen', 'Name mit Satzzeichen'), ('Preis nur Vorschlag', 'Preis nur'), ('Hinweis (Preis/Seltenheit, kein Änderungsgrund)', 'Hinweis (kein Änderungsgrund): niedriger Preis'), ('Handelstags (Änderungsvorschlag / strittig)', 'Handelstags'), ('Kein Handelstag', 'Kein Handelstag'), ('Regelherkunft unbekannt', 'Regelherkunft nicht feststellbar')]
rr = 2
for label, key in kinds:
    for it in items:
        for f in it['flags']:
            if key in f:
                for c, v in enumerate([label, it['itemId'], it['name'], f], 1):
                    cell = wq.cell(row=rr, column=c, value=v); cell.border = BOX; cell.alignment = Alignment(wrap_text=True, vertical='top')
                rr += 1
gaps = [('Kompendium-Lücke', 'Kleidung: kein eigener Gegenstandstyp/Eintrag (nur Rüstungen und Roben).'), ('Kompendium-Lücke', 'Dienstleistungen: keine Einträge (Tag „services“ existiert, kein Gegenstand trägt ihn).'), ('Kompendium-Lücke', 'Religiöse Gegenstände: nur Kraftfelder/Waffen mit religiöser Bezeichnung, keine Devotionalien (Aquila, Rosenkranz, Reliquiar …).'), ('Kompendium-Lücke', 'Alltagsgüter (Seile, Rucksäcke, Zelte, Werkzeug-Grundausstattung) fehlen; Ubiquitous/Abundant sind kaum belegt.'), ('Kompendium-Lücke', 'Typen „gear“ und „forceField“ sind handelbar vorgesehen, aber in keinem Kompendium vorhanden (Kraftfelder liegen als Rüstung vom Typ „Force Field“).'), ('Datenlage', 'Die IM-Verfügbarkeit (Spalte L) ist im System bei keinem Gegenstand hinterlegt; es gibt nur die elf DH2-Stufen.'), ('Datenlage', 'Deutsche Gegenstandsnamen (Spalte E) sind im System nicht hinterlegt.'), ('Datenlage', 'Die Spalte K enthält den gespeicherten Systemwert bei Gegenständen mit DH2-Quelle; er wurde NICHT gegen die gedruckten Bücher geprüft.')]
for label, text in gaps:
    for c, v in enumerate([label, None, None, text], 1): wq.cell(row=rr, column=c, value=v).alignment = Alignment(wrap_text=True, vertical='top')
    rr += 1
wq.auto_filter.ref = f'A1:D{rr-1}'

# ------------------------------------------------------------------ 7 Kategorien (live)
wg = wb.create_sheet('Kategorien')
cats = sorted({it['category'] for it in items})
wg.column_dimensions['A'].width = 30
def block(top, title, col):
    wg.cell(row=top, column=1, value=title).font = BOLD
    for i, t in enumerate(['Hauptkategorie'] + [s['abbr'] for s in scale] + ['Gesamt', 'Ø Index'], 1):
        c = wg.cell(row=top + 1, column=i, value=t); c.font = HFONT; c.fill = FILL['head']
        if i > 1: wg.column_dimensions[L(i)].width = 8
    for k, cat in enumerate(cats):
        r = top + 2 + k
        wg.cell(row=r, column=1, value=cat)
        for j, s in enumerate(scale):
            wg.cell(row=r, column=2 + j, value=f'=COUNTIFS({gr("F")},$A{r},{gr(col)},"{s["en"]}")')
        wg.cell(row=r, column=13, value=f'=SUM(B{r}:L{r})')
        wg.cell(row=r, column=14, value=f'=IFERROR(SUMPRODUCT(B{r}:L{r},{{0,1,2,3,4,5,6,7,8,9,10}})/M{r},"")').number_format = '0.0'
    end = top + 1 + len(cats)
    wg.conditional_formatting.add(f'B{top+2}:L{end}', ColorScaleRule(start_type='num', start_value=0, start_color='FFFFFF', end_type='max', end_color='C4A962'))
    return end
e1 = block(1, 'Neu (final) – Anzahl je Hauptkategorie und Stufe', 'Z')
e2 = block(e1 + 3, 'Bisher (Systemwert)', 'M')
wg.cell(row=e2 + 2, column=1, value='Ø Index: 0 = Ubiquitous … 10 = Unique. Hohe Werte = eine Kategorie ist überdurchschnittlich selten.')

# ------------------------------------------------------------------ 8 Munition (Hausregel, separat)
wa = wb.create_sheet('Munition (Hausregel)')
wa['A1'] = 'SEPARATER Hausregelvorschlag (nicht Teil der Einzelbewertungen): Standardmunition eine Marktklasse besser als die Waffe (IM S. 132, auf elf Stufen übertragen). Wirkt nur, wenn er übernommen wird (Importscript --apply-ammo-rule).'
wa['A1'].font = BOLD; wa['A1'].alignment = Alignment(wrap_text=True); wa.merge_cells('A1:N1'); wa.row_dimensions[1].height = 34
for i, t in enumerate(['Stufe der Waffe', 'Marktklasse Waffe (bisher)', 'Munition (Vorschlag)', 'Marktklasse Munition', 'Abstand in Stufen'], 1):
    c = wa.cell(row=3, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True)
for r, a_ in enumerate(sim['ammo'], 4):
    for c, v in enumerate([a_['weapon'], TIER_DE[a_['weaponTier']], a_['ammo'], TIER_DE[a_['ammoTier']], a_['steps']], 1): wa.cell(row=r, column=c, value=v)
wa.cell(row=14, column=1, value='Unique (Waffe): Munition bleibt SL-Freigabe.')
wa.cell(row=15, column=1, value='Übertragung: die Munition rutscht in die nächstbessere der vier bisherigen Marktklassen (Verbreitet = UB–AV, Knapp = SC, Selten = RA–VR, Exotisch = ER–UN); ist die Waffe bereits Verbreitet, eine Stufe leichter.')
wa.cell(row=16, column=1, value='Heute trägt die erzeugte Standardmunition exakt den Wert ihrer Waffe: die IM-Regel ist im System nicht umgesetzt. Die 26 eigenständigen Munitionen (Man-Stopper, Hot-Shot-Packs …) bleiben unberührt.')
r0 = 19
heads = ['Standardmunition', 'Zugehörige Waffe', 'Stufe Waffe', 'Bisher (= Waffe)', 'Hausregel', 'Stufen'] + [f'{PN} bisher' for PN in ('Urzeit', 'Feudal', 'Agrar', 'Schrein', 'Makropol', 'Fabrik')] + [f'{PN} neu' for PN in ('Urzeit', 'Feudal', 'Agrar', 'Schrein', 'Makropol', 'Fabrik')]
for i, t in enumerate(heads, 1):
    c = wa.cell(row=r0, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True)
PROF = ['primitive', 'feudal', 'agrarian', 'shrine', 'hive', 'forge']
ammo_items = [it for it in items if it['proposalType'] == 'houseRuleStandardAmmo']
for r, it in enumerate(ammo_items, r0 + 1):
    hr = it['houseRuleAmmo']
    vals = [it['name'], hr['pairedWeapon'], it['originalAvailability'], it['originalAvailability'], hr['proposedAvailability'], hr['proposedIndex'] - by_en[it['originalAvailability']]['index']]
    vals += [it['marketChancePercent'][p_] / 100 for p_ in PROF] + [hr['marketChancePercent'][p_] / 100 for p_ in PROF]
    for c, v in enumerate(vals, 1):
        cell = wa.cell(row=r, column=c, value=v)
        if c >= 7: cell.number_format = '0%'
wa.cell(row=r0 + len(ammo_items) + 2, column=1, value='Chancen mit der Phase-2-Matrix des Auftrags (Grundverfügbarkeit, Qualität Common, neutraler Ort). Auswirkung: Die Munition wird im Schnitt deutlich leichter beschaffbar (siehe Verteilung rechts in der Statistik).')
for c, w in zip('ABCDEF', [48, 30, 16, 16, 16, 8]): wa.column_dimensions[c].width = w
wa.freeze_panes = wa.cell(row=r0 + 1, column=2)

# ------------------------------------------------------------------ Quellenabdeckung
wsrc = wb.create_sheet('Quellenabdeckung')
wsrc.column_dimensions['A'].width = 48; wsrc.column_dimensions['B'].width = 12; wsrc.column_dimensions['C'].width = 110
for i, t in enumerate(['Prüfstatus', 'Anzahl', 'Bedeutung / Stand'], 1):
    c = wsrc.cell(row=1, column=i, value=t); c.font = HFONT; c.fill = FILL['head']
meaning = {'VERIFIED': 'Am Originalregelwerk durch den SL geprüft (Combi-tool, Disguise Kit, Multi Compass, Stummer, Laud Hailer). Claude hatte kein Regelbuch.',
           'MATCHED': 'Über den Preis einem Eintrag der IM-Preistabelle des Projekts zugeordnet; die Verfügbarkeit selbst ist nicht am Buch geprüft.',
           'DERIVED': 'Regeltechnisch abgeleitet: derzeit kein Gegenstand (der Munitionsvorschlag ist ein separater Hausregelvorschlag).',
           'UNVERIFIED': 'Kein Abgleich möglich (kein Regelbuch verfügbar). Eine Quellenangabe im Item-Datensatz genügt nicht für VERIFIED.',
           'CONFLICT': 'Widersprüchliche Regelquellen: derzeit keiner festgestellt. Hinweis: Das Disguise Kit ist DH2 Very Rare, IM Exotisch; das passt zur Überlappungstabelle (Exotisch = VR–UN), die bisherige Vier-Stufen-Zuordnung VR → Selten wäre hier dagegen falsch.',
           'CUSTOM': 'Eigene Dark-Maledictum-Erweiterung (aus den Waffendaten erzeugte Standardmunition).'}
for r, k in enumerate(meaning, 2):
    wsrc.cell(row=r, column=1, value=k); wsrc.cell(row=r, column=2, value=f"=COUNTIF('{G}'!AC$2:AC${LAST},A{r})"); wsrc.cell(row=r, column=3, value=meaning[k]).alignment = Alignment(wrap_text=True, vertical='top')
r = 10
wsrc.cell(row=r, column=1, value='Regelwerke und ihre Verfügbarkeit für den Abgleich').font = BOLD
books = [('Dark Heresy 2 Core Rulebook', 'FEHLT (Claude); DH2-Werte nur für 5 Gegenstände durch den SL geprüft'), ('Imperium Maledictum Grundregelwerk (deutsch)', 'FEHLT (Claude); IM S. 151 für 4 Gegenstände durch den SL geprüft'), ('Enemies Within', 'FEHLT'), ('Enemies Without', 'FEHLT'), ('Enemies Beyond', 'FEHLT'), ('Weitere Ausrüstungsquellen', 'nicht bekannt / nicht verfügbar')]
for i, (b_, st_) in enumerate(books, r + 1):
    wsrc.cell(row=i, column=1, value=b_); wsrc.cell(row=i, column=3, value=st_)
r = r + len(books) + 3
wsrc.cell(row=r, column=1, value='Behauptete Bücher im Item-Datensatz (nicht verifiziert)').font = BOLD
for i, (b_, n_) in enumerate(stats['bookClaimsInDataset'].items(), r + 1):
    wsrc.cell(row=i, column=1, value=b_); wsrc.cell(row=i, column=2, value=n_)
wsrc.cell(row=r + len(stats['bookClaimsInDataset']) + 2, column=1, value='So hilfst du beim Abgleich: im Blatt „Gegenstände“ Spalte AC (Status), AD/AE (Quelle, Seite), AF (offizielle DH2-Stufe), AG (offizielle IM-Klasse) ausfüllen. Abweichungen zum Datensatz zeigt AH; das Importscript meldet sie als CONFLICT-Hinweis.')

# ------------------------------------------------------------------ Zurückgezogene Vorschläge
ww = sheet(wb, 'Zurückgezogene Vorschläge', ['Gegenstand', 'Kompendium', 'Bleibt (Datensatz)', 'Früherer Vorschlag (Phase 1)', 'Preis (Solar)', 'Ergebnis der Prüfung', 'Frühere Begründung'], [30, 14, 16, 18, 12, 70, 90])
for r, w_ in enumerate(data['withdrawnProposals'], 2):
    for c, v in enumerate([w_['name'], w_['compendium'], w_['kept'], w_['formerProposal'], w_['price'], w_['outcome'], w_['formerReason']], 1):
        cell = ww.cell(row=r, column=c, value=v); cell.alignment = Alignment(wrap_text=True, vertical='top'); cell.border = BOX
    if w_['refuted']: ww.cell(row=r, column=6).fill = FILL['red']
ww.auto_filter.ref = f"A1:G{len(data['withdrawnProposals'])+1}"

# ------------------------------------------------------------------ Dubletten
wd = sheet(wb, 'Dubletten', ['Gruppe', 'Itemeintrag', 'UUID', 'Kompendium', 'Quelle (Datensatz)', 'Preis', 'Verfügbarkeit', 'Daten identisch?', 'Unterschiedliche Felder', 'Empfehlung (keine automatische Zusammenführung)'], [24, 26, 38, 14, 20, 10, 16, 12, 70, 80])
r = 2
for g in data['duplicateAnalysis']:
    diff = '; '.join(f"{d['field']}: {' | '.join(str(v) for v in d['values'])}" for d in g['differingFields'])
    for m in g['members']:
        for c, v in enumerate([g['name'], m['itemId'], m['itemUuid'], m['compendium'], m['source'], m['price'], m['availability'], 'ja' if g['identicalData'] else 'nein', diff or None, g['recommendation']], 1):
            cell = wd.cell(row=r, column=c, value=v); cell.alignment = Alignment(wrap_text=True, vertical='top'); cell.border = BOX
        r += 1
wd.auto_filter.ref = f'A1:J{r-1}'

# ------------------------------------------------------------------ Tag-Prüfung
wt = sheet(wb, 'Tag-Prüfung', ['Gegenstand', 'Typ', 'Bisherige Tags', 'Vorschlag (streng)', 'Entfällt', 'Neu', 'Grund', 'Beleg (Beschreibung / Typregel)', 'Ergebnis'], [30, 12, 36, 36, 24, 24, 50, 80, 20])
for r, t in enumerate(data['tagReview'], 2):
    for c, v in enumerate([t['name'], t['type'], ', '.join(t['current']) or None, ', '.join(t['proposed']) or None, ', '.join(t['removed']) or None, ', '.join(t['added']) or None, t['reason'], t['evidence'], t['verdict']], 1):
        cell = wt.cell(row=r, column=c, value=v); cell.alignment = Alignment(wrap_text=True, vertical='top'); cell.border = BOX
    if t['verdict'] == 'strittig': wt.cell(row=r, column=9).fill = FILL['yellow']
wt.auto_filter.ref = f"A1:I{len(data['tagReview'])+1}"

# ------------------------------------------------------------------ Entscheidungen
we = wb.create_sheet('Entscheidungen')
we.column_dimensions['A'].width = 44; we.column_dimensions['B'].width = 120
dec = data['decisions']
lines = [('Hinweis', dec['note']),
         ('Verkauf', 'Variante B freigegeben: jede bestätigte Halbierung des Verkaufspreises verbessert die Käuferverfügbarkeit um zwei Stufen; Untergrenze Ubiquitous; Unique bleibt gesperrt (SL).'),
         ('Lagerbestände', 'Mengentabelle freigegeben (UB/AB unbegrenzt, PL ×4, CM ×3, AV ×2, SC ×1, RA/VR ×½ aufgerundet, ER/NU genau 1, Unique nur SL-Freigabe). „Unbegrenzt“ gilt nur für die Stückzahl nach erfolgreich festgestellter Marktverfügbarkeit. Der vereinfachte Lagermodus bleibt als Systemeinstellung.'),
         ('Bestehende lokale Modifikatoren', 'steps × 2 (−1 → −2, +1 → +2), idempotent mit Marker unit = "stage". Gilt nur für bestehende lokale Marktmodifikatoren. Neue SL-Modifikatoren in einzelnen Stufen.'),
         ('Fertigungsqualität', 'Poor −1, Common 0, Good +2, Best +4 unverändert.'),
         ('Einzelwerte', 'Combi-tool Rare, Disguise Kit Very Rare, Multi Compass Near Unique, Stummer Average, Laud Hailer Scarce (verbindlich, vom SL am Regelwerk geprüft).'),
         ('Nicht regulär handelbar', 'weapons:Improvised, weapons:Unarmed: aus der Katalogansicht auszuschließen (Phase 2: Item-Flag), Systemgegenstände bleiben erhalten.'),
         ('Standardmunition', 'Separater Hausregelvorschlag, getrennt von den Einzelbewertungen dokumentiert.'),
         ('Dubletten', 'Nur Analyse, keine Zusammenführung oder Löschung.')]
for i, (k, v) in enumerate(lines, 1):
    we.cell(row=i, column=1, value=k).font = BOLD; c = we.cell(row=i, column=2, value=v); c.alignment = Alignment(wrap_text=True, vertical='top')

# ------------------------------------------------------------------ 9 Verkauf (Simulation)
wv = wb.create_sheet('Verkauf (Simulation)')
wv['A1'] = 'Käufersuche / Preis drücken: Vergleich der Varianten A (1 Stufe), B (2 Stufen), C (3 Stufen) je Halbierung. „Alt“ = bisherige Vier-Stufen-Leiter. Alle Werte: Chance in %, einen Käufer zu finden, nach k Pushes (Neue Matrix aus dem Auftrag).'
wv['A1'].font = BOLD
dev = sim['deviation']
for i, t in enumerate(['Kennzahl (Stufen Scarce bis Near Unique, alle 6 Profile)', 'Alt', 'A', 'B', 'C'], 1):
    c = wv.cell(row=3, column=i, value=t); c.font = HFONT; c.fill = FILL['head']
for r, (label, key) in enumerate([('Ø Abweichung der Chance nach 1 Push von „Alt“ (Prozentpunkte)', 'meanAbsDiffPush1'), ('Ø Abweichung der Chance nach 2 Pushes von „Alt“', 'meanAbsDiffPush2'), ('Ø Chance, bis zu 3 Pushes einen Käufer zu finden (%)', 'meanTotalFound'), ('Ø erwarteter Erlösanteil (1,0 = reguläres Angebot)', 'meanExpectedFactor')], 4):
    wv.cell(row=r, column=1, value=label)
    wv.cell(row=r, column=2, value=dev['OLD'].get(key, '–'))
    for c, v in enumerate('ABC', 3): wv.cell(row=r, column=c, value=dev[v][key])
wv['A9'] = 'FREIGEGEBEN (SL): Variante B, zwei Stufen je Halbierung, Untergrenze Ubiquitous, Unique bleibt gesperrt. Sie liegt am nächsten an der bisherigen Vier-Stufen-Leiter (Ø 9 Prozentpunkte Abweichung) bei fast identischem Erlös; A macht Push für seltene Waren fast wirkungslos, C macht jeden Gegenstand nach zwei Pushes praktisch immer verkäuflich.'
wv['A9'].alignment = Alignment(wrap_text=True); wv.row_dimensions[9].height = 48
heads = ['Profil', 'Stufe', 'Alt 0', 'Alt 1', 'Alt 2', 'A 0', 'A 1', 'A 2', 'B 0', 'B 1', 'B 2', 'C 0', 'C 1', 'C 2', 'Ø Erlös Alt', 'Ø Erlös A', 'Ø Erlös B', 'Ø Erlös C', 'Käufer ≤3 Pushes Alt', 'A', 'B', 'C']
for i, t in enumerate(heads, 1):
    c = wv.cell(row=11, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True)
for r, row in enumerate(sim['sale'], 12):
    vals = [sim['profileNames'][row['profile']], row['stage']]
    for v in ('OLD', 'A', 'B', 'C'): vals += [row[v]['push0'], row[v]['push1'], row[v]['push2']] if v != 'OLD' else [row[v]['push0'], row[v]['push1'], row[v]['push2']]
    vals += [round(row[v]['expectedFactor'], 3) for v in ('OLD', 'A', 'B', 'C')] + [round(row[v]['pFoundTotal'] * 100, 1) for v in ('OLD', 'A', 'B', 'C')]
    for c, v in enumerate(vals, 1): wv.cell(row=r, column=c, value=v)
wv.column_dimensions['A'].width = 62; wv.column_dimensions['B'].width = 16
wv.freeze_panes = 'C12'

# ------------------------------------------------------------------ 10 Lagerbestand (Vorschlag)
wl = wb.create_sheet('Lagerbestand (freigegeben)')
for i, t in enumerate(['Stufe', 'Faktor (Vorschlag)', 'Menge Basis 1 (Urzeit/Feudal)', 'Menge Basis 5 (Ø 1W10)', 'Menge Basis 10 (SL-Standard)', 'Heute (4 Stufen) Basis 1', 'Basis 5', 'Basis 10'], 1):
    c = wl.cell(row=1, column=i, value=t); c.font = HFONT; c.fill = FILL['head']; c.alignment = Alignment(wrap_text=True)
FACT = {None: 'unbegrenzt', 'one': 'immer 1', 'release': 'nur SL-Freigabe'}
for r, s in enumerate(sim['stock'], 2):
    m = s['multiplier']
    wl.cell(row=r, column=1, value=s['stage']); wl.cell(row=r, column=2, value=FACT.get(m, f'×{m}') if isinstance(m, str) or m is None else f'×{m}')
    for c, k in enumerate(['qtyBase1', 'qtyBase5', 'qtyBase10', 'oldQtyBase1', 'oldQtyBase5', 'oldQtyBase10'], 3): wl.cell(row=r, column=c, value=s[k])
for c, w in zip('ABCDEFGH', [18, 18, 18, 18, 18, 16, 12, 12]): wl.column_dimensions[c].width = w
notes = ['FREIGEGEBEN (SL) als Regelentscheidung, nicht als Migration. Heute (IM S. 120): Basismenge je Profil (Urzeit/Feudal 1, Agrar/Schrein 1W10, Makropol/Fabrik SL-Entscheid); Verbreitet ×2, Knapp ×1, Selten ×½ (aufgerundet), Exotisch nur SL-Freigabe.',
         'Vorschlag für elf Stufen: Ankerpunkte bleiben erhalten (Average ×2 = bisher „Verbreitet“, Scarce ×1, Rare/Very Rare ×½). Darüber leichter, darunter eine Menge von 1 sobald etwas gefunden wurde.',
         'Ubiquitous und Abundant: unbegrenzt (Alltagsware; ein Vorrat von 2 Rationspaketen auf einer Feudalwelt wäre unsinnig). Plentiful ×4, Common ×3.',
         'Extremely Rare und Near Unique: immer genau 1 Stück, unabhängig von der Basismenge (kein „Fundgrube“-Effekt auf Fabrik-/Makropolwelten). Unique: nur SL-Freigabe.',
         'Auswirkung gegenüber heute: alltägliche Verbrauchsgüter unbegrenzt; professionelle Ausrüstung (Average/Scarce) unverändert; seltene Gegenstände unverändert; ER/NU erstmals auch ohne SL-Freigabe kaufbar (1 Stück) – das ist eine Folge der neuen Matrix (ER/NU haben nun Marktchancen).',
         'Bis zur Freigabe bleibt die vereinfachte Lagerverwaltung („simple“: unbegrenzt) unverändert.']
for i, t in enumerate(notes, 15): wl.cell(row=i, column=1, value=t)

# ------------------------------------------------------------------ 11 Lesehilfe
wh = wb.create_sheet('Lesehilfe')
wh.column_dimensions['A'].width = 120
txt = [('Dark Maledictum – Availability Audit (Phase 1)', True), ('Phase 1b: Dieses Dokument ändert nichts an Kompendien oder Marktmechanik. Es gibt KEINE Einzelneubewertung mehr: der gespeicherte DH2-Wert bleibt, bis eine Quelle etwas anderes belegt.', False), ('', False),
       ('So wird gearbeitet', True), ('1. Blatt „Gegenstände“ filtern und prüfen. Vorschläge stehen in Spalte O (Englisch), die Begründung in Spalte S.', False), ('2. Eigene Entscheidung in Spalte Y („Manuelle SL-Korrektur“, Dropdown mit den elf Stufen) eintragen. Leer = Vorschlag gilt.', False), ('3. Spalte Z = Y, sonst O (Formel). Statistik, Marktverfügbarkeit und Kategorien rechnen live damit.', False), ('4. Datei speichern und mit scripts/availability-audit/import-audit.py validieren (siehe docs/availability-audit/README.md).', False), ('', False),
       ('Prüfstatus', True), ('🟢 Beibehalten – bestehende Verfügbarkeit plausibel', False), ('🔵 Neubewertung – neue Verfügbarkeit vorgeschlagen (Einzelbewertung oder Regelableitung Munition)', False), ('🟡 Prüfung erforderlich – manuelle Entscheidung sinnvoll (Wert evtl. unverändert vorgeschlagen)', False), ('🔴 Fehler – fehlende oder widersprüchliche Daten', False), ('🟣 SL-exklusiv – narrativer oder besonders geschützter Gegenstand (Wert unverändert)', False), ('⚪ Nicht regulär handelbar – Improvised, Unarmed (Preis 0): aus der Katalogansicht auszuschließen, Systemgegenstand bleibt', False), ('', False), ('Quellenabgleich (Spalte AC)', True), ('VERIFIED am Originalregelwerk geprüft · MATCHED eindeutig einem Gegenstand einer anderen Quelle zugeordnet · DERIVED abgeleitet · UNVERIFIED nicht möglich · CONFLICT widersprüchliche Quellen · CUSTOM eigene Erweiterung. Eine Quellenangabe im Item-Datensatz genügt nicht für VERIFIED.', False), ('', False),
       ('Bewertungssicherheit', True), ('Hoch = vom SL am Regelwerk geprüft (VERIFIED). Mittel = Wert aus dem Datensatz, nicht beanstandet. Niedrig = Auffälligkeit, SL-Entscheidung sinnvoll.', False), ('Claude hatte in dieser Umgebung kein Regelbuch; alles außer den fünf vom SL geprüften Gegenständen ist UNVERIFIED, MATCHED oder CUSTOM.', False), ('', False),
       ('Grenzen der Datenlage', True), ('Die IM-Verfügbarkeit steht nur dort, wo der SL sie geprüft hat (Spalte L). Deutsche Gegenstandsnamen (Spalte E) existieren im System nicht.', False), ('Die Regelherkunft „IM“ ist nur über den Preisstatus „IM-Tabellenpreis“ belegt; 126 Gegenstände ohne Quellenfeld sind UNKNOWN (viele davon vermutlich DH2-Kernregeln, aber nicht belegt).', False), ('Die UUIDs werden mit dem gleichen Algorithmus wie beim Pack-Build (gulpfile.js) berechnet und sind in einem gebauten System zu prüfen.', False)]
for i, (t, b) in enumerate(txt, 1):
    c = wh.cell(row=i, column=1, value=t); c.alignment = Alignment(wrap_text=True)
    if b: c.font = BOLD

# order of the sheets
order = [G, 'Statistik', 'Änderungen', 'Manuelle Prüfung', 'Marktverfügbarkeit', 'Datenqualität', 'Kategorien', 'Quellenabdeckung', 'Zurückgezogene Vorschläge', 'Dubletten', 'Tag-Prüfung', 'Munition (Hausregel)', 'Verkauf (Simulation)', 'Lagerbestand (freigegeben)', 'Entscheidungen', 'Stufen', 'Lesehilfe']
wb._sheets = [wb[n] for n in order]
wb.active = 0
target = OUT / 'Dark_Maledictum_Availability_Audit.xlsx'
wb.save(target)
print('written', target, 'items', N, 'changes', len(chg), 'manual', len(man), 'quality rows', rr - 2)
