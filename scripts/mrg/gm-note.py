#!/usr/bin/env python3
"""Splits the "Dark Maledictum · House rules and import notes" block off the MRG descriptions.

Rules and profile lines (sentences, alternative profiles with "•") stay in the description, without a heading.
Management and import notes (GM review, trade lock, handle manually, price hints, trait lists) go to the GM note
`system.gmNote`, which the item sheet shows to the GM only, folded. Run after condense.py; idempotent.
"""
import json, re, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEP = '----------\n\nDark Maledictum · House rules and import notes'
MGMT = re.compile(r'GM review|Trade locked|Handle manually|Reference price needed|^Check |Possible variant|Not an inventory item|Curio without|^Service |GM release|Described in the text|Released for trade|magazinePrice|Set price')
FIXES = {'Als Schneidwerkzeug im Nahkampf −20 auf KG.': 'As a cutting tool in melee: −20 Weapon Skill.'}


def is_rule(block):
    return not MGMT.search(block) and ('•' in block or re.search(r'[a-z)]\.(\s|$)', block) is not None)


def main():
    total = 0
    for path in sorted((ROOT / 'src/packs').glob('*/mrg.yml')):
        docs = [json.loads(s) for s in path.read_text(encoding='utf-8').split('\n---\n') if s.strip()]
        for d in docs:
            sysd = d.get('system')
            if not sysd: continue
            sysd.setdefault('gmNote', '')
            desc = sysd.get('description', '')
            if 'House rules and import notes' not in desc: continue
            head, _, block = desc.partition(SEP)
            blocks = [b.strip() for b in block.strip().split('\n\n') if b.strip()]
            blocks = [FIXES.get(b, b) for b in blocks]
            rules = [b for b in blocks if is_rule(b)]
            notes = [b for b in blocks if not is_rule(b)]
            sysd['description'] = '\n\n'.join([head.strip(), *rules])
            sysd['gmNote'] = '\n'.join(notes)
            total += 1
        path.write_text('\n---\n'.join(json.dumps(d, ensure_ascii=False) for d in docs) + '\n', encoding='utf-8')
    print('entries changed:', total)


main()
