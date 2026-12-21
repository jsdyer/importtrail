"""Reviewed HS6 histories, derived from the same reconciled values as the explorer."""
from html import escape as h
import json
import re
from urllib.parse import urlencode

from pages import link, OGL, date_text


def read_profiles(root):
    profiles = json.loads((root/'config/origin-histories.json').read_text(encoding='utf-8'))
    seen = set()
    for p in profiles:
        code = p['code']
        if (not re.fullmatch(r'[0-9]{6}', code) or code in seen
                or not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', p['slug'])
                or p['measure'] not in ('gap','total') or len(p['compare']) != 2 or len(set(p['compare'])) != 2
                or not all(p[k].strip() for k in ('definition','scope','product','question'))):
            raise ValueError(f'Review origin history {code}')
        seen.add(code)
    return profiles


def path(p):
    return f"{p['slug']}-{p['code']}/"


def links(profiles, prefix, current=None):
    return ' '.join(link(prefix+path(p), p['product']) for p in profiles if p['code'] != current)


def change(a, b):
    if a == b:
        return 'was unchanged'
    return ('rose' if b > a else 'fell') + f' by C${abs(b-a):,}'


def history(p, profiles, groups, index, receipts):
    code, name = p['code'], p['product']
    series = groups.get(code[:4], {}).get(code, {})
    years = sorted(index['years'])
    first, prior, last = years[0], years[-2], years[-1]
    if set(series) != set(years) or len(years) != int(last)-int(first)+1:
        raise ValueError(f'Incomplete annual coverage for HS {code}')
    totals, amounts, ranks = {}, {}, {}
    for year in years:
        label, total, values, _ = series[year]
        if (label != p['definition'] or total <= 0 or sum(values.values()) != total
                or sum(v > 0 for v in values.values()) < 3
                or (year in (prior, last) and not set(p['compare']) <= values.keys())):
            raise ValueError(f'Check definition, origins and denominator of HS {code} in {year}')
        totals[year], amounts[year] = total, values
        ranks[year] = sorted(values, key=lambda k: (-values[k], k))

    def pct_label(fraction):
        return '&lt;0.1%' if 0 < fraction < .0005 else f'{fraction:.1%}'

    def country(key, year):
        return 'United States' if key == 'US' else index['years'][year][key]

    def explore(key, year, start=first, peer=None):
        view = {'code':code, 'origin':key, 'year':year, 'from':start}
        if peer is not None:
            view['peer'] = peer
        return '../?' + urlencode(view)

    def share(key, year):
        return amounts[year][key] / totals[year]

    leader = ranks[last][0]
    product = name if name[:2].isupper() else name[0].lower()+name[1:]

    def from_place(key):
        return 'the United States' if key == 'US' else country(key,last)

    supply = f'Canada imported C${totals[last]:,} of {product} in {last}.'
    lead = f'{share(leader,last):.1%} came from {from_place(leader)}, the largest source by value.'
    headline = supply + ' ' + lead

    # Every bar uses the same all-origin scale.
    bars, tables = [], []
    for year in reversed(years):
        top = ranks[year][0]
        pct = share(top, year)
        bars.append(f'<a href="{h(explore(top,year))}"><b>{year}</b>'
                    f'<span>{h(country(top,year))}</span><strong>{pct:.1%}</strong>'
                    f'<span class="rail" aria-hidden="true"><i style="width:{pct:.4%}"></i></span></a>')
        rows = []
        for key in ranks[year][:3]:
            rows.append('<tr><th scope="row">'+link(explore(key,year), country(key,year))+'</th>'
                        f'<td>{amounts[year][key]:,}</td><td>{pct_label(share(key,year))}</td></tr>')
        rest = sum(amounts[year][k] for k in ranks[year][3:])
        rows.append(f'<tr><th scope="row">All others</th><td>{rest:,}</td><td>{pct_label(rest/totals[year])}</td></tr>')
        tables.append(f'''<div class="year-ledger" id="ledger-{year}"><table><caption>{year} · Canadian imports</caption>
<thead><tr><th scope="col">Origin</th><th scope="col">Value (C$)</th><th scope="col">Share</th></tr></thead>
<tbody>{''.join(rows)}</tbody>
<tfoot><tr><th scope="row">Total</th><td>{totals[year]:,}</td><td>100%</td></tr></tfoot></table>
<div>{link(explore(top,year),'Compare origins →')}{link(receipts[year]['source'],year+' ZIP ↗')}</div></div>''')

    def compare(key, other):
        a, b = amounts[prior][key], amounts[last][key]
        diff = (share(key,last)-share(key,prior))*100
        points = f'{abs(diff):.1f}' if abs(diff)>=.05 else 'less than 0.1'
        direction = ('up' if diff>0 else 'down') + f' {points} percentage points' if diff else 'unchanged'
        return f'''<div><h3>{link(explore(key,last,prior,other),country(key,last))}</h3>
<p>{share(key,prior):.1%} in {prior} → <strong>{share(key,last):.1%} in {last}</strong>, {direction}.</p>
<p>Import value {change(a,b)}, from C${a:,} to C${b:,}.</p></div>'''

    a, b = p['compare']

    def gap(year):
        diff = amounts[year][a]-amounts[year][b]
        if not diff:
            return f'The two origins tied in {year}.'
        bigger = country(a if diff > 0 else b, year)
        return f'{bigger} led the pair by C${abs(diff):,} in {year}.'

    if p['measure'] == 'gap':
        old, new = (amounts[y][a]-amounts[y][b] for y in (prior,last))
        if old * new > 0 and old != new:
            winner, other = (a, b) if new > 0 else (b, a)
            verb = 'narrowed' if abs(new) < abs(old) else 'widened'
            question = (f'The lead of {country(winner,last)} over {country(other,last)} {verb} '
                        f'from C${abs(old):,} in {prior} to C${abs(new):,} in {last}.')
        else:
            question = f'{gap(prior)} {gap(last)}'
    else:
        question = (f'From {prior} to {last}, the value from {from_place(a)} '
                    f'{change(amounts[prior][a], amounts[last][a])}. '
                    f'The total from all origins {change(totals[prior],totals[last])}.')
        if amounts[prior][a] > 0 and totals[prior] < totals[last] and amounts[prior][a] < amounts[last][a]:
            growth = amounts[last][a]/amounts[prior][a]-1
            overall = totals[last]/totals[prior]-1
            question += f' That works out to {growth:.1%} growth from {from_place(a)} versus {overall:.1%} overall.'
    period = f'{first}–{last}'
    annual_nav = ''.join(link('#ledger-'+year,year) for year in reversed(years))
    title = f'Canadian imports of {product} by country, {period} · HS {code}'
    body = f'''<article class="wrap shares history">
<div class="quay"><p class="eyebrow">Canada · HS {code} · {period}</p><h1>Canadian imports of {h(product)}</h1></div>
<section class="manifest"><div>
<p class="intro">{h(supply)} {h(lead)}</p>
<p>{h(p['scope'])}</p>
<a class="explore" href="{h(explore(leader,last))}">Compare origins and get CSV →</a></div>
<div><h2>Leading origin by year</h2>
<p>Share of Canadian import value · 0–100%</p>
<div class="leaders">{''.join(bars)}</div></div></section>
<section class="shift"><h2>{h(p['question'])}</h2><p>{h(question)}</p>
<div class="partners">{compare(a,b)}{compare(b,a)}</div>
<a class="pair-open" href="{h(explore(a,last,prior,b))}">Chart both origins by share or dollar value →</a></section>
<section><h2>Top three origins in each year</h2>
<p>Choose a country to open its yearly figures. We calculate differences before rounding. Displayed shares may add to slightly more or less than 100%.</p>
<nav class="ledger-years" aria-label="Go to annual figures"><strong>Jump to</strong>{annual_nav}</nav>
<div class="ledgers">{''.join(tables)}</div></section>
<section class="evidence"><h2>Check the figures</h2>
<p><strong>HS {code}</strong> · {h(p['definition'])}</p>
<p>For {last}, divide C${amounts[last][leader]:,} from {h(from_place(leader))} by C${totals[last]:,} across all origins to get {share(leader,last):.1%}. The total includes any re-imports and unspecified origins.</p>
<p>These are customs values in each year’s Canadian dollars. Origin identifies where goods were produced or last substantially transformed. Prices and product mix affect dollar shares. The values alone cannot identify importers or establish physical volumes.</p>
<p>Adapted from Statistics Canada’s <a href="https://www150.statcan.gc.ca/n1/pub/71-607-x/71-607-x2021004-eng.htm">Canadian International Merchandise Trade</a> imports. Filter ODPFN015 to HS6 {code} and sum Value by Country across all twelve months, provinces and US states. Files checked {date_text(index['checked_at'])}.</p>
<p>Each yearly table links to the ZIP file used for its figures.</p><p><a href="../../data/origins/{code[:4]}.json">Saved figures for HS {code[:4]}</a> · <a href="../../data/origin-status.json">Source checks</a> · <a href="{OGL}">Open Government Licence – Canada</a></p>
<small data-coolcode-commitments>No account or ads · <a href="https://coolcode.ca/about/#our-commitments">How CoolCode works</a></small>
</section><nav aria-label="Other import histories"><strong>More import histories</strong>{links(profiles,'../',code)}</nav>
</article>'''
    return title, headline, body
