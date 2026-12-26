"""Build readable, linkable result pages from the two separate ISED importer lists."""
from collections import defaultdict
from html import escape
import json

BASE = 'https://coolcode.ca/importtrail/'
FAQ = 'https://ised-isde.canada.ca/site/ised/en/canadian-importers-database/frequently-asked-questions'
OGL = 'https://open.canada.ca/en/open-government-licence-canada'
REPORT = 'https://www.ised-isde.canada.ca/app/ixb/cid-bdic/productReport.html?hsCode='
MAPLE = 'https://coolcode.ca/maplelabel/records/quebec-cheese-and-coffee/'
EXPORT = 'https://coolcode.ca/exportneighbours/'


def embedded(data):
    return json.dumps(data, ensure_ascii=False, separators=(',', ':')).replace('<', r'\u003c').replace('>', r'\u003e').replace('&', r'\u0026')


def link(url, label):
    return f'<a href="{escape(url, quote=True)}">{escape(label)}</a>'


def route(code, year, latest):
    path = f'records/hs-{code}/'
    return path if year == latest else path + year + '/'


def report_title(name, code, year):
    # Keep the edition and code visible even when a long classification gets clipped.
    title = f'{name} importers in Canada, {year} (HS {code})'
    if len(title) > 60:
        title = f'HS {code} · {year} Canadian importers of {name}'
    return title + ' · CoolCode'


def neighbouring_reports(products):
    """Adjacent HS codes in the same chapter, using only records for this year."""
    chapters = defaultdict(list)
    for code in sorted(products):
        years = products[code]['years']
        for year in years:
            chapters[year, code[:2]].append((code, route(code, year, max(years))))
    nearby = {}
    for (year, _), rows in chapters.items():
        for index, (code, _) in enumerate(rows):
            start = max(0, min(index - 2, len(rows) - 5))
            nearby[code, year] = [(c, path) for c, path in rows[start:start+5] if c != code]
    return nearby


def section(title, contents, anchor=''):
    identifier = f' id="{anchor}"' if anchor else ''
    return f'<section class="section"{identifier}><div class="wrap"><h2>{title}</h2>{contents}</div></section>'


def date_text(checked_at):
    return checked_at[:10]


def product_card(code, labels, capture, root):
    name, sector = labels
    return (f'<a class="product" data-code="{code}" data-sector="{escape(sector)}" href="{root}records/hs-{code}/">'
            f'<span class="code">HS {code}</span><b>{escape(name)}</b>'
            f'<span class="meta">{len(capture["national"]):,} national entries · {len(capture["origins"]):,} published origins</span></a>')


def search_indexes(products, labels, aliases, edition=None):
    # Load the larger dictionary only for text searches. Share repeated addresses across products.
    cards = []
    names = defaultdict(list)
    for code in sorted(products, key=lambda k: labels[k][0].casefold()):
        years = products[code]['years']
        if edition and edition not in years:
            continue
        year = edition or max(years)
        capture = years[year]
        name, sector = labels[code]
        keywords = ' '.join(dict.fromkeys(r['description'] for r in years.values() if r['description'] != name))
        cards.append([code,name,sector,year,len(capture['national']),len(capture['origins']),
                      (keywords+' '+aliases.get(code,'')).strip()])
        if edition:
            cards[-1].append({country:len(refs) for country,refs in capture['origins'].items()})
        memberships=defaultdict(list)
        for origin,refs in capture['origins'].items():
            names[origin].append([code])
            if edition:
                for i in refs:
                    memberships[i].append(origin)
        for i,firm in enumerate(capture['firms']):
            label=', '.join(v for v in firm if v)
            names[label].append({'code':code,'origins':memberships.get(i,[])} if edition else code)
    return cards,names


def directory_links(products, labels, root):
    groups = defaultdict(list)
    for code in sorted(products):
        name,sector = labels[code]
        groups[sector].append(f'<li>{link(root+"records/hs-"+code+"/",code+" · "+name)}</li>')
    return ''.join(f'<details class="directory"><summary>{escape(s)} · {len(rows):,}</summary><ul>{"".join(rows)}</ul></details>'
                   for s,rows in sorted(groups.items()))


