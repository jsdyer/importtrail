"""Make the first trade example usable even without the interactive search."""
from html import escape
from urllib.parse import urlencode
from pages import link


def options(config, index, receipt, labels, latest):
    settings = dict(config['catalogue'])
    for key in ['page_size', 'comparison_size', 'top_origins']:
        if type(settings.get(key)) is not int or settings[key] < 1:
            raise ValueError('Use a positive integer for '+key)
    for label, term, country, kind in settings['search_examples']:
        if (not label or not term or not all(isinstance(s, str) for s in (label, term, country))
                or kind not in ('product', 'company')):
            raise ValueError('Invalid search example')
    return dict(settings, value_check=receipt['checked_at'][:10], index_digest=receipt['index_sha256'],
                samples=[[code, labels.get(code, [title])[0]] for code, _, title in index['examples']],
                latest_lists=latest)


def example(groups, index, settings, root='./'):
    code, product = settings['samples'][0]
    series = groups[code[:4]][code]
    year = settings['latest_lists'] if settings['latest_lists'] in series else max(series)
    _, total, amounts, record = series[year]
    rows = []
    def path(origin):
        return root+'origin-share/?'+urlencode({'code':code,'origin':origin,'year':year})
    for origin in sorted(amounts, key=lambda k: (-amounts[k], k))[:settings['top_origins']]:
        value = amounts[origin]
        share = 100*value/total
        label = index['years'][year][origin] if origin != 'CA' else 'Canadian re-imports'
        rounded = '&lt;0.01' if 0 < share < .01 else f'{share:.2f}'
        rows.append(f'<a class="origin-stat" href="{escape(path(origin))}"><span>{escape(label)}</span>'
                    f'<span class="track" aria-hidden="true"><i style="width:{share:.6f}%"></i></span>'
                    f'<span>${value:,}</span><b>{rounded}%</b></a>')
    if record:
        companies = link(root+record['path']+'?year='+year, 'See listed importers →')
    else:
        companies = f'No company list for {year}.'
    first = max(amounts, key=amounts.get)
    buttons = ''.join(f'<button type="button" data-sample="{hs}" aria-pressed="{str(hs==code).lower()}">{escape(name)}</button>'
                      for hs,name in settings['samples'])
    source = 'https://www150.statcan.gc.ca/n1/pub/71-607-x/2021004/zip/CIMT-CICM_Imp_'+year+'.zip'
    return f'''<section id="spotlight" aria-labelledby="spot-title">
<div class="spot-head"><h2 id="spot-title">Where do imports come from?</h2>
<div class="sample-list" role="group" aria-label="Example products" hidden>{buttons}</div></div>
<div id="spot-content" data-hs="{code}" data-year="{year}" data-years="{",".join(sorted(series))}">
<div class="breakdown"><div class="cargo"><span class="code">HS {code} · {year}</span>
<h3>{escape(product)}</h3><p>Canada imported <strong>CAD ${total:,}</strong> from {len(amounts):,} recorded origins.</p>
<div class="cargo-links">{companies}{link(path(first), 'Compare origin shares →')}</div></div>
<div class="leaders"><h3>Leading origins by value · {year}</h3>{"".join(rows)}
<p>Share of this product’s total import value. Select an origin for yearly figures. {link(source,'Statistics Canada · ZIP')}</p></div></div>
</div></section>'''
