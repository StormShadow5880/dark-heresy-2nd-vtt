#!/usr/bin/env python3
"""Availability audit: validates the workbook the GM has checked and turns it into a migration data set.

    python3 scripts/availability-audit/import-audit.py Dark_Maledictum_Availability_Audit.xlsx --out migration.json [--approve] [--apply-ammo-rule]

It READS the workbook and the audit JSON and WRITES ONLY the file given with --out. It never touches the compendia (src/packs), the prices or the
market code; the later migration (Phase 2) consumes the data set. The only column the GM is expected to edit is Y ("Manuelle SL-Korrektur").
The final value is computed here (Y, otherwise the proposal in O; with --apply-ammo-rule the separate standard-ammunition house rule of column AK counts as the proposal): cached results of workbook formulas are never trusted.
Source-check columns AC-AG (status, source, page, official DH2 stage, official IM class) are validated and carried into the data set; a deviation from the stored value is reported as a CONFLICT warning.
Exit code 0 = valid, 1 = errors (nothing is written), 2 = usage.
"""
import argparse, json, pathlib, sys, re, datetime
from openpyxl import load_workbook

ROOT = pathlib.Path(__file__).resolve().parents[2]
DEFAULT_JSON = ROOT / 'docs' / 'availability-audit' / 'dark-maledictum-availability-audit.json'
SC_STATUS = ['VERIFIED', 'MATCHED', 'DERIVED', 'UNVERIFIED', 'CONFLICT', 'CUSTOM']
IM_CLASSES = ['Verbreitet', 'Knapp', 'Selten', 'Exotisch', 'offen']
STAGES = ['Ubiquitous', 'Abundant', 'Plentiful', 'Common', 'Average', 'Scarce', 'Rare', 'Very Rare', 'Extremely Rare', 'Near Unique', 'Unique']
COLS = {'A': 'Item-ID', 'B': 'UUID', 'D': 'Gegenstandsname Englisch', 'J': 'Listenpreis (Solar)', 'M': 'Aktuelle Systemverfügbarkeit', 'O': 'Vorgeschlagene neue Verfügbarkeit', 'Y': 'Manuelle SL-Korrektur'}
UUID_RE = re.compile(r'^Compendium\.[a-z0-9-]+\.[a-z0-9-]+\.Item\.[A-Za-z0-9]{16}$')
MIGRATION_VERSION = 2


