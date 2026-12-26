"""Test first visits, local search and static edition pages at desktop and phone widths."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import os
import tempfile
import threading
from playwright.sync_api import sync_playwright

from catalog_browser import check_catalogue
from compare_browser import check_comparison
from customs_browser import check_customs
from report_browser import check_report
from shares_browser import check_origins

ROOT = Path(__file__).resolve().parents[1]

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def check_aisle(page, base, js):
    page.click('#aisle-jump')
    aisle = page.locator('#aisle')
    assert aisle.is_visible()
    assert 'HS 081010' in aisle.inner_text() and 'HS 081110' in aisle.inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if not js:
        assert not aisle.locator('.aisle-menu').is_visible()
        aisle.locator('summary:visible').click()
        assert 'Value/Valeur' in aisle.inner_text()
        return
    aisle.locator('[data-pick="2022"]:visible').click()
    assert 'Chile led Peru by $163,241' in aisle.inner_text()
    aisle.locator('summary:visible').click()
    assert 'ODPFN015_202212N.csv' in aisle.inner_text()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    aisle.locator('[data-aisle="apples"]').click()
    assert aisle.locator('[data-receipt="2022"]:visible').count()==1
    aisle.locator('[data-pick="2025"]:visible').click()
    expected = base + '?aisle=apples&pick=2025#aisle'
    assert page.url == expected == page.get_attribute('#aisle-link','href')
    page.reload()
    assert 'Chile led the United States by $77,740' in aisle.inner_text()
    aisle.locator('.goods-card:visible').last.click()
    page.wait_for_selector('#answer')
    assert page.input_value('#product') == '081330'
    assert page.input_value('#origin') == 'CL'
    assert page.input_value('#peer') == 'US'
    assert page.input_value('#to') == '2025'
    page.goto(base)
    page.fill('#catalog-filter input[name=q]', 'frozen strawberry')
    page.wait_for_selector('#matches a[data-code="081110"]')
    assert page.is_hidden('#aisle-jump') and aisle.is_hidden()
    page.click('#reset-search')
    assert page.is_visible('#aisle-jump') and aisle.is_visible()


def check_security(page,base,js=True):
    page.goto(base)
    page.get_by_role('link',name='Customs security calculator').click()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if not js:
        assert '$60,000' in page.inner_text('table')
        return
    page.wait_for_selector('#agreement')
    assert page.inner_text('#agreement')=='$60,000'
    page.click('[data-example=steady]')
    assert page.inner_text('#agreement')=='$10,000'
    page.click('[data-example=small]')
    assert page.inner_text('#deposit')=='$3,000'
    page.click('summary')
    page.locator('#balances input').first.fill('15000001')
    assert page.inner_text('#deposit')=='$10,000,000'
    assert page.inner_text('#agreement')=='$7,500,000.50'
    page.locator('#balances input').first.fill('')
    assert page.is_hidden('#out')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')


def check_shares(page,base,js,width,shots):
    url=base+'origin-share/'
    page.goto(url)
    page.locator('#histories a[href*="080222"]').click()
    assert 'shelled hazelnuts' in page.inner_text('h1')
    assert page.locator('.ledgers table').count()>=4
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if js:
        page.locator('.partners a').first.click()
        page.wait_for_selector('#answer')
        assert page.input_value('#product')=='080222'
        assert page.input_value('#origin')=='US'
    page.goto(url+'?code=090111&origin=Brazil&year=2025&from=2022')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    if not js:
        assert 'Brazil' in page.inner_text('.origin-example')
        return
    page.wait_for_selector('#answer',timeout=6000)
    assert page.input_value('#origin')=='BR'
    assert 'Brazil' in page.inner_text('#headline')
    assert 'Colombia' in page.locator('#comparison button').first.inner_text()
    assert page.locator('.trend').count()>=4
    assert 'code=090111&origin=Brazil&year=2025&classification=HS2022' in page.get_attribute('#duty','href')
    page.screenshot(path=str(shots/f'origin-{width}.png'))
    page.select_option('#to','2024')
    assert 'year=2024&origin=Brazil' in page.get_attribute('#companies','href')
    with page.expect_download() as download:
        page.click('#download')
    assert '090111' in download.value.suggested_filename
    page.locator('#comparison button').first.click()
    assert 'Colombia' in page.inner_text('#headline')
    page.fill('#find','080810')
    page.locator('#selected').get_by_text('080810',exact=False).wait_for(timeout=6000)
    page.goto(url+'?code=2709.00&origin=US&year=2024')
    page.wait_for_selector('#answer')
    assert page.input_value('#product')=='270900'
    page.fill('#find','HS 0901.11')
    page.locator('#selected').get_by_text('090111',exact=False).wait_for(timeout=6000)
    page.goto(url+'?code=000000')
    page.locator('#feedback').get_by_text('No matching product',exact=False).wait_for(timeout=6000)
    assert page.is_hidden('#answer') and not page.input_value('#product')
    page.goto(url+'?code=090111&origin=Unknown')
    page.locator('#feedback').get_by_text('origin is unavailable',exact=False).wait_for(timeout=6000)
    assert page.is_hidden('#answer')
    page.goto(url+'?code=090111')
    page.wait_for_selector('#answer',timeout=6000)
    assert '090111' in page.inner_text('#selected')
    if width==1280:
        page.goto(base+'records/hs-090111/?year=2024&origin=Brazil')
        page.locator('#by-value').click()
        page.wait_for_selector('#answer',timeout=6000)
        assert page.input_value('#origin')=='BR' and page.input_value('#to')=='2024'
        assert '2024' in page.inner_text('#headline')
        page.route('**/data/origins/0901.json',lambda route:route.fulfill(status=200, body='{}'))
        page.goto(url+'?code=090111')
        page.locator('#feedback').get_by_text('Could not verify',exact=False).wait_for(timeout=6000)
        assert page.is_hidden('#answer')
        page.unroute('**/data/origins/0901.json')


def main():
    data=ROOT/'dist/data/products'
    coffee=json.loads((data/'090111.json').read_text())['years']
    year=max(coffee)
    national=coffee[year]['national']
    listing=coffee[year]['firms'][national[0]] if national else coffee[year]['firms'][0]
    origin=next(iter(coffee[year]['origins']),None)
    prior=min(coffee)
    shots=ROOT/'browser-checks'
    shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        (Path(temp)/'importtrail').symlink_to(ROOT/'dist',target_is_directory=True)
        server=ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=temp))
        threading.Thread(target=server.serve_forever,daemon=True).start()
        base=f'http://127.0.0.1:{server.server_port}/importtrail/'
        try:
            with sync_playwright() as p:
                browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH') or None)
                errors=[]
                for width, height, js in [(1280,850,True),(390,844,True),(320,640,True),(320,640,False)]:
                    ctx=browser.new_context(viewport={'width':width,'height':height},java_script_enabled=js)
                    page=ctx.new_page()
                    page.on('pageerror',lambda e:errors.append(str(e)))
                    page.goto(base)
                    assert page.get_by_role('heading',level=1).inner_text()=='Who imports goods into Canada?'
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    check_aisle(page,base,js)
                    page.goto(base)
                    if page.locator('#highlights a').count():
                        page.locator('#highlights a').first.click()
                        # Wait for the new document to resolve the fragment before counting it.
                        page.locator(':target').first.wait_for(state='attached')
                        assert page.locator(':target').count() == 1
                        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                        page.goto(base)
                    if js:
                        page.goto(base+'records/hs-090111/?year='+prior+'#national')
                        page.wait_for_url('**/'+prior+'/?year='+prior+'#national')
                        page.goto(base)
                    variant='interactive' if js else 'static'
                    page.screenshot(path=str(shots/f'home-{width}-{variant}.png'))
                    if js:
                        search=page.get_by_role('searchbox',name='Search listings')
                        search.wait_for(state='visible')
                        box=search.bounding_box()
                        assert 0 <= box['y'] and box['y'] + box['height'] <= height, (width,height,box)
                        assert page.locator('#show-results').is_hidden()
                        page.get_by_role('button',name='Coffee from Brazil').click()
                        page.locator('#show-results').click()
                        assert page.locator('#matches a:focus').get_attribute('data-code')=='090111'
                        saved=page.url
                        page.locator('#edit-filters').click()
                        assert page.locator('#catalog-filter input:focus').count()==1 and page.url==saved
                        page.get_by_role('button',name='Clear filters').click()
                        assert page.locator('#edit-filters').is_hidden()
                        search.fill('nothing-matches-xyz')
                        page.locator('#search-status').get_by_text('No matches',exact=False).wait_for()
                        search.fill(listing[0])
                        page.locator('#matches [data-code="090111"]').wait_for()
                        page.locator('#matches [data-code="090111"]').click()
                        page.locator('#matching-firm').wait_for(state='visible')
                        assert listing[0] in page.inner_text('#matching-firm')
                        page.go_back()
                        search.wait_for()
                        page.get_by_role('button',name='Clear filters').click()
                        page.get_by_label('Sector').select_option('Electronics')
                        page.locator('#matches .product').first.wait_for()
                        assert page.locator('#matches .product').count()>0
                        assert not page.locator('#matches [data-code="090111"]').count()
                        page.get_by_role('button',name='Telescopes',exact=True).click()
                        page.locator('#matches [data-code="900580"]').click()
                        page.locator('.ranking a').first.click()
                        page.locator('details.origin[open]').wait_for()
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        page.goto(base+'?q=HS+2709.00&year=2024&origin=United+States')
                        oil=page.locator('#matches [data-code="270900"]')
                        oil.wait_for()
                        assert 'Import values only' in oil.inner_text()
                        oil.click()
                        page.wait_for_selector('#answer')
                        assert page.input_value('#origin')=='US' and page.input_value('#to')=='2024'
                        assert 'code=270900&origin=United+States' in page.get_attribute('#duty','href')
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        page.goto(base+'records/?q=crude+oil&year=2025')
                        oil.wait_for()
                        assert '2025' in oil.inner_text()
                        assert 'No importer directory' in page.inner_text('#search-status')
                        page.goto(base+'?q=8471.70')
                        page.locator('#matches [data-code="847170"]').wait_for()
                        page.get_by_role('button',name='Clear filters').click()
                    else:
                        assert not page.locator('#catalog-filter').is_visible()
                    page.locator('#featured [data-code="090111"]').click()
                    assert 'green coffee' in page.locator('h1').inner_text().lower()
                    if national:
                        assert page.locator('#national').get_by_text(listing[0],exact=True).count()>0
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    if js and national:
                        name_filter=page.get_by_role('searchbox',name='Find a listed name or city')
                        name_filter.fill(listing[0])
                        assert page.locator('#national tbody tr:visible').count()>0
                        name_filter.fill('no-such-company-xyz')
                        assert page.locator('#national tbody tr:visible').count()==0
                    if origin:
                        group=page.locator('details').filter(has=page.locator('summary',has_text=origin)).first
                        group.locator('summary').click()
                        assert group.locator('li').first.is_visible()
                    page.get_by_role('link',name=prior,exact=True).click()
                    assert f'/{prior}/' in page.url and prior in page.locator('.years strong').inner_text()
                    assert 'Canadian importers' in page.locator('h1').inner_text()
                    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                    if prior == '2023':
                        page.locator('a[href="#related"]').click()
                        page.locator('#related a[href*="hs-090121/"]').click()
                        assert 'HS 090121 · Trade year 2023' in page.locator('h1').text_content()
                        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
                    if js and '2023' in coffee and '2024' in coffee:
                        page.goto(base+'records/hs-090111/?from=2023&to=2024&origin=Brazil#compare')
                        page.wait_for_selector('.comparison-rows li')
                        assert page.locator('.comparison-groups b').all_text_contents()==['5','5','3']
                        assert '8 entries in 2023 and 10 in 2024' in page.inner_text('#comparison-answer')
                        assert page.locator('.comparison-warning:visible').count()
                        page.locator('#compare').screenshot(path=str(shots/f"compare-{width}.png"))
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        with page.expect_popup() as dest:
                            page.locator('.comparison-rows a').first.click()
                        dest.value.wait_for_selector('details[open][data-country=Brazil] li.matched')
                        assert '2023' in dest.value.locator('.years strong').inner_text()
                        dest.value.close()
                        page.click('[data-group=earlier]')
                        assert page.locator('.comparison-rows li').count()==3
                        page.goto(page.locator('#compare-body>.links a').get_attribute('href'))
                        page.wait_for_selector('[data-group=earlier][aria-pressed=true]')
                        page.fill('#comparison-find','unknown-nonexistent')
                        assert page.locator('.comparison-rows li').count()==0
                        page.select_option('#compare-origin','')
                        assert page.locator('.comparison-groups b').all_text_contents()==['7','6','4']
                        assert not page.input_value('#comparison-find')
                        with page.expect_download() as export:
                            page.locator('#compare-body>.links button').click()
                        assert len(export.value.path().read_text(encoding='utf-8-sig').splitlines())==18
                        page.goto(base+'?q=090111&year=2023&origin=Brazil')
                        older=page.locator('#matches [data-code="090111"]')
                        older.wait_for()
                        assert 'Brazil · 8 listed entries' in older.inner_text()
                        page.select_option('#catalog-filter select[name=year]','2024')
                        older.get_by_text('Brazil · 10 listed entries').wait_for()
                        older.click()
                        page.wait_for_selector('details.origin[data-country=Brazil][open]')
                        assert page.input_value('#list-choice')=='Brazil'
                        duty=page.locator('.trade-tools a').first
                        assert duty.get_attribute('href')=='https://coolcode.ca/dutycheck/?code=090111&origin=Brazil&year=2024&classification=HS2022'
                        page.select_option('#list-choice','')
                        assert duty.get_attribute('href')=='https://coolcode.ca/dutycheck/?q=090111'
                        page.select_option('#list-choice','Brazil')
                        page.click('#compare-list')
                        page.wait_for_selector('.comparison-rows li')
                        assert page.input_value('#compare-origin')=='Brazil'
                        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                        if width==1280:
                            page.route('**/data/value-search-2024.json*',lambda route:route.fulfill(status=503,body=''))
                            page.goto(base+'?q=270900&year=2024')
                            page.locator('#search-status').get_by_text('value search could not load',exact=False).wait_for()
                            assert page.locator('#matches a').count()==0
                            page.fill('input[name=q]','090111')
                            page.wait_for_selector('#matches a[data-code="090111"]')
                            page.unroute('**/data/value-search-2024.json*')
                        page.goto(base+'?q=090111&year=1995')
                        page.locator('#search-status').get_by_text('That edition is unavailable',exact=False).wait_for()
                        assert page.locator('#matches a').count()==0
                        page.goto(base+'?q=090111&year=2024&origin=Unknown')
                        page.locator('#search-status').get_by_text('No matches',exact=False).wait_for()
                        assert page.locator('#matches a').count()==0
                        page.goto(base+'records/hs-030632/?year=2024')
                        assert page.locator('.trade-tools a').last.get_attribute('href').endswith('product=lobster&province=NS&mode=ytd&month=202412')
                    check_shares(page,base,js,width,shots)
                    check_security(page,base,js)
                    ctx.close()
                for check in (check_catalogue, check_comparison, check_customs, check_report, check_origins):
                    page=browser.new_page(viewport={'width':1280,'height':900})
                    page.on('pageerror',lambda error:errors.append(str(error)))
                    check(page,base)
                    page.close()
                    print(check.__name__, 'passed')
                assert not errors, errors
                browser.close()
        finally:
            server.shutdown()

if __name__=='__main__':
    main()
