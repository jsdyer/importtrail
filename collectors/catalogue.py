"""Offline storage shared by the monthly collector and Pages builder."""
from collections import defaultdict
import json
import lzma
import re
from validation import verify

# This general merchandise directory leaves out explosives, arms, and military goods.
EXCLUDED = ('36', '93', '8710', '890610', '901310', '2844')
RESTRICTED = re.compile(r'\b(?:military|warships?|ammunition|weapons?|firearms?|missiles?|munitions?|explosives?)\b', re.I)
SECTORS = [
    (5,'Animals and seafood'), (14,'Plants and crops'), (24,'Food and drink'),
    (27,'Minerals and fuels'), (38,'Chemicals and personal care'), (40,'Plastics and rubber'),
    (43,'Leather and bags'), (49,'Wood, paper and print'), (60,'Textiles'),
    (67,'Clothing'), (71,'Glass, stone and jewellery'), (83,'Metals and tools'),
    (84,'Machinery and computers'), (85,'Electronics'), (89,'Transport'),
    (91,'Optics, instruments and clocks'), (95,'Recreation'), (99,'Other goods'),
]


def eligible(code, description):
    return (bool(re.fullmatch(r'[0-9]{6}',code)) and not code.startswith(EXCLUDED)
            and not RESTRICTED.search(description))


def sector(code):
    return next(name for end,name in SECTORS if int(code[:2]) <= end)


def pack(directory, records):
    """One reproducible compressed JSON file per HS chapter and trade year."""
    chapters = defaultdict(dict)
    for code, row in sorted(records.items()):
        chapters[code[:2]][code] = row
    directory.mkdir(parents=True)
    for chapter, group in chapters.items():
        raw = json.dumps(group,ensure_ascii=False,separators=(',',':'),sort_keys=True).encode()
        (directory/f'{chapter}.json.xz').write_bytes(lzma.compress(raw,preset=6))


def unpack(directory):
    for path in sorted(directory.glob('*.json.xz')):
        rows = json.loads(lzma.decompress(path.read_bytes()))
        for code, row in rows.items():
            if path.name != code[:2]+'.json.xz':
                raise ValueError('Unexpected HS chapter')
            yield code,row


def expand(root, meta, custom):
    products = {}
    for year in sorted(meta['years']):
        directory = root/'data/chapters'/year
        if not directory.is_dir():
            raise ValueError(f'Missing source snapshot for {year}')
        rows=dict(unpack(directory))
        if 'reconciliation' in meta['years'][year]:
            verify(rows,meta['years'][year]['reconciliation'])
        for code,row in rows.items():
            products.setdefault(code,{'years':{}})['years'][year] = row
    labels = {}
    for code, item in list(products.items()):
        years = item['years']
        descriptions = {y:r['description'] for y,r in years.items() if r['description']}
        if (not any(r['firms'] for r in years.values()) or
                not all(eligible(code,r['description']) for r in years.values())):
            del products[code]
            continue
        fallback = descriptions[max(descriptions)] if descriptions else 'Product code '+code
        labels[code] = custom.get(code,[fallback,sector(code)])
        for row in years.values():
            if not row['description']:
                row['description'] = fallback
                row['description_source'] = 'ISED '+max(descriptions) if descriptions else 'Code only'
    return products,labels
