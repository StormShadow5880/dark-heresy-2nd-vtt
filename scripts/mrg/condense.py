#!/usr/bin/env python3
"""Replaces the long handbook texts in the MRG pack sources by short descriptions in the style of the Dark Heresy 2 entries.

Goods: the texts in scripts/mrg/descriptions/<pack>.json (written by hand, mechanics kept, flavour shortened).
Curios and services: built from the data of the entry itself.
The full handbook texts stay in the flag `dark-heresy-2nd.mrg.handbook` of every entry. Run once; idempotent. Afterwards run gm-note.py (moves the house block into the GM note).
"""
import json, re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parents[2]
SEP = '\n\n----------\n\nDark Maledictum · House rules and import notes'
GOODS = ['weapons', 'armour', 'ammo', 'weapon-mods', 'tools', 'gear', 'consumables', 'cybernetics', 'armour-mods']
norm = lambda s: re.sub(r'[^a-z]', '', s.lower())


def load(p): return [json.loads(s) for s in (ROOT / f'src/packs/{p}/mrg.yml').read_text(encoding='utf-8').split('\n---\n')]
def save(p, docs): (ROOT / f'src/packs/{p}/mrg.yml').write_text('\n---\n'.join(json.dumps(d, ensure_ascii=False) for d in docs) + '\n', encoding='utf-8')
def first_sentence(t):
    t = re.sub(r'\s+', ' ', t).strip()
    return re.split(r'(?<=[.!?])\s+(?=[A-Z“‘(])', t)[0]
def mrg(d): return d['flags']['dark-heresy-2nd']['mrg']
def sections(d): return mrg(d).get('handbook', {}).get('sections', [])
def section(d, prefix):
    for s in sections(d):
        if s['label'].startswith(prefix): return s['text']
    return ''


def house_lines(desc, d):
    """the lines of the old house block that carry a rule or a note (not the trait list or the hands)"""
    if 'House rules and import notes' not in desc: return []
    block = desc.split('House rules and import notes', 1)[1].strip().split('\n\n')
    special = {norm(k) for k, v in (d['system'].get('special') or {}).items() if v}
    out = []
    for ln in block:
        ln = ln.strip()
        if not ln or re.fullmatch(r'\d+ hand\(s\)', ln): continue
        toks = [norm(re.sub(r'\(.*?\)', '', t)) for t in ln.split(',')]
        if special and all(t in special for t in toks): continue
        out.append(ln)
    return out


def with_house(text, lines): return text + (SEP + '\n\n' + '\n\n'.join(lines) if lines else '')


def goods():
    for p in GOODS:
        texts = json.loads((ROOT / f'scripts/mrg/descriptions/{p}.json').read_text(encoding='utf-8'))
        docs = load(p)
        for d in docs:
            old = d['system']['description']
            if d['name'] not in texts: sys.exit(f'no text for {p}: {d["name"]}')
            lines = house_lines(old, d) if 'Original entry' in old or 'Table entry' in old else house_lines(old, d)
            d['system']['description'] = with_house(texts[d['name']], lines)
        save(p, docs)


def curios():
    docs = load('mrg-curios')
    for d in docs:
        n = mrg(d).get('d100')
        d['system']['description'] = with_house(f'Curio {n:02d} on the Curios Table. A small object of little or no solar worth that may mean much to its owner and helps to flesh out their history. Availability Common; no Qualities or Flaws unless noted.' if isinstance(n, int) else 'A small curio of little or no solar worth. Availability Common.', ['Curio without a sale price.'])
    save('mrg-curios', docs)


def stat_block(d):
    for s in sections(d):
        paras = [q.strip() for q in s['text'].split('\n\n') if q.strip()]
        if len(paras) > 2 and paras[0].isupper():
            for i in range(1, len(paras)):
                if paras[i] == paras[0]: return '\n'.join(paras[i + 1:]).replace('\n', ' · ', 0)
    return ''


def services():
    docs = load('mrg-services')
    for d in docs:
        m = mrg(d); cat = m['category']; sub = m['service']; q = m.get('qualityOrUnit', ''); price_mode = m.get('priceMode', 'fixed')
        old = d['system']['description']
        if cat == 'Medicae':
            t = section(d, 'Test'); r = section(d, 'Typical result')
            body = f'{sub}, {q} quality. Test: {t}. Typical result: {r.rstrip(".")}. Use the NPC’s matching skill for the Test, or take the typical result as a quick, risk-free outcome.'
        elif cat == 'Voidship Travel':
            body = f'Voidship passage, {q} quality, {sub.lower()}. {first_sentence(section(d, "Passage"))}'
            if sub == 'In-system': body += ' In-system travel costs one tenth of the inter-system price.'
        elif cat in ('City/Hive Travel', 'Planetary Travel'):
            wt = ''
            for s in sections(d):
                if re.fullmatch(r'.* World', s['label']):
                    wt = [x for x in s['text'].split('\n\n') if not x.isupper()][0]
            body = f'{cat}, {q} quality, on a {m.get("service","").lower() or "world"}. {first_sentence(wt)}'
        elif cat == 'Hirelings':
            intro = ''
            for s in sections(d):
                ps = [x for x in s['text'].split('\n\n') if x.strip() and not x.isupper()]
                if ps and 'Price per mission' in s['label']: intro = first_sentence(ps[0])
            body = f'Hireling for one mission: {sub}. {intro}\n\n{stat_block(d)}'.rstrip()
        elif cat.startswith('Messages'):
            where = {'Messages Across Planets': 'across a planet', 'Messages Within Systems': 'within a system', 'Messages Between Systems': 'between star systems'}[cat]
            fac = section(d, 'Primary faction')
            body = f'{sub}: sends a message {where}. Primary faction: {fac}.'
        else:
            body = 'Research in the archives of the Imperium. The Adeptus Administratum holds most records, the Adeptus Mechanicus its technical data, which may need a Tech-Priest to translate. Access can require specialised branches; the price depends on the request.'
        mode = {'fixed': 'Service with a fixed price.', 'quote': 'Service priced on request: the GM sets the price.', 'blocked': 'Service not available in the Manufactorum: GM only.'}[price_mode]
        d['system']['description'] = with_house(body, [mode, 'Not an inventory item.'])
    save('mrg-services', docs)


if __name__ == '__main__':
    goods(); curios(); services()
