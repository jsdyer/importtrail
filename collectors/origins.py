"""Statistics Canada CIMT customs imports. Reconcile three independent tables."""
import argparse
import csv
from collections import defaultdict
from datetime import datetime, timezone
from hashlib import sha256
import gzip
import io
import json
from pathlib import Path
import re
import shutil
from tempfile import TemporaryDirectory
from urllib.request import Request, urlopen
from zipfile import ZipFile

from catalogue import eligible

ROOT = Path(__file__).resolve().parents[1]
SOURCE = 'https://www150.statcan.gc.ca/n1/pub/71-607-x/2021004/zip/CIMT-CICM_Imp_{}.zip'
PROVINCES = set('AB BC MB NB NL NS NT NU ON PE QC SK YT'.split())
HEADER = ['YearMonth/AnnéeMois', 'HS6', 'Country/Pays', 'Province', 'State/État',
          'Value/Valeur', 'Quantity/Quantité', 'Unit of Measure/Unité de Mesure']
MONTHS = [f'{m:02}' for m in range(1, 13)]


def require(test, message):
    if not test:
        raise ValueError(message)


def member(z, filename):
    matches = [e for e in z.infolist() if Path(e.filename).name == filename]
    require(len(matches) == 1 and 0 < matches[0].file_size < 500_000_000,
            f'Missing, duplicate or oversized CIMT member {filename}')
    return z.open(matches[0])


def names(stream, year, product):
    """Read the dated English label by fixed byte offsets, before decoding."""
    labels = {}
    active = defaultdict(set)
    for raw in stream:
        r = raw.rstrip(b'\r\n')
        require(len(r) == (213 if product else 209), 'CIMT dictionary width changed')
        key = r[:6 if product else 2].decode('ascii')
        start, end = r[11:17].decode(), r[18:24].decode()
        require(start.isdigit() and end.isdigit() and start <= end, 'Invalid label dates')
        if end < year+'01' or start > year+'12':
            continue
        offset = 29 if product else 25
        name = r[offset:offset+82].decode('cp1252').strip()
        require(name and labels.get(key, name) == name, f'Definition change within {year} for {key}')
        labels[key] = name
        for month in MONTHS:
            if start <= year+month <= end:
                require(month not in active[key], 'Overlapping definitions')
                active[key].add(month)
    require(labels and all(len(a)==12 for a in active.values()), 'Partial-year definitions require review')
    return labels


def aggregate(stream, year, digits, countries, products):
    reader = csv.reader(io.TextIOWrapper(stream, encoding='utf-8-sig', newline=''), strict=True)
    header = HEADER[:6 if digits == 2 else 8]
    header[1] = 'HS'+str(digits)
    require(next(reader, []) == header, 'Unexpected CIMT columns')
    totals, chapters = defaultdict(int), defaultdict(int)
    periods = [year+m for m in MONTHS]
    last, seen, months, count = '', set(), [], 0
    for row in reader:
        count += 1
        if len(row) != len(header):
            raise ValueError(f'Bad CIMT row width at {count}')
        date, code, origin, province, state, amount = row[:6]
        if date != last:
            months.append(date)
            last = date
            seen.clear()
        if (len(code) != digits or not code.isascii() or not code.isdigit()
                or origin not in countries or province not in PROVINCES
                or not amount.isascii() or not amount.isdigit()
                or (digits != 2 and code[:6] not in products)):
            raise ValueError(f'Bad {year} HS{digits} import key or amount at {count}: {row[:6]}')
        key = (code,origin,province,state)
        if key in seen:
            raise ValueError(f'Duplicate {year} HS{digits} import record at {count}')
        seen.add(key)
        value = int(amount)
        chapters[date, code[:2]] += value
        if digits != 2:
            totals[code[:6],origin] += value
    require(months == periods, f'Expected 12 ordered months of {year} customs records')
    return totals, chapters, count


def reconcile(six, ten, two):
    require(six[0] == ten[0], 'HS6 and HS10 product and origin values disagree')
    require(six[1] == ten[1] == two[1], 'Monthly chapter totals disagree')
    require(sum(six[0].values()) == sum(two[1].values()), 'Import sums disagree')


def extract(path, year):
    with ZipFile(path) as z:
        countries = names(member(z, 'ODPF_6_CtyDesc.TXT'), year, False)
        products = names(member(z, 'ODPF_3_HS6MDesc.TXT'), year, True)
        def table(number,digits):
            return aggregate(member(z, f'ODPFN0{number}_{year}12N.csv'), year, digits, countries, products)
        six = table(15,6)
        ten = table(14,10)
        two = table(22,2)
        reconcile(six, ten, two)
    values = defaultdict(dict)
    for (code, origin), amount in sorted(six[0].items()):
        values[code][origin] = amount
    data = {code:[products[code], sum(v.values()), v] for code,v in values.items() if eligible(code,products[code])}
    meta = dict(year=int(year), source=SOURCE.format(year), sha256=sha256(path.read_bytes()).hexdigest(),
                rows=dict(hs6=six[2],hs10=ten[2],hs2=two[2]), all_value=sum(six[0].values()),
                excluded_value=sum(sum(v.values()) for k,v in values.items() if k not in data),
                all_products=len(values), product_count=len(data), pairs=sum(len(v[2]) for v in data.values()))
    return {'products':data, 'countries':countries}, meta