def search_form(labels, root, dates, value_years=None, settings=None):
    value_years = value_years or {}
    settings = settings or {}
    years = ''
    for y in sorted(set(dates) | set(value_years), reverse=True):
        kind = '' if y in dates else ' · values only'
        selected = ' selected' if y == max(dates) else ''
        years += (f'<option value="{y}" data-values="{value_years.get(y,0)}" '
                  f'data-lists="{int(y in dates)}"{selected}>{y}{kind}</option>')
    options = ''.join(f'<option>{escape(sector)}</option>' for sector in sorted({s for _,s in labels.values()}))
    samples = ''.join(f'<button type="button" data-product="{escape(term)}" data-source="{escape(origin)}" '
                      f'data-needs-list="{int(kind == "company")}">{escape(title)}</button>'
                      for title,term,origin,kind in settings.get('search_examples', []))
    return f'''<div class="finder">
<form class="filters" id="catalog-filter" data-root="{root}" hidden role="search" aria-label="Canadian imports">
<label class="query">Search listings<input type="search" name="q" autocomplete="off" spellcheck="false" enterkeyhint="search" placeholder="Product, HS code, company or city"></label>
<label>Trade year<select name="year">{years}</select></label>
<label>Goods from<select name="origin"><option value="">All origins</option></select></label>
<label class="compact">Sector<select name="sector"><option value="">All sectors</option>{options}</select></label>
<button id="run-search" type="submit">Search <span aria-hidden="true">→</span></button>
</form>
<div class="quick-links">
<div id="suggestions" class="actions" hidden><span>Try</span>{samples}</div>
<button id="reset-search" class="link-button" type="button" hidden>Clear filters</button>
</div>
<p id="year-info" hidden></p>
<noscript><p>Browse the <a href="{root}records/#directory">complete product directory</a> by sector or open a featured report below.</p></noscript>
</div>
<div class="manifest-status">
<p id="search-status" class="status" role="status"></p>
<button type="button" id="show-results" hidden>Go to results ↓</button></div>
<div class="result-tools" hidden>
<div role="group" id="result-types" aria-label="Filter results by data available"></div>
<div class="utilities"><button id="copy-search" type="button">Copy search link</button>
<button id="export-search" type="button">Download CSV</button></div>
<span id="copy-status" role="status"></span>
</div>
<script id="port-settings" type="application/json">{embedded(settings)}</script>
<dialog id="trade-preview" aria-labelledby="preview-title"><div class="preview-top"><h2 id="preview-title">Trade preview</h2>
<form method="dialog"><button aria-label="Close preview">Close ×</button></form></div>
<div id="quick-trade"></div></dialog>'''


def highlights(products, root, year):
    cards = []

    def add(code, title, body, anchor):
        url = root + route(code, year, max(products[code]['years'])) + '#' + anchor
        cards.append(f'<a class="product finding" href="{url}"><span class="code">HS {code}</span>'
                     f'<b>{escape(title)} →</b><span>{escape(body)}</span></a>')

    def capture(code):
        return products.get(code, {}).get('years', {}).get(year, {})

    for code, title in [('847130', 'Who imports portable computers?'),
                        ('950450', 'Beyond the game console brands')]:
        row = capture(code)
        groups = [band for band in row.get('concentration', []) if band[0] is not None]
        if not groups:
            continue
        n, value, share = groups[-1]
        text = f'The top {n} importers accounted for {share:g}% of Canadian import value (CAD ${value:,} together).'
        if code == '847130' and 'United States' in row['origins']:
            text += f' The separate US-origin list has {len(row["origins"]["United States"]):,} entries.'
        if code == '950450' and any(row['firms'][i][0].startswith('TD SYNNEX ') for i in row['national']):
            text += ' TD Synnex appears on the national list.'
        add(code, title, text, 'national' if code == '950450' else 'concentration')

    for code, country, title, product in (
        ('030612', 'Re-Imports (Canada)', 'Canadian lobster coming back', 'frozen shell-on lobster'),
        ('080390', 'Costa Rica', 'Why is one banana list longer?', 'bananas excluding plantains'),
        ('180100', 'United States', 'Look beyond the national cocoa list', 'cocoa beans'),
        ('950510', 'United States', 'Christmas at the border', 'Christmas articles'),
    ):
        row = capture(code)
        entries = row.get('origins', {}).get(country)
        if not entries:
            continue
        count = len(row['national'])
        text = (f'For {product}, ISED publishes {count:,} national entries and {len(entries):,} '
                f'on its separate {country} list.')
        if code == '030612':
            text = (f'ISED lists {len(entries):,} entries for Canadian re-imports of frozen shell-on lobster. '
                    'The records do not explain why it returned.')
        if code == '180100' and not count:
            text = (f'ISED publishes 0 national entries for cocoa beans, yet it has lists for '
                    f'{len(row["origins"])} origins. The US list alone has {len(entries):,} entries.')
        add(code, title, text, 'origin-chart')

    if not cards:
        return ''
    return section(f'Inside the {year} importer lists',
                   '<p>Innovation, Science and Economic Development Canada (ISED) selects major importers separately '
                   'for each product and for each product and origin. It aims to cover up to 80% of import value in each group. '
                   'A business can qualify for one origin alone, so even a single origin list can be longer than '
                   'the national list. Counts tell you how many entries ISED published. Only a value table gives '
                   'a dollar share.</p><div class="grid">' + ''.join(cards) + '</div>', 'highlights')


