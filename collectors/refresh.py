"""Check the two newest ISED importer editions and retain only validated, dated records."""
import argparse
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlencode, urlsplit
from urllib.request import Request, urlopen
import hashlib
import json
import os
import re
import shutil
from workbooks import rows
from catalogue import eligible, pack, unpack
from validation import verify, receipt, check_coverage

ROOT = Path(__file__).resolve().parents[1]
SEARCH = 'https://open.canada.ca/data/api/3/action/package_search?'
REPORT = 'https://www.ised-isde.canada.ca/app/ixb/cid-bdic/productReport.html?hsCode='
FILES = ['HS6 Description','Major Importers by HS6','Major Importers by HS6, country']
HOSTS = {'open.canada.ca','ised-isde.canada.ca','www.ised-isde.canada.ca'}


def read_json(path):
    return json.loads(path.read_text(encoding='utf-8'))


def save(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')


def download(url, dest):
    parsed = urlsplit(url)
    if parsed.scheme != 'https' or parsed.hostname not in HOSTS:
        raise ValueError('Unexpected publisher URL')
    with urlopen(Request(url, headers={'User-Agent':'CoolCode Import Trail/1.0 (+https://coolcode.ca/importtrail/)'}), timeout=90) as incoming, dest.open('wb') as out:
        total = 0
        while chunk := incoming.read(1_048_576):
            total += len(chunk)
            if total > 160_000_000:
                raise ValueError('Source exceeds the importer size limit')
            out.write(chunk)
    if total == 0:
        raise ValueError('Empty source')


def packages(path):
    download(SEARCH + urlencode({'q':'title:"Canadian Importers Database"','rows':100}), path)
    results = read_json(path)['result']['results']
    editions = {}
    for d in results:
        match = re.fullmatch(r'Canadian Importers Database \((\d{4})\)', d['title'])
        if not match:
            continue
        editions[match[1]] = d
    if len(editions) < 2:
        raise ValueError('Expected at least two dated releases')
    releases = {}
    for year in sorted(editions)[-2:]:
        d = editions[year]
        if d['license_id'] != 'ca-ogl-lgo':
            raise ValueError('Review changed dataset licence before publication')
        resources = {r['name']:r['url'] for r in d['resources']}
        if set(FILES) - resources.keys():
            raise ValueError(f'Missing HS6 source for {year}')
        releases[year] = {'catalogue':'https://open.canada.ca/data/en/dataset/'+d['id'],
                          'files':{name:resources[name] for name in FILES}}
    return releases


def selected(path, wanted, required):
    source = iter(rows(path))
    headings = [str(s).strip() for s in next(source)]
    if len(headings)!=len(set(headings)) or not set(['HS6-SH6', *required]).issubset(headings):
        raise ValueError(f'Unexpected columns in {path.name}: {headings}')
    positions = [headings.index(h) for h in required]
    id_col = headings.index('HS6-SH6')
    for row in source:
        if not row or all(cell is None or not str(cell).strip() for cell in row):
            continue
        if len(row)!=len(headings):
            raise ValueError('Unexpected row width in '+path.name)
        value = row[id_col]
        if isinstance(value,float) and not value.is_integer():
            raise ValueError('Fractional HS6 in '+path.name)
        code = str(int(value)).zfill(6) if isinstance(value, (int,float)) else str(value or '').strip().zfill(6)
        if not re.fullmatch(r'[0-9]{6}',code) or code=='000000':
            if any(str(c or '').strip() for c in row):
                raise ValueError('Invalid HS6 code in '+path.name)
            continue
        if wanted is None or code in wanted:
            yield code, [str(row[i] or '').strip() if i < len(row) else '' for i in positions]


def extract(paths, year, products=None, audit=None):
    counts={key:dict(rows=0,repeated=0,excluded=0) for key in ('labels','national','origins')}
    labels = {}
    for code,cols in selected(paths[FILES[0]],products,['DESCRIPTION_ENG']):
        if code in labels:
            raise ValueError('Repeated HS6 description for '+code)
        labels[code]=cols[0]
        counts['labels']['rows']+=1
        if not eligible(code,cols[0]):
            counts['labels']['excluded']+=1
    nationwide = defaultdict(set)
    by_origin = defaultdict(lambda: defaultdict(set))
    fields = ['COMPANY-ENTREPRISE', 'CITY-VILLE', 'PROVINCE_ENG', 'DATA_YEAR-ANNÉE_DES_DONNÉES']
    for idx in (1,2):
        columns = fields if idx == 1 else [*fields, 'COUNTRY']
        for code, values in selected(paths[FILES[idx]], products, columns):
            name,city,region,trade_year = values[:4]
            if not name or not re.fullmatch(re.escape(year)+r"(?:\.0+)?",trade_year):
                raise ValueError('Missing name or inconsistent trade year')
            identity = (name, city, region)
            if idx == 2 and not values[4]:
                raise ValueError('Missing origin in product-and-country table')
            counter=counts['national' if idx==1 else 'origins']
            counter['rows']+=1
            if not eligible(code,labels.get(code) or (products or {}).get(code,[''])[0]):
                counter['excluded']+=1
                continue
            group=nationwide[code] if idx==1 else by_origin[code][values[4]]
            if identity in group:
                counter['repeated']+=1
            group.add(identity)
    if not (labels.keys() & nationwide.keys()) or not by_origin:
        raise ValueError('Source has no matching importer evidence')
    result = {}
    for code in labels.keys() | nationwide.keys() | by_origin.keys():
        description = labels.get(code) or (products or {}).get(code,[''])[0]
        if not eligible(code,description):
            continue
        national = nationwide[code]
        origins = by_origin[code]
        people = sorted(national.union(*origins.values()))
        indexes = {firm:i for i,firm in enumerate(people)}
        result[code] = {'description':description, 'description_source':'ISED' if code in labels else 'Import Trail', 'firms':people, 'national':sorted(indexes[f] for f in national),
                        'origins':{country:sorted(indexes[f] for f in entries) for country, entries in sorted(origins.items())}}
    if audit is not None:
        audit.update(receipt(result,counts))
    return result


def concentration(raw, code, expected_year):
    from lxml import html
    page = html.fromstring(raw)
    if code not in page.xpath('string(//h1)'):
        raise ValueError('Unexpected product in official concentration report')
    tables = page.xpath('//table')
    captions = [' '.join(table.xpath('string(caption)').split()) for table in tables]
    year = next((re.search(r' in (\d{4})\b', c) for c in captions if 'Major Canadian importers' in c), None)
    if year is None or year[1] != expected_year:
        raise ValueError(f'Product report for {code} has a different or missing trade year')
    if 'Market concentration' not in captions:
        raise ValueError(f'Concentration table missing for {code}')
    data = []
    for tr in tables[captions.index('Market concentration')].xpath('.//tr[td]'):
        values = [' '.join(c.text_content().split()) for c in tr.xpath('./th | ./td')]
        count, value, share = values
        data.append([None if count=='All' else int(count.replace(',','')), int(value.replace(',','')), float(share.removesuffix('%'))])
    if not data or data[-1][0] is not None or data[-1][2] != 100 or any(not (0 <= r[2] <= 100 and r[1] >= 0) for r in data):
        raise ValueError(f'Invalid concentration figures for {code}')
    return data


def refresh(cache=None):
    featured = read_json(ROOT/'config/concentration.json')
    if not all(re.fullmatch(r'[0-9]{6}', k) for k in featured):
        raise ValueError('Review the product configuration')
    with TemporaryDirectory(dir=ROOT) as tmp:
        folder = Path(tmp)
        releases = packages(folder/'catalogue.json')
        current = max(releases)
        dest = ROOT/'data'
        stamp = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
        meta = read_json(dest/'editions.json') if (dest/'editions.json').exists() else {'years':{}}
        if current < max(meta['years'],default=''):
            raise ValueError('Catalogue predates the latest retained edition')
        revised = {}
        for year, receipt in releases.items():
            paths = {}
            for name,url in receipt['files'].items():
                filename = Path(urlsplit(url).path).name
                path = folder/filename
                if cache and (cache/filename).exists():
                    shutil.copyfile(cache/filename,path)
                else:
                    download(url,path)
                paths[name] = path
            audit={}
            result = extract(paths, year, audit=audit)
            previous = dict(unpack(dest/'chapters'/year))
            if year in meta['years']:
                verify(previous,meta['years'][year]['reconciliation'])
                check_coverage(previous,result)
            if len(result) < 1000 or (previous and len(result) < len(previous)*.8):
                raise ValueError('Unexpected loss of product coverage')
            if year == current and set(featured) - result.keys():
                raise ValueError('Review missing concentration codes')
            for code, row in previous.items():
                if code in result and 'concentration' in row and (year!=current or code not in featured):
                    result[code]['concentration'] = row['concentration']
            revised[year] = result
            meta['years'][year] = {**receipt, 'checked_at':stamp, 'reconciliation':audit, 'sha256':{name:hashlib.sha256(p.read_bytes()).hexdigest() for name,p in paths.items()}}
        def collect(code):
            path = folder/(code+'.html')
            download(REPORT+code,path)
            return code, concentration(path.read_bytes(),code,current)
        with ThreadPoolExecutor(max_workers=2) as pool:
            for code, bands in pool.map(collect, featured):
                revised[current][code]['concentration'] = bands
        meta['checked_at'] = stamp
        # The workflow publishes only after every source, test and offline build succeeds.
        for year, records in revised.items():
            pack(folder/'verified'/year,records)
            verify(dict(unpack(folder/'verified'/year)),meta['years'][year]['reconciliation'])
        save(folder/'verified-meta.json',meta)
        (dest/'chapters').mkdir(parents=True,exist_ok=True)
        for year in revised:
            target=dest/'chapters'/year
            if target.exists():
                target.rename(folder/('previous-'+year))
            (folder/'verified'/year).rename(target)
        os.replace(folder/'verified-meta.json',dest/'editions.json')
        print(f'Checked {len(revised[current])} classifications in {current} and retained earlier years.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download-dir', type=Path, help='Use previously downloaded publisher workbooks with their original filenames')
    args = parser.parse_args()
    refresh(args.download_dir)
    if not args.download_dir:
        from origins import refresh as refresh_origins
        refresh_origins()