def encode(data):
    return (json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(',',':'))+'\n').encode()


def validate(data, meta):
    records, countries = data['products'], data['countries']
    require(len(records) == meta['product_count'] > 0 and meta['all_products'] >= len(records),
            'Invalid product count')
    require(sum(len(v[2]) for v in records.values()) == meta['pairs'], 'Invalid origin count')
    require(all(type(n) == int and n > 0 for n in meta['rows'].values())
            and set(meta['rows']) == {'hs2','hs6','hs10'}, 'Invalid source counts')
    require(meta['source'] == SOURCE.format(meta['year']) and re.fullmatch('[0-9a-f]{64}', meta['sha256']),
            'Invalid import receipt')
    require(all(re.fullmatch('[A-Z]{2}',key) and name for key,name in countries.items()), 'Invalid country')
    for code,(name,total,rows) in records.items():
        require(eligible(code, name) and name and rows and type(total)==int and total>0
                and all(k in countries and type(v)==int and v>=0 for k,v in rows.items())
                and sum(rows.values()) == total, f'Bad HS6 denominator or country for {code}')
    require(sum(r[1] for r in records.values()) + meta['excluded_value'] == meta['all_value'],
            'Annual import value failed reconciliation')


def load(directory, year, meta):
    payload = gzip.decompress((directory/(year+'.json.gz')).read_bytes())
    require(meta['year'] == int(year) and meta['saved_sha256'] == sha256(payload).hexdigest(),
            f'Origin ledger checksum failed for {year}')
    data = json.loads(payload)
    validate(data, meta)
    return data


def settings(root):
    config = json.loads((root/'config/origins.json').read_text())
    years = config['years']
    require(len(years)>=2 and years == sorted(set(years)) and all(2022<=y<=2026 for y in years),
            'Select unique, ordered HS 2022 calendar years')
    return config


def download(path, year):
    with urlopen(Request(SOURCE.format(year),headers={'User-Agent':'CoolCode.ca Import Trail'}), timeout=100) as inp:
        require(inp.geturl().startswith('https://www150.statcan.gc.ca/'), 'Unexpected CIMT host')
        with path.open('wb') as f:
            while chunk := inp.read(1024*1024):
                require(f.tell()+len(chunk) <= 150_000_000, 'Oversize CIMT archive')
                f.write(chunk)


def refresh(seed=None, root=ROOT):
    years = [str(y) for y in settings(root)['years']]
    folder = root/'data/origins'
    receipts = {}
    if folder.exists():
        receipts = json.loads((folder/'status.json').read_text())['years']
    require(set(receipts) <= set(years), 'Restore omitted saved origin years')
    with TemporaryDirectory(dir=root/'data') as temp:
        out = Path(temp)/'verified'
        out.mkdir()
        pending = {}
        for year in years:
            path = (seed or Path(temp))/(year+'.zip')
            if not seed:
                download(path,year)
            digest = sha256(path.read_bytes()).hexdigest()
            previous = receipts.get(year)
            name = year+'.json.gz'
            if previous and previous['sha256'] == digest:
                load(folder,year,previous)
                shutil.copyfile(folder/name,out/name)
                pending[year] = previous
                continue
            data, meta = extract(path,year)
            if previous:
                old = load(folder,year,previous)['products']
                require(old.keys()<=data['products'].keys(), f'Lost products in {year} CIMT refresh')
                require(meta['pairs'] >= previous['pairs']*.98, 'Origin coverage dropped by more than 2%')
            payload = encode(data)
            meta['saved_sha256'] = sha256(payload).hexdigest()
            (out/name).write_bytes(gzip.compress(payload,mtime=0))
            pending[year] = meta
            load(out,year,meta)
            print(year,meta['rows'],meta['product_count'],flush=True)
        receipt = dict(checked_at=datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'),years=pending)
        (out/'status.json').write_bytes(encode(receipt))
        if folder.exists():
            folder.rename(Path(temp)/'previous')
        try:
            out.rename(folder)
        except BaseException:
            if (Path(temp)/'previous').exists():
                (Path(temp)/'previous').rename(folder)
            raise


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--download-dir',type=Path)
    refresh(parser.parse_args().download_dir)