def overview(meta, products, labels, root, directory=False, featured=None, origin_example="", value_years=None, settings=None, aisle=""):
    latest = max(meta['years'])
    count = len(products)
    settings = settings or {}
    form = search_form(labels,root,meta['years'],value_years,settings)
    results = '<div id="matches" class="grid"></div><button id="more" hidden>Show more products</button><button id="edit-filters" type="button" hidden>Return to filters ↑</button>'
    if featured is None:
        featured = list(products)[:12]
    picks = [code for code in featured if code in products]
    examples = ''.join(product_card(code,labels[code],products[code]['years'][max(products[code]['years'])],root) for code in picks)
    period = f"{min(meta['years'])}–{latest}" if len(meta['years']) > 1 else latest
    values_label = (f'{min(value_years)}–{max(value_years)}' if len(value_years or {}) > 1
                    else next(iter(value_years or {}), ''))
    ranges = f'<span>Importer lists <b>{period}</b></span>'
    if values_label:
        ranges += f'<span>Trade values <b>{values_label}</b></span>'
    intro = 'Canadian importer reports by product' if directory else 'Who imports goods into Canada?'
    subtitle = (f'Browse {count:,} product codes by sector or search a trade year.' if directory
                else f'Search {count:,} products by importer, city or country of origin.')
    teaser = ('<a id="aisle-jump" href="#aisle">Explore grocery imports ↓</a>' if aisle else '')
    hero = f'''<div class="wrap port"><section class="dock{" directory-port" if directory else ""}">
<p class="eyebrow"><span aria-hidden="true"></span>Import Trail</p>
<h1><span aria-hidden="true"></span>{intro}</h1><p>{subtitle}</p>
<div class="dates" data-coolcode-data-date>{ranges}</div>{teaser}</section></div>'''
    search = f'<section id="products" aria-label="Search the catalogue"><div class="wrap">{form}{results}</div></section>'
    if directory:
        return (hero + search + section('Browse all sectors',
                '<p>Each code has a published importer in at least one saved year. Select a sector to see all its reports.</p>'
                + directory_links(products,labels,root),'directory'))
    years = ' · '.join(link(meta['years'][y]['catalogue'], y+' source edition') for y in sorted(meta['years'],reverse=True))
    notes = f'''<div class="notes"><p>Innovation, Science and Economic Development Canada (ISED) publishes annual lists of major importers using customs records. The national product list and the product-and-origin lists have separate coverage. Companies may include brokers and non-resident importers.</p>
<p>Each monthly check reads the two newest editions. New six-digit product codes appear automatically when a saved year lists an importer. The directory excludes arms, explosives, military goods and some specialist classifications. We add everyday names, search synonyms and selected value tables by hand.</p>
<p>A code can cover several kinds of goods. Check the official wording before drawing conclusions. Choose a trade year to search its business and origin lists. With an origin selected, company and city matches must appear in that product’s list for that country. Names and search synonyms can draw on any saved description.</p>
<p>Latest ISED trade year <b>{latest}</b>. Last successful ISED source check <time>{date_text(meta['checked_at'])}</time>.</p>
<p>{years} · {link(FAQ, 'ISED methodology')} · {link(OGL, 'Open Government Licence – Canada')}</p>
<p>Use {link(EXPORT, 'Export Neighbours')} to explore Canadian exports, or {link(MAPLE, 'Maple Label’s Québec coffee and cheese examples')} to read Canadian-origin claims on retail packaging.</p>
<p>Search filters run in your browser. The current filter appears in the page address for sharing.</p></div>'''
    guide = f'''<div class="wrap receipts"><p data-coolcode-commitments>No account · No ads · <a href="https://coolcode.ca/about/#our-commitments">How CoolCode works</a></p>
<p>Source checks · ISED {date_text(meta["checked_at"])} · Statistics Canada {escape(settings.get("value_check",""))}</p></div>'''
    findings = highlights(products, root, latest)
    jump = link('#highlights', 'Importer highlights ↓') if findings else ''
    browse = f'<div class="wrap" id="browse">{aisle}{origin_example}<nav aria-label="Explore importer records">'
    browse += link(root+"records/",f"Browse {count:,} products by sector →") + jump
    if len(products.get("090111",{}).get("years",{})) >= 2:
        browse += link(root+"records/hs-090111/#compare","Which coffee importers appear in both years? →")
    browse += '</nav></div>'
    return (hero + search + browse + section('Explore a product','<div class="grid">'+examples+'</div>','featured')
            + findings + section('Sources and coverage',notes,'sources') + guide)