def norm(v):
    if v is None: return None
    v = str(v).strip()
    return v or None


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('workbook'); ap.add_argument('--json', default=str(DEFAULT_JSON), help='audit JSON the workbook was built from')
    ap.add_argument('--out', help='migration data set to write (omit for a dry run)'); ap.add_argument('--approve', action='store_true', help='mark every valid row as approved (your explicit sign-off)')
    ap.add_argument('--apply-ammo-rule', action='store_true', help='take the separate standard-ammunition house rule (column AK) as the proposal')
    a = ap.parse_args(argv)
    out_path = pathlib.Path(a.out).resolve() if a.out else None
    if out_path and (ROOT / 'src') in [out_path, *out_path.parents]:
        print('Refusing to write inside src/: the compendia are not changed by this script.', file=sys.stderr); return 2

    base = json.loads(pathlib.Path(a.json).read_text(encoding='utf-8'))
    base_items = {i['itemUuid']: i for i in base['items']}
    base_ids = {i['itemId']: i for i in base['items']}
    wb = load_workbook(a.workbook, data_only=True, read_only=False)
    if 'Gegenstände' not in wb.sheetnames:
        print('Sheet "Gegenstände" not found.', file=sys.stderr); return 1
    ws = wb['Gegenstände']
    errors, warnings, rows = [], [], []

    for col, title in COLS.items():
        if norm(ws[f'{col}1'].value) != title: errors.append(f'Header {col}1 is "{ws[f"{col}1"].value}", expected "{title}" (wrong or modified workbook).')
    if errors:
        print('\n'.join(errors), file=sys.stderr); return 1

    seen = set()
    for r in range(2, ws.max_row + 1):
        item_id, uuid = norm(ws[f'A{r}'].value), norm(ws[f'B{r}'].value)
        if not item_id and not uuid: continue
        where = f'row {r} ({item_id})'
        if item_id in seen: errors.append(f'{where}: duplicate Item-ID.')
        seen.add(item_id)
        if not uuid or not UUID_RE.match(uuid): errors.append(f'{where}: invalid UUID "{uuid}".'); continue
        ref = base_items.get(uuid)
        if ref is None or base_ids.get(item_id) is not ref: errors.append(f'{where}: Item-ID/UUID unknown to the audit JSON (the workbook belongs to another audit run).'); continue
        if norm(ws[f'D{r}'].value) != ref['name']: errors.append(f'{where}: item name changed in the workbook ("{ws[f"D{r}"].value}" instead of "{ref["name"]}"); names are not edited here.')
        price = ws[f'J{r}'].value
        if price is None or float(price) != float(ref['priceSolar']): errors.append(f'{where}: price changed or missing ({price} instead of {ref["priceSolar"]}); prices are not changed by this audit.')
        cur = norm(ws[f'M{r}'].value)
        if cur != ref['originalAvailability']: errors.append(f'{where}: "Aktuelle Systemverfügbarkeit" changed ({cur} instead of {ref["originalAvailability"]}); the original value is the backup and must stay.')
        prop, manual = norm(ws[f'O{r}'].value), norm(ws[f'Y{r}'].value)
        if prop != ref['proposedAvailability']: warnings.append(f'{where}: proposal column O was edited ({prop} instead of {ref["proposedAvailability"]}); use column Y for corrections. The edit is ignored, the audit proposal is kept.')
        if manual is not None and manual not in STAGES: errors.append(f'{where}: manual correction "{manual}" is not one of the eleven stages.'); continue
        ammo = norm(ws[f'AK{r}'].value)
        proposal = ref['proposedAvailability']
        if a.apply_ammo_rule and ref['houseRuleAmmo'] and ref['houseRuleAmmo']['proposedAvailability']: proposal = ref['houseRuleAmmo']['proposedAvailability']
        final = manual if manual else proposal
        sc_status, sc_src, sc_page, sc_dh2, sc_im = (norm(ws[f'{c}{r}'].value) for c in ('AC', 'AD', 'AE', 'AF', 'AG'))
        if sc_status and sc_status not in SC_STATUS: errors.append(f'{where}: source status "{sc_status}" is none of {SC_STATUS}.'); continue
        if sc_dh2 and sc_dh2 not in STAGES: errors.append(f'{where}: official DH2 stage "{sc_dh2}" is not one of the eleven stages.'); continue
        if sc_im and sc_im not in IM_CLASSES: errors.append(f'{where}: official IM class "{sc_im}" is none of {IM_CLASSES}.'); continue
        if sc_status == 'VERIFIED' and not (sc_dh2 or sc_im): errors.append(f'{where}: VERIFIED needs the official DH2 stage (AF) or IM class (AG).'); continue
        if sc_status == 'VERIFIED' and not (sc_src or ref['sourceCheck'].get('verifiedBy')): errors.append(f'{where}: VERIFIED needs the verified rule source (AD).'); continue
        if sc_status and sc_status != ref['sourceCheck']['status']: warnings.append(f'{where}: source status changed to {sc_status} (was {ref["sourceCheck"]["status"]}).')
        if sc_dh2 and sc_dh2 != cur: warnings.append(f'{where}: CONFLICT: official DH2 stage {sc_dh2} differs from the stored value {cur}. Decide in column Y.')
        if ref['reviewStatus'] == 'nonTradable': final = None
        if final is None and ref['reviewStatus'] == 'nonTradable': pass
        elif final is None:
            warnings.append(f'{where}: no availability (data error, status {ref["reviewStatus"]}); stays unresolved and is not migrated.')
        elif final == 'Unique':
            warnings.append(f'{where}: final availability is Unique (only SL-released; check that it is a truly unique item).')
        rows.append({
            'itemId': item_id, 'itemUuid': uuid, 'name': ref['name'], 'compendium': ref['compendium'],
            'originalAvailability': ref['originalAvailability'],
            'proposedAvailability': ref['proposedAvailability'], 'manualOverride': manual,
            'finalAvailability': final, 'finalIndex': STAGES.index(final) if final else None,
            'changed': bool(final) and final != ref['originalAvailability'], 'decision': 'nonTradable' if ref['reviewStatus'] == 'nonTradable' else ('manual' if manual else ('ammoRule' if (a.apply_ammo_rule and ref['proposalType'] == 'houseRuleStandardAmmo' and final == proposal) else ('proposal' if final else 'unresolved'))),
            'tradable': ref['tradable'], 'sourceCheck': {'status': sc_status or ref['sourceCheck']['status'], 'source': sc_src, 'page': sc_page, 'officialDh2': sc_dh2 or ref['sourceCheck']['officialDh2'], 'officialIm': sc_im or ref['sourceCheck']['officialIm'], 'conflictWithDataset': bool(sc_dh2 and sc_dh2 != cur)},
            'proposalType': ref['proposalType'], 'tags': ref['tagsProposed'], 'tagsOriginal': ref['tagsCurrent'], 'approved': bool(a.approve and final),
        })
    missing = set(base_items) - {r['itemUuid'] for r in rows}
    if missing: errors.append(f'{len(missing)} items of the audit are missing in the workbook (e.g. {sorted(missing)[:3]}).')

    for w in warnings: print('WARNING', w)
    for e in errors: print('ERROR', e, file=sys.stderr)
    changed = [r for r in rows if r['changed']]
    summary = {'rows': len(rows), 'changed': len(changed), 'manualOverrides': sum(1 for r in rows if r['decision'] == 'manual'), 'unresolved': sum(1 for r in rows if r['decision'] == 'unresolved'), 'nonTradable': sum(1 for r in rows if r['decision'] == 'nonTradable'), 'ammoRuleApplied': sum(1 for r in rows if r['decision'] == 'ammoRule'), 'warnings': len(warnings), 'errors': len(errors)}
    print(json.dumps(summary, ensure_ascii=False))
    if errors: return 1
    if out_path:
        out_path.write_text(json.dumps({
            'schema': 'dark-maledictum-availability-migration/1', 'migrationVersion': MIGRATION_VERSION,
            'createdFrom': pathlib.Path(a.workbook).name, 'auditSchema': base['schema'], 'createdAt': datetime.date.today().isoformat(),
            'note': 'Phase 1 output. Contains NO compendium change. `backup` holds the original availability of every item for the way back. A Phase 2 migration must be idempotent (skip items whose current value already equals finalAvailability) and must not change prices, item IDs or UUIDs.',
            'summary': summary,
            'backup': {r['itemUuid']: r['originalAvailability'] for r in rows},
            'items': rows,
        }, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print('written', out_path)
    return 0


if __name__ == '__main__':
    sys.exit(main())
