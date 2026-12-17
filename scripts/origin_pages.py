"""Publish checked import values separately from the ISED company lists."""
from collections import defaultdict
from datetime import datetime
from hashlib import sha256
from html import escape
from urllib.parse import urlencode
import json

import origins
from pages import route, link, date_text
from catalogue import sector

# Only these explicit spelling equivalents or identical labels cross into ISED.
ALIASES = {'US':'United States', 'VN':'Vietnam', 'CA':'Re-Imports (Canada)'}


def value_search(year, groups, index, labels, aliases):
    """Use the same country identities and annual observations as Origin shares."""
    countries = {key: ALIASES.get(key, name) for key, name in index['years'][year].items()}
    if len(set(countries.values())) != len(countries):
        raise ValueError('Ambiguous country names in value search')
    rows = []
    for group in groups.values():
        for code, years in group.items():
            if year not in years:
                continue
            name, _, amounts, _ = years[year]
            title, category = labels.get(code, (name, sector(code)))
            words = ' '.join([name if name != title else '', aliases.get(code, '')]).strip()
            rows.append([code, title, category, words, sorted(amounts)])
    return {'year':year, 'countries':countries, 'rows':rows}


def verify_publication(directory):
    """Reopen the staged files and check the receipt through to every heading."""
    report = json.loads((directory/'origin-status.json').read_bytes())
    raw = (directory/'origin-index.json').read_bytes()
    if report.get('index_sha256') != sha256(raw).hexdigest():
        raise ValueError('Origin index checksum failed')
    index = json.loads(raw)
    if (index['checked_at'] != report['checked_at']
            or index['years'].keys() != report['years'].keys()
            or len(index['products']) != report['product_count']
            or index['files'].keys() != {code[:4] for code in index['products']}):
        raise ValueError('Origin index coverage disagrees with receipt')
    staged = {path.stem:path for path in (directory/'origins').glob('*.json')}
    if staged.keys() != index['files'].keys():
        raise ValueError('Missing or unexpected origin files')
    for heading, path in staged.items():
        if sha256(path.read_bytes()).hexdigest() != index['files'][heading]:
            raise ValueError('Origin file checksum failed for '+heading)


def publish(root, directory, products, labels, aliases):
    config = origins.settings(root)
    folder = root/'data/origins'
    report = json.loads((folder/'status.json').read_text())
    checked = report['checked_at']
    if not datetime.fromisoformat(checked).tzinfo or list(report['years']) != list(map(str,config['years'])):
        raise ValueError('Missing CIMT edition or date')
    index = {'years':{},'examples':config['examples'],'products':{},'files':{},'checked_at':checked}
    groups = defaultdict(lambda:defaultdict(dict))
    countries = defaultdict(set)
    for year, meta in report['years'].items():
        data = origins.load(folder,year,meta)
        index['years'][year] = data['countries']
        for code,(name,total,amounts) in data['products'].items():
            years = products.get(code,{}).get('years',{})
            snapshot = years.get(year)
            ised = None
            if snapshot:
                names = snapshot['origins']
                listed = {}
                for key in amounts:
                    label = data['countries'][key]
                    if label in names:
                        listed[key] = label
                    elif ALIASES.get(key) in names:
                        listed[key] = ALIASES[key]
                ised = {'path':route(code,year,max(years)), 'origins':listed,
                        'value':next((r[1] for r in snapshot.get('concentration',[]) if r[0] is None),None)}
            index['products'][code] = [name,labels.get(code,[''])[0],aliases.get(code,'')]
            groups[code[:4]][code][year] = [name,total,amounts,ised]
            countries[code].update(amounts)
    for code,origin,title in config['examples']:
        if not title or origin not in countries.get(code, set()):
            raise ValueError('Unavailable origin example '+code)
    if not config['examples']:
        raise ValueError('Choose a starting example')
    (directory/'origins').mkdir()
    for heading,group in groups.items():
        payload = origins.encode(group)
        (directory/'origins'/f'{heading}.json').write_bytes(payload)
        index['files'][heading] = sha256(payload).hexdigest()
    payload = origins.encode(index)
    report.update(product_count=len(index['products']), classification='HS2022',
                  index_sha256=sha256(payload).hexdigest(),
                  observation_count=sum(v['pairs'] for v in report['years'].values()))
    (directory/'origin-index.json').write_bytes(payload)
    (directory/'origin-status.json').write_bytes(origins.encode(report))
    verify_publication(directory)
    return groups,index


def example_panel(groups, index, root):
    code, origin, title = index['examples'][0]
    series = groups[code[:4]][code]
    year = max(y for y,v in series.items() if origin in v[2])
    name = index['years'][year][origin]
    total = series[year][1]
    value = series[year][2][origin]
    params = urlencode({'code':code,'origin':name,'year':year})
    return (f'<aside class="origin-example"><div><strong>{escape(title)} · {year}</strong>'
            f'<p>{escape(name)} accounted for {100*value/total:.1f}% of Canada’s import value for HS {code}. '
            f'Statistics Canada · all origins combined as the base.</p></div>'
            f'{link(root+"origin-share/?"+params, "Compare origin shares →")}</aside>')


def body(root,index,groups):
    start,end = min(index['years']),max(index['years'])
    choices = ''
    for code,origin,title in index['examples']:
        query = urlencode({'code':code,'origin':origin})
        choices += link('?'+query, title)
    html = (root/'web/origin-share/content.html').read_text()
    return (html.replace('[[count]]',f'{len(index["products"]):,}').replace('[[choices]]',choices)
            .replace('[[period]]',start+'–'+end).replace('[[checked]]',date_text(index['checked_at']))
            .replace('[[example]]',example_panel(groups,index,'../')))
