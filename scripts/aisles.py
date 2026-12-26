"""Compare grocery categories from the verified annual customs import files."""
from html import escape
from urllib.parse import urlencode
import re

from pages import OGL, link
from origin_pages import ALIASES


def pair_history(spec, groups, index):
    """Keep all-origin denominators separate and rank before rounding."""
    goods = spec['goods']
    if (len(goods) != 2 or goods[0][0] == goods[1][0] or not spec['title']
            or any(not re.fullmatch('[0-9]{6}', code) or not label for code, label in goods)):
        raise ValueError('Choose two different labelled HS6 categories')
    rows = {}
    descriptions = {}
    for year, countries in sorted(index['years'].items()):
        sides = []
        for code, label in goods:
            item = groups.get(code[:4], {}).get(code, {}).get(year)
            if not item:
                raise ValueError(f'No observation for grocery example {code} in {year}')
            name, total, amounts, _ = item
            if descriptions.setdefault(code, name) != name:
                raise ValueError(f'Review changed category wording for {code}')
            if total <= 0 or sum(amounts.values()) != total or len(amounts) < 2 or min(amounts.values()) < 0:
                raise ValueError(f'Need a complete two-origin comparison for {code}')
            ranked = sorted(amounts, key=lambda key: (-amounts[key], key))
            if amounts[ranked[1]] <= 0 or amounts[ranked[1]] == amounts[ranked[0]] or (
                    len(ranked) > 2 and amounts[ranked[1]] == amounts[ranked[2]]):
                raise ValueError(f'Review tied leading origins for {code} in {year}')
            top = [(key, ALIASES.get(key, countries[key]), amounts[key])
                   for key in ranked[:2]]
            sides.append(dict(code=code, label=label, name=name, total=total, top=top,
                              gap=top[0][2]-top[1][2]))
        rows[year] = sides
    if not rows:
        raise ValueError('Grocery example requires a complete year')
    return rows


def goods_card(side, year, first):
    top = side['top']
    total = side['total']
    code = side['code']
    query = urlencode(dict(code=code, origin=top[0][0], peer=top[1][0], year=year,
                           **{'from':first}, metric='cad'))
    bars = []
    for key, country, amount in top:
        share = 100 * amount / total
        percent = '&lt;0.01' if 0 < share < .01 else f'{share:.2f}'
        bars.append(f'<span class="entry"><b>{escape(country)}</b><span>{percent}%</span>'
                    f'<span class="rail" aria-hidden="true"><i style="width:{share:.6f}%"></i></span>'
                    f'<span class="amount">${amount:,}</span></span>')
    return f'''<a class="goods-card" href="./origin-share/?{escape(query)}">
<span class="goods-head"><strong>{escape(side["label"])}</strong><span>HS {code} ↗</span></span>
{"".join(bars)}
<span class="goods-total">All origins <b>${total:,}</b></span></a>'''


def origin_name(entry, first=False):
    key, name, _ = entry
    article = ('The ' if first else 'the ') if key in ('US', 'PH', 'GB', 'NL') else ''
    return escape(article + name)


def receipt(year, sides, first, source, visible):
    cards = ''.join(goods_card(side, year, first) for side in sides)
    gap = sides[1]['gap']
    leader, runner_up = sides[1]['top']
    notes = ''.join(f'<li>HS {s["code"]} · {escape(s["name"])}</li>' for s in sides)
    return f'''<div data-receipt="{year}"{"" if visible else " hidden"}>
<div class="goods-pair">{cards}</div>
<p class="grocery-gap">{year} · {escape(sides[1]["label"])} · {origin_name(leader, first=True)} led {origin_name(runner_up)} by <b>${gap:,}</b>.</p>
<details><summary>Check the {year} figures</summary><ul>{notes}</ul>
<p>{link(source,"Statistics Canada · "+year+" ZIP (large download)")} · Open <code>ODPFN015_{year}12N.csv</code>.
Filter <code>HS6</code> by one code above. Sum <code>Value/Valeur</code> by <code>Country/Pays</code> across every month, province and state. Divide each origin’s amount by the all-origin total for that code and multiply by 100. Subtract the second value from the first for the lead.</p>
<p>Open either card to see all origins and download the figures. These are customs values for different product categories. They cannot identify a farm, brand or store, or tell us how much fruit a shipment contained.</p>
<p>Contains information licensed under the {link(OGL,"Open Government Licence – Canada")}.</p></details>
</div>'''


