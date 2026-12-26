#!/usr/bin/env python3
"""Build the Import Trail site offline from checked-in ISED snapshots."""
from datetime import datetime
from html import escape
from pathlib import Path
from string import Template
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
import json
import gzip
import re
import shutil
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"collectors"))
from catalogue import expand

from pages import BASE, OGL, embedded, neighbouring_reports, overview, profile, report_title, route, search_indexes
from search_metadata import add_search_metadata
import origin_pages
import origin_histories
import aisles
import port

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r'[a-z0-9][a-z0-9-]*')


def read(path):
    return json.loads(path.read_text(encoding='utf-8'))


def load(root):
    labels = read(root/'config/products.json')
    meta = read(root/'data/editions.json')
    datetime.fromisoformat(meta['checked_at'].replace('Z', '+00:00'))
    if not labels or not meta['years'] or not all(re.fullmatch(r'\d{4}', y) for y in meta['years']):
        raise ValueError('Missing products or dated editions')
    products,labels = expand(root,meta,labels)
    for code, label in labels.items():
        if not re.fullmatch(r'\d{6}',code) or len(label)!=2 or not all(label):
            raise ValueError(f'Invalid configured product {code}')
        item = products[code]
        if not item['years'] or set(item['years']) - meta['years'].keys():
            raise ValueError(f'Unknown or empty edition for {code}')
        for year, record in item['years'].items():
            firms = record['firms']
            indexes = [*record['national'], *(i for group in record['origins'].values() for i in group)]
            if not record['description'] or any(len(row)!=3 or not row[0] for row in firms):
                raise ValueError(f'Invalid list for {code} in {year}')
            if any(type(i) != int or not (0 <= i < len(firms)) for i in indexes):
                raise ValueError(f'Unknown importer reference for {code} in {year}')
        products[code] = item
    return products, labels, meta


def compact_names(names):
    """Keep reference order for first-hit ranking. A size of -1 denotes an origin label."""
    labels, counts, codes, countries = [], [], {}, {}
    references, sizes, origins = [], [], []
    for name, rows in names.items():
        labels.append(name)
        counts.append(len(rows))
        for row in rows:
            label = isinstance(row, list)
            code = row[0] if label else row['code']
            references.append(codes.setdefault(code, len(codes)))
            sizes.append(-1 if label else len(row['origins']))
            if not label:
                origins.extend(countries.setdefault(s, len(countries)) for s in row['origins'])
    columns = [labels, counts, list(codes), list(countries), references, sizes, origins]
    return gzip.compress(embedded(columns).encode(), compresslevel=7, mtime=0)


