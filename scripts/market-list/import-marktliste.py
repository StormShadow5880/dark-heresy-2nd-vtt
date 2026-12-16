#!/usr/bin/env python3
"""
Reads the sheet "Marktliste" of the approved workbook (docs/availability-audit/Manufactorum_377.xlsx) and writes src/data/market-list.json,
the data the compendium build puts into the items (tags, SL access, tradable flag; the stage only when it differs from the DH2 value of the item).
The assignment is made by the stable UUID only (Compendium.dark-heresy-2nd.<pack>.Item.<id>). Run: python3 scripts/market-list/import-marktliste.py [xlsx]
"""
import json, re, sys
import openpyxl

STAGES = ['ubiquitous', 'abundant', 'plentiful', 'common', 'average', 'scarce', 'rare', 'veryRare', 'extremelyRare', 'nearUnique', 'unique']
ACCESS = {'Regulär': 'regular', 'SL-Freigabe': 'gm', 'Kein Handel': 'none'}
UUID = re.compile(r'^Compendium\.dark-heresy-2nd\.([a-z0-9-]+)\.Item\.([A-Za-z0-9]{16})$')

src = sys.argv[1] if len(sys.argv) > 1 else 'docs/availability-audit/Manufactorum_377.xlsx'
ws = openpyxl.load_workbook(src, data_only=True)['Marktliste']
items, errors = {}, []
for r in ws.iter_rows(min_row=4, values_only=True):
    if not r[0]:
        continue
    name, cat, de, en, idx, access, basis, ref, tags, reason, uuid, itemId, hint = r[:13]
    m = UUID.match(str(uuid or ''))
    if not m:
        errors.append(f'{name}: bad UUID {uuid}')
        continue
    pack, _id = m.groups()
    if access not in ACCESS:
        errors.append(f'{name}: unknown access {access}')
        continue
    mode = ACCESS[access]
    if mode == 'none':
        stage = None
    elif isinstance(idx, int) and 0 <= idx <= 10:
        stage = STAGES[idx]
    else:
        errors.append(f'{name}: bad index {idx}')
        continue
    taglist = [t.strip() for t in str(tags or '').split(',') if t.strip() and t.strip() != '—']
    entry = {'name': name, 'stage': stage, 'access': mode, 'tags': taglist}
    if hint and hint != '—':
        entry['hint'] = hint
    if _id in items.setdefault(pack, {}):
        errors.append(f'{name}: duplicate id {_id}')
    items[pack][_id] = entry
if errors:
    sys.exit('\n'.join(errors))
count = sum(len(v) for v in items.values())
out = {'schema': 'dark-maledictum-market-list/1', 'source': 'Manufactorum_377.xlsx, sheet Marktliste', 'count': count, 'items': {p: dict(sorted(v.items())) for p, v in sorted(items.items())}}
with open('src/data/market-list.json', 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, indent=1)
    f.write('\n')
print(count, 'items')