def takeaway(rows, spec):
    # Count origin codes rather than display names, which can change over time.
    if len(rows) < 2:
        return ''
    subjects = [spec.get('subjects', {}).get(code, f'{label} {spec["title"].lower()}')
                for code, label in spec['goods']]
    counts = [len({pair[i]['top'][0][0] for pair in rows.values()}) for i in range(2)]
    if counts == [1, 1]:
        a, b = (origin_name(side['top'][0]) for side in rows[max(rows)])
        first, second = (escape(text.lower()) for text in subjects)
        text = f'Every year, {a} led {first} and {b} led {second}.'
    else:
        sentences = []
        for subject, count in zip(subjects, counts):
            if count == 1:
                finding = 'had the same leader every year'
            elif count == len(rows):
                finding = 'had a different leader each year'
            else:
                finding = f'had {count} different leaders in {len(rows)} years'
            sentences.append(f'{escape(subject)} {finding}.')
        text = ' '.join(sentences)
    return '<p class="aisle-note">' + text + '</p>'


def render(specs, groups, index, totals):
    slugs = [s['slug'] for s in specs]
    if (not specs or len(set(slugs)) != len(slugs)
            or any(not re.fullmatch('[a-z][a-z0-9-]*',s) for s in slugs)):
        raise ValueError('Use unique grocery example slugs')
    buttons, panels = [], []
    for n, spec in enumerate(specs):
        rows = pair_history(spec, groups, index)
        name, slug = escape(spec['title']), spec['slug']
        hook = escape(spec.get("hook", "Compare " + spec["title"].lower()))
        buttons.append(f'<button type="button" data-aisle="{slug}" data-hook="{hook}" aria-pressed="{str(not n).lower()}">{name}</button>')
        years = []
        receipts = []
        first, last = min(rows), max(rows)
        a, b = (escape(label) for _, label in spec['goods'])
        for year, sides in rows.items():
            leaders = [escape(side['top'][0][1]) for side in sides]
            years.append(f'<button type="button" disabled data-pick="{year}" aria-pressed="{str(year==last).lower()}" aria-label="{year}, {a}, {leaders[0]}, {b}, {leaders[1]}">'
                         f'<b>{year}</b><span>{leaders[0]}</span><span>{leaders[1]}</span></button>')
            receipts.append(receipt(year, sides, first, totals[year]['source'], year==last))
        panels.append(f'''<div data-grocery="{slug}"{"" if n==0 else " hidden"}>
{takeaway(rows, spec)}
<div class="aisle-years" role="group" aria-label="Leading origins for {name}. Select a year to compare the top two.">
<div><b>Leader</b><span>{a}</span><span>{b}</span></div>{"".join(years)}</div>
<div aria-live="polite">{"".join(receipts)}</div></div>''')
    return f'''<section id="aisle" aria-labelledby="aisle-title">
<div class="aisle-head">
<img src="./berries.svg" width="92" height="85" alt="">
<div><p>Canadian imports · Grocery aisle</p><h2 id="aisle-title">Same fruit, different origins?</h2></div>
</div>
<p>Which country led by import value? Pick a year to compare the top two.</p>
<div class="aisle-menu" role="group" aria-label="Choose a grocery item" hidden>{"".join(buttons)}</div>
<noscript><p>Showing {escape(specs[0]["title"])} in {max(index["years"])}. Enable JavaScript to change the item and year.</p></noscript>
<p class="aisle-scale">Canadian dollars · Bars show 0–100% of each category’s total by value.</p>
{"".join(panels)}
<div class="aisle-foot">{link('./data/origin-status.json','Statistics Canada · Checked '+index['checked_at'][:10])}
<a id="aisle-link" hidden>Link to this comparison</a></div>
</section>'''