def address(firm):
    return ', '.join(part for part in firm[1:] if part) or 'Location not supplied'


def national_table(capture):
    refs = capture['national']
    if not refs:
        return '<p>ISED’s national workbook contains no published entries for this product and year. Check the available product-and-origin lists below.</p>'
    rows = ''.join(f'<tr><td>{escape(capture["firms"][i][0])}</td> <td>{escape(address(capture["firms"][i]))}</td></tr>' for i in refs)
    return f'''<p>ISED lists these businesses across all origins. The location is the published business address.</p>
<form class="filters" id="firms-filter" hidden><label>Find a listed name or city<input type="search" name="name" placeholder="Name, city or region" autocomplete="off"></label><button type="button">Clear</button><a href="#origins">Search origin lists ↓</a></form>
<p class="status" role="status" id="firms-status"></p><table class="comp"><caption>{len(refs):,} published national entries, in name order</caption>
<thead><tr><th scope="col">Importer</th><th scope="col">Business location</th></tr></thead><tbody>{rows}</tbody></table>'''


def origin_lists(capture):
    groups = []
    for i,(country, indexes) in enumerate(capture['origins'].items()):
        firms = [capture['firms'][i] for i in indexes]
        entries = ''.join(f'<li>{escape(firm[0])}<span class="meta">{escape(address(firm))}</span></li>' for firm in firms)
        plural = 'entry' if len(firms) == 1 else 'entries'
        groups.append(f'<details class="origin" id="origin-{i}" data-country="{escape(country)}"><summary>{escape(country)} · {len(firms):,} {plural}</summary><ul>{entries}</ul></details>')
    if not groups:
        return '<p>ISED’s product-and-origin workbook has no published listings for this product and year.</p>'
    return (f'<p>ISED selects major importers separately for each product and origin. A business can appear on several origin lists, even if absent from the national list. Confidentiality rules limit publication.</p>'
            '<form class="filters" id="origin-filters" hidden>'
            '<label>Country of origin<input id="country-find" type="search" autocomplete="off" placeholder="Search countries"></label>'
            '<label>Importer or business location<input id="entry-find" type="search" autocomplete="off" placeholder="Name, city or region"></label>'
            '<label>Sort lists<select id="country-order"><option value="name">Country A–Z</option><option value="size">Most entries</option></select></label>'
            '<button type="reset">Reset lists</button></form>'
            '<p id="origin-status" class="status" role="status"></p>'
            f'<div class="origins">{"".join(groups)}</div>')


