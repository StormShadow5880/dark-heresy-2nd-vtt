#!/usr/bin/env python3
"""One-time move of the MRG goods (pack mrg-items) into the official compendia. One file `mrg.yml` per target pack (own _ids are kept);
gear and armour modifications get new packs (`gear`, `armour-mods`). Curios, services and the D100 table keep their own packs."""
import json, os, shutil
TARGET = {'weapon': 'weapons', 'armour': 'armour', 'tool': 'tools', 'consumable': 'consumables', 'drug': 'consumables', 'cybernetic': 'cybernetics',
          'ammunition': 'ammo', 'weaponModification': 'weapon-mods', 'gear': 'gear', 'armourModification': 'armour-mods'}
NEW_PACKS = [{'name': 'gear', 'label': 'Gear', 'path': './packs/gear', 'type': 'Item'}, {'name': 'armour-mods', 'label': 'Armour Modifications', 'path': './packs/armour-mods', 'type': 'Item'}]
src = 'src/packs/mrg-items/mrg.yml'
docs = [json.loads(x) for x in open(src, encoding='utf8').read().split('\n---\n')]
groups = {}
for d in docs: groups.setdefault(TARGET[d['type']], []).append(d)
for pack, items in groups.items():
    os.makedirs(f'src/packs/{pack}', exist_ok=True)
    open(f'src/packs/{pack}/mrg.yml', 'w', encoding='utf8').write('\n---\n'.join(json.dumps(d, ensure_ascii=False) for d in items))
    print(pack, len(items))
shutil.rmtree('src/packs/mrg-items')
s = json.load(open('src/system.json', encoding='utf8'))
packs = [p for p in s['packs'] if p['name'] != 'mrg-items']
i = next(k for k, p in enumerate(packs) if p['name'] == 'weapon-mods') + 1
packs[i:i] = NEW_PACKS
s['packs'] = packs
open('src/system.json', 'w', encoding='utf8').write(json.dumps(s, ensure_ascii=False, indent=2) + '\n')