def build(root=ROOT):
    root = Path(root)
    products, labels, meta = load(root)
    tool = read(root/'tool.json')
    browse = read(root/'config/browse.json')
    latest = max(meta['years'])
    frame = Template((root/'web/index.html').read_text(encoding='utf-8'))
    dest = root/'dist'
    with TemporaryDirectory(dir=root) as tmp:
        stage = Path(tmp)/'dist'
        stage.mkdir()
        for pattern in ('*.css', '*.mjs', '*.svg', '*.webp'):
            for asset in (root/'web').glob(pattern):
                shutil.copyfile(asset, stage/asset.name)
        shutil.copytree(root/'web/fonts', stage/'fonts')
        shutil.copytree(root/'web/customs-security',stage/'customs-security')
        (stage/'customs-security/content.html').unlink()
        shutil.copytree(root/'web/origin-share',stage/'origin-share')
        (stage/'origin-share/content.html').unlink()
        (stage/'data/products').mkdir(parents=True)
        shares, share_index = origin_pages.publish(root,stage/'data',products,labels,browse['aliases'])
        value_years = {}
        receipt = read(stage/'data/origin-status.json')
        totals = receipt['years']
        settings = port.options(browse,share_index,receipt,labels,latest)
        for year, receipt in totals.items():
            values = origin_pages.value_search(year, shares, share_index, labels, browse['aliases'])
            rows = values['rows']
            if (len({r[0] for r in rows}) != len(rows) or len(rows) != receipt['product_count']
                    or sum(len(r[4]) for r in rows) != receipt['pairs']):
                raise ValueError('Incomplete value search for '+year)
            value_years[year] = len(rows)
            payload = (embedded(values)+'\n').encode()
            (stage/'data'/f'value-search-{year}.json').write_bytes(payload)
            (stage/'data'/f'value-search-{year}.json.gz').write_bytes(gzip.compress(payload,mtime=0))
        shutil.copyfile(root/'data/editions.json',stage/'data/editions.json')
        cards,names = search_indexes(products,labels,browse['aliases'])
        for filename,value in [('catalog',cards),('names',names)]:
            (stage/'data'/f'{filename}.json').write_text(embedded(value)+'\n',encoding='utf-8')
        (stage/'data/names.json.gz').write_bytes(gzip.compress((stage/'data/names.json').read_bytes(),mtime=0))
        del cards,names
        per_year={}
        for year in sorted(meta['years']):
            cards,names = search_indexes(products,labels,browse['aliases'],year)
            per_year[year]=len(cards)
            catalog=(embedded(cards)+'\n').encode()
            (stage/'data'/f'catalog-{year}.json').write_bytes(catalog)
            (stage/'data'/f'catalog-{year}.json.gz').write_bytes(gzip.compress(catalog,mtime=0))
            payload=(embedded(names)+'\n').encode()
            (stage/'data'/f'names-{year}.json').write_bytes(payload)
            (stage/'data'/f'names-{year}.json.gz').write_bytes(gzip.compress(payload,compresslevel=5,mtime=0))
            (stage/'data'/f'names-{year}.compact.gz').write_bytes(compact_names(names))
            del cards,names,payload
        status = {'checked_at':meta['checked_at'], 'latest_year':int(latest), 'product_count':len(products),
                  'trade_years':[int(y) for y in sorted(meta['years'])],
                  'products_by_year':per_year, 'list_counts':{y:v['reconciliation']['counts'] for y,v in meta['years'].items()},
                  'product_year_count':sum(len(p['years']) for p in products.values())}
        (stage/'data/status.json').write_text(json.dumps(status,indent=2)+'\n',encoding='utf-8')
        urls = []

        def write(path,title,description,body):
            prefix = '../'*path.count('/') or './'
            url = BASE+path
            if path:
                head = f'<link rel="canonical" href="{url}"><meta property="og:url" content="{url}"><meta property="og:title" content="{escape(title)}"><meta property="og:description" content="{escape(description)}"><meta property="og:type" content="website">'
                trail = [{'@type':'ListItem','position':1,'name':'Import Trail','item':BASE},
                         {'@type':'ListItem','position':2,'name':'Product directory','item':BASE+'records/'}]
                if path in ('customs-security/', 'origin-share/'):
                    trail[1].update(name=title,item=url)
                elif path!='records/':
                    if path.startswith('origin-share/'):
                        trail[1].update(name='Origin shares',item=BASE+'origin-share/')
                    trail.append({'@type':'ListItem','position':3,'name':title,'item':url})
                crumbs = {'@context':'https://schema.org','@type':'BreadcrumbList','itemListElement':trail}
                head += f'<script type="application/ld+json">{embedded(crumbs)}</script>'
            else:
                head = ''
            if path.startswith('origin-share/') and path != 'origin-share/':
                head += '<link rel="stylesheet" href="../histories.css">'
            if not path:
                head += ('<link rel="stylesheet" href="./aisles.css">'
                         '<script type="module" src="./aisles.mjs"></script>')
            if path in ('', 'records/'):
                head += (f'<link rel="stylesheet" href="{prefix}catalog.css?v=1">'
                         f'<link rel="preload" href="{prefix}harbour.webp" as="image">'
                         f'<script type="module" src="{prefix}catalog.mjs?v=2"></script>')
            elif path.startswith('records/hs-'):
                head += (f'<link rel="stylesheet" href="{prefix}report.css?v=1">'
                         f'<link rel="stylesheet" href="{prefix}compare.css?v=1">'
                         f'<script type="module" src="{prefix}report.mjs?v=1"></script>')
            page = frame.substitute(title=escape(title),description=escape(description),root=prefix,body=body,head=head)
            for nav in ('records/', 'origin-share/', 'customs-security/'):
                if path.startswith(nav):
                    page = page.replace(f'href="{prefix}{nav}"', f'href="{prefix}{nav}" aria-current="page"', 1)
            if not path:
                dataset = {'@type':'Dataset','@id':BASE+'#dataset','name':'Canadian Importers Database product listings in Import Trail',
                           'description':tool['description'],'license':OGL,
                           'creator':{'@type':'Organization','name':'Innovation, Science and Economic Development Canada'},
                           'isBasedOn':[m['catalogue'] for m in meta['years'].values()],
                           'temporalCoverage':min(meta['years'])+'/'+latest,'spatialCoverage':'Canada'}
                page = add_search_metadata(page,tool,category='BusinessApplication',datasets=[dataset])
            target=stage/path
            target.mkdir(parents=True,exist_ok=True)
            (target/'index.html').write_text(page,encoding='utf-8')
            if path:
                urls.append(url)

        write('', 'Find Canadian importers by product, origin or company · Import Trail', tool['description'],
              overview(meta,products,labels,'./',featured=browse['featured'],value_years=value_years,
                       aisle=aisles.render(read(root/'config/aisles.json'), shares, share_index, totals),
                       origin_example=port.example(shares,share_index,settings),settings=settings))
        histories = origin_histories.read_profiles(root)
        history_links = ('<nav class="presets" id="histories" aria-label="Import histories"><strong>Import histories</strong>'
                         + origin_histories.links(histories,'./') + '</nav>')
        write('origin-share/','Canadian imports by country of origin and product · Import Trail',
              'Compare annual Canadian imports by origin and HS6 code in Canadian dollars. See the leading origins, percentage point changes and all-origin total for each year.',
              origin_pages.body(root,share_index,shares).replace('[[histories]]',history_links))
        for spec in histories:
            write('origin-share/'+origin_histories.path(spec),
                  *origin_histories.history(spec,histories,shares,share_index,totals))
        write('customs-security/','Canadian customs bond or deposit? CARM security calculator',
              'Compare a cash deposit with written security for release before payment in Canada. Change 12 monthly balances to see the $5,000 minimum and $10 million cap.',
              (root/'web/customs-security/content.html').read_text(encoding='utf-8'))
        write('records/','Canadian importer reports by product and trade year · Import Trail',
              f'Browse {len(products)} Canadian importer product reports by sector and HS code, including published company and origin lists.',
              overview(meta,products,labels,'../',directory=True,value_years=value_years,settings=settings))
        nearby = neighbouring_reports(products)
        for code, product in products.items():
            (stage/'data/products'/f'{code}.json').write_text(json.dumps(product,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
            name = labels[code][0]
            for year, capture in product['years'].items():
                path = route(code, year, max(product['years']))
                desc = (f'ISED’s {year} report for {name.lower()} (HS {code}) contains {len(capture["national"])} published national '
                        f'entries and lists for {len(capture["origins"])} origins. Browse companies and business locations.')
                write(path, report_title(name, code, year), desc,
                      profile(code,year,product,labels,meta,'../'*path.count('/'),browse.get('exports',{}).get(year,{}),
                              shares.get(code[:4],{}).get(code,{}).get(year), nearby[code, year], settings['comparison_size']))
        sitemap = ElementTree.Element('urlset',xmlns='http://www.sitemaps.org/schemas/sitemap/0.9')
        for url in urls:
            ElementTree.SubElement(ElementTree.SubElement(sitemap,'url'),'loc').text=url
        ElementTree.ElementTree(sitemap).write(stage/'sitemap.xml',encoding='utf-8',xml_declaration=True)
        (stage/'.nojekyll').touch()
        # Generate the entire replacement before swapping the previous offline build.
        if dest.exists():
            dest.rename(Path(tmp)/'previous')
        stage.rename(dest)
    return status


if __name__=='__main__':
    result = build()
    print(f'Built {result["product_year_count"]} product-year reports covering {result["product_count"]} HS codes.')