def origin_chart(capture, year, code, name):
    origins = capture['origins']
    if not origins:
        return ''
    ranked = sorted(enumerate(origins.items()),key=lambda item:-len(item[1][1]))[:10]
    maximum = max(1, len(ranked[0][1][1]))
    bars = ''.join(f'<a href="#origin-{i}"><span>{escape(country)}</span>'
                   f'<i aria-hidden="true" style="--share:{len(refs)/maximum:.3%}"></i><b>{len(refs):,}</b></a>'
                   for i,(country,refs) in ranked)
    return section('Which origins have the most listed importers?', f'''<div class="list-sizes"><div>
<p class="eyebrow">{escape(name)} · HS {code} · {year}</p>
<p>Each bar counts entries on one origin list. A business can appear on several lists. The counts cannot tell you how much came from each country.</p>
<p>Choose a bar to see the listed businesses. Showing {len(ranked)} of {len(origins)} published origins.</p>
<p>{link('#origins','Browse every published origin ↓')}</p></div>
<div class="ranking">{bars}</div></div>''','origin-chart')


def concentration_table(bands):
    if not bands:
        return ''
    body = ''
    for count, value, pct in bands:
        label = 'All importers' if count is None else f'Top {count}'
        body += (f'<tr><td>{label}</td><td>${value:,}</td><td>{pct:g}%'
                 f'<i class="proportion" aria-hidden="true" style="--pct:{pct:g}%"></i></td></tr>')
    return section('How much do the largest importers account for?', f'''<p>ISED groups importers by import value.
Each row includes the groups above it. The last row covers all importers, including those outside the published list. The names below are alphabetical. ISED keeps individual values and ranks confidential.</p>
<table class="comp"><caption>Cumulative national market concentration</caption>
<thead><tr><th scope="col">Importer group</th><th scope="col">Canadian dollars</th><th scope="col">Share of import value</th></tr></thead>
<tbody>{body}</tbody></table>''', 'concentration')


