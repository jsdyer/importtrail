"""Exercise the same-year handoffs from the catalogue and the trade preview."""
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
import csv
import json
from playwright.sync_api import expect


def check_catalogue(page,base):
    data=Path(__file__).resolve().parents[1]/'dist/data'
    coffee=json.loads((data/'origins/0901.json').read_bytes())['090111']
    page.goto(base)
    form=page.locator('#catalog-filter')
    form.locator('[name=origin]:enabled').wait_for()
    spot=page.locator('#spot-content')
    spot.locator('select').select_option('2025')
    expect(spot.locator('.cargo')).to_contain_text(f"${coffee['2025'][1]:,}")
    page.locator('[data-sample="847130"]').click()
    expect(spot.locator('.year-switch')).to_contain_text('847130')
    assert 'code=847130' in spot.locator('a.origin-stat').first.get_attribute('href')
    assert spot.locator('select').input_value()=='2025'
    page.set_viewport_size({'width':320,'height':720})
    form.locator('[name=q]').fill('090111')
    form.locator('[name=year]').select_option('2024')
    form.locator('[name=origin]:enabled').select_option('Brazil')
    card=page.locator('#matches article').filter(has=page.locator('[data-code="090111"]'))
    expect(card).to_contain_text('Brazil · 10 listed entries')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    card.locator('button').click()
    preview=page.locator('#quick-trade')
    for year in ('2024','2025'):
        if year=='2025':
            preview.locator('select').select_option(year)
        _,total,origins,_=coffee[year]
        expect(preview.locator('.cargo')).to_contain_text(f'CAD ${total:,}')
        expect(preview.locator('.selected-port')).to_contain_text(f"Brazil · ${origins['BR']:,}")
        assert preview.locator('.origin-stat').count()>0
        assert page.locator('#trade-preview').evaluate('n=>n.scrollWidth<=n.clientWidth')
        if year=='2024':
            assert 'origin=Brazil' in preview.locator('.cargo-links a').first.get_attribute('href')
        else:
            expect(preview).to_contain_text('No company list for 2025')
    page.keyboard.press('Escape')
    expect(card.locator('button')).to_be_focused()
    assert form.locator('[name=year]').input_value()=='2024'
    page.evaluate('Object.defineProperty(navigator,"clipboard",{value:{writeText:async s=>window.copiedLink=s}})')
    page.click('#copy-search')
    expect(page.locator('#copy-status')).to_contain_text('Copied')
    assert parse_qs(urlsplit(page.evaluate('window.copiedLink')).query)==dict(year=['2024'],q=['090111'],origin=['Brazil'])
    with page.expect_download() as export:
        page.click('#export-search')
    with export.value.path().open(encoding='utf-8-sig',newline='') as f:
        row,=csv.DictReader(f)
        assert row['HS6']=='090111' and row['Entries from selected origin']=='10'
        assert row['Report'].endswith('/hs-090111/?year=2024&origin=Brazil#origins')
    page.click('#reset-search')
    page.click('#run-search')
    expect(page.locator('#matches .product').first).to_be_focused()
    assert 'show=all' in page.url
    count=page.locator('#matches .product').count()
    page.click('#more')
    assert page.locator('#matches .product').count()>count>0
    page.click('#reset-search')
    form.locator('[name=sector]').select_option('Food and drink')
    page.click('#result-types [data-kind=values]')
    assert 'show=values' in page.url
    assert page.locator('#matches .product').count()==page.locator('#matches .product.values-only').count()>0
    page.reload()
    expect(page.locator('#result-types [data-kind=values]')).to_have_attribute('aria-pressed','true')
    page.click('#result-types [data-kind=lists]')
    assert page.locator('#matches .product.values-only').count()==0
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.route('**/data/origins/0901.json',lambda route: route.fulfill(status=200,body='{}'))
    page.goto(base+'?q=090111&year=2024')
    page.click('#matches .card-foot button')
    expect(preview).to_contain_text('could not be verified')
    assert not preview.locator('.origin-stat').count()
    page.unroute('**/data/origins/0901.json')
