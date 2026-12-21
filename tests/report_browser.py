"""Check scoped report controls against the saved 2024 editions."""
import csv
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / 'dist' / 'data'


def check_report(page, base):
    product = json.loads((DATA / 'products/090111.json').read_text())['years']['2024']
    files = json.loads((DATA / 'editions.json').read_text())['years']['2024']['files']
    brazil = [product['firms'][i] for i in product['origins']['Brazil']]
    page.goto(base + 'records/hs-090111/?year=2024&origin=Brazil&private=probe')
    page.wait_for_selector('#list-cite')
    assert page.input_value('#list-choice') == 'Brazil'

    # Combined filters operate on entries within a country. Searches stay local.
    url = page.url
    page.fill('#country-find', 'brazil')
    page.fill('#entry-find', 'coffee montreal')
    assert page.locator('details.origin:visible').count() == 1
    assert page.locator('details.origin li:visible').count() == 1
    assert 'KEN GABBAY' in page.inner_text('details.origin li:visible')
    assert page.url == url
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    # The download always includes the whole selected list, with matching source and year.
    with page.expect_download() as download:
        page.click('#list-download')
    with download.value.path().open(encoding='utf-8-sig', newline='') as file:
        rows = list(csv.DictReader(file))
    assert [row['Importer'] for row in rows] == [firm[0] for firm in brazil]
    assert all(row['Origin'] == 'Brazil' and row['HS6'] == '090111' and row['Trade year'] == '2024'
               and row['ISED workbook'] == files['Major Importers by HS6, country'] for row in rows)

    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {configurable:true, value:{
        writeText:async()=>{ throw Error('clipboard disabled') }
    }})""")
    page.click('#list-cite')
    text = page.input_value('#list-response textarea')
    assert files['Major Importers by HS6, country'] in text and 'HS 090111' in text
    assert '?year=2024&origin=Brazil#origins' in text and f'{len(brazil)} entries' in text
    assert 'probe' not in text and 'montreal' not in text
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.evaluate('navigator.clipboard.writeText=async text=>{window.citation=text}')
    page.select_option('#list-choice', '')
    page.click('#list-cite')
    page.wait_for_function("document.querySelector('#list-response').textContent.includes('Citation copied')")
    text = page.evaluate('window.citation')
    assert files['Major Importers by HS6'] in text and '?year=2024#national' in text
    assert 'Brazil' not in text and f"{len(product['national'])} entries" in text

    page.fill('#entry-find', 'no-such-importer-12345')
    assert 'No matching lists' in page.inner_text('#origin-status')
    page.click('#origin-filters button[type=reset]')
    page.select_option('#country-order', 'size')
    sizes = page.locator('details.origin').evaluate_all("groups=>groups.map(g=>g.querySelectorAll('li').length)")
    assert sizes == sorted(map(len, product['origins'].values()), reverse=True)
    page.fill('#country-find', 'no-such-origin-12345')
    bar = page.locator('.ranking a').first
    target = bar.get_attribute('href')
    bar.click()
    assert page.is_visible(target+'[open]')
    assert page.input_value('#list-choice') == page.get_attribute(target, 'data-country')
    assert page.input_value('#country-find') == ''
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')

    page.wait_for_function("new URL(location.href).searchParams.get('origin')===document.querySelector('#list-choice').value")
    page.reload()
    page.wait_for_selector(target+'[open]')
    assert page.input_value('#list-choice') == page.get_attribute(target, 'data-country')