def profile(code, year, product, labels, meta, root, export_examples=None, trade=None, nearby=(), comparison_size=25):
    export_examples = export_examples or {}
    name, sector = labels[code]
    years = product['years']
    latest = max(years)
    capture = years[year]
    national, origins = len(capture['national']), len(capture['origins'])
    receipt = meta['years'][year]
    checked = date_text(receipt.get('checked_at',meta['checked_at']))
    workbooks = receipt['files']
    national_file = workbooks.get('Major Importers by HS6',receipt['catalogue'])
    origin_file = workbooks.get('Major Importers by HS6, country',receipt['catalogue'])
    switch = ' '.join(f'<strong aria-current="page">{y}</strong>' if y == year else link(root+route(code,y,latest), y) for y in sorted(years,reverse=True))
    bands = capture.get('concentration', [])
    classification = 'ISED product description' if capture.get('description_source','ISED') == 'ISED' else (
        'Description from '+capture['description_source']+' (missing in this edition)' if capture.get('description_source','').startswith('ISED ') else 'Description unavailable')
    by_value = value_note = ''
    if trade:
        value_url = root+'origin-share/?code='+code+'&year='+year
        names = escape(embedded(trade[3]['origins']))
        by_value = (f'<a class="metric" id="by-value" data-path="{escape(value_url)}" data-names="{names}" href="{escape(value_url)}">'
                    f'<b>${trade[1]:,}</b><span>All origins · CAD · Statistics Canada</span>'
                    f'<strong>Compare origins by value →</strong></a>')
        if trade[3]['value'] is not None and trade[1] != trade[3]['value']:
            value_note = '<p class="value-note">Statistics Canada and ISED publish different totals for this year. Each share uses its own source.</p>'
    related = ''
    if nearby:
        links = ''.join(f'<li>{link(root+path, "HS "+c+" · "+labels[c][0])}</li>' for c,path in nearby)
        related = section(f'Other products in HS chapter {code[:2]} · {year}',
                          f'<ul class="source-list">{links}</ul>', 'related')
    hero = f'''<section class="hero report" id="report"><div class="wrap">
<div class="report-title">
<h1><span class="eyebrow">{escape(sector)} · HS {code} · Trade year {year}</span>
Canadian importers of <span class="trade-name">{escape(name)}</span></h1>
<nav class="years" aria-label="Trade year"><span>Trade year</span>{switch}</nav>
<p>{escape(classification)} · {escape(capture['description'])}</p></div>
<div class="summary"><a class="metric" href="#national"><b>{national:,}</b>National entries</a>
<a class="metric" href="#origins"><b>{origins:,}</b>Published origins</a>{by_value}</div>{value_note}
<div class="list-picker" id="list-picker" data-code="{code}" data-year="{year}" data-checked="{checked}" hidden>
<label>Choose an importer list<select id="list-choice"></select></label>
<a class="primary" id="read-list" href="#national">See importers ↓</a>
<a id="compare-list" href="#compare" hidden>Compare years →</a>
<div class="list-files" hidden>
<button type="button" id="list-download">Download list (CSV)</button>
<button type="button" id="list-cite">Copy list citation</button></div>
<div id="list-response" role="status"></div></div>
<nav class="report-jumps" aria-label="In this report">
{link('#national','National importer list')} {link('#origin-chart' if origins else '#origins','Compare list sizes' if origins else 'Origin coverage')} {link('#concentration','ISED importer shares') if bands else ''} {link('#related','Other products in this chapter') if nearby else ''} {link('#sources','ISED workbooks checked '+checked)}</nav>
</div></section>'''
    # A six-digit commodity code is only a starting point in the tariff.
    paths = [link('https://coolcode.ca/dutycheck/?q='+code, 'Find HS '+code+' in Duty Check →')]
    if code in export_examples:
        key, province, place = export_examples[code]
        url=f'{EXPORT}?product={key}&province={province}&mode=ytd&month={year}12'
        paths.append(link(url, f'Explore {year} exports from {place} for HS {code} →'))
    tools = '<div class="links trade-tools">'+''.join(paths)+'</div>'
    comparison = ''
    if len(years) >= 2:
        comparison = f'''<section id="compare" class="wrap" data-page-size="{comparison_size}" data-code="{code}" data-year="{year}" data-root="{root}" data-product="{escape(name,quote=True)}">
<details id="edition-comparison"><summary>Compare importer lists across years</summary>
<div id="compare-body"><p role="status">Loading both lists…</p></div>
<noscript>Use the trade year links above to view each list.</noscript></details></section>'''
    sources = [link(receipt['catalogue'], 'ISED '+year+' data catalogue')]
    sources.extend(link(u, name+' workbook') for name,u in receipt['files'].items())
    sources += [link(REPORT+code,'Latest ISED product report'),link(root+'data/products/'+code+'.json','Download this product’s saved editions (JSON)')]
    sources.append(link(root+'data/editions.json', 'Workbook row counts and checksums'))
    source_list = '<ul class="source-list">'+''.join('<li>'+s+'</li>' for s in sources)+'</ul>'
    context = [link(root+'records/','All Canadian importer reports'), link(root+'#highlights','Explore importer highlights')]
    if code.startswith('0901') or code=='851671':
        context.append(link(MAPLE, 'Maple Label · Québec coffee and cheese claims'))
    context.append(link(root+'customs-security/','How much security must an importer post for release before payment?'))
    context.append(link(EXPORT, 'Export Neighbours · Canadian export markets'))
    notes = (f'<p>One entry means one distinct name, municipality and region on that list. Identical entries count once. The lists use Canadian customs records. A zero means no entries were published in that list. It says nothing about whether goods crossed the border. Importers can include customs brokers and businesses based abroad. '
             f'ISED selects major importers by value, with a target of up to 80% for each product or product and origin. The actual share varies. ISED can withhold names for confidentiality. '
             f'An importer’s address and the product’s country of origin describe different things. '
             f'{link(FAQ,"Read ISED’s methodology")}.</p><p>Trade year {year}. Edition workbooks checked {date_text(receipt.get("checked_at",meta["checked_at"]))}. '
             f'Contains information licensed under the {link(OGL,"Open Government Licence – Canada")}.</p>')
    def foot(kind, url, text):
        return (f'<div class="workbook"><a id="{kind}-evidence" href="{escape(url,quote=True)}">{text} · {year} ↗</a>'
                '<a href="#report">Back to product ↑</a></div>')
    national_body = national_table(capture) + foot('national', national_file, 'ISED national workbook')
    origin_body = origin_lists(capture) + foot('origin', origin_file, 'ISED origin workbook')
    return (hero + comparison + '<div class="wrap">'+tools+'</div>' + origin_chart(capture,year,code,name) + concentration_table(bands) + section('National importer list',national_body,'national')
            + section('Importers by country of origin',origin_body,'origins') + section('Sources and downloads',notes+source_list,'sources')
            + related + section('Explore more', '<div class="links">'+' '.join(context)+'</div>', 'report-more'))
