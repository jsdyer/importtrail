"""Exercise a shared comparison, year selection and supporting files on a phone."""
import json
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect


def check_origins(page, base):
    root = Path(__file__).resolve().parents[1] / 'dist' / 'data'
    source = json.loads((root/'origin-status.json').read_text())['years']
    figures = json.loads((root/'origins'/'0901.json').read_text())['090111']
    available = sorted(year for year, row in figures.items() if {'BR','CO'} <= row[2].keys())
    first, last = available[0], available[-1]
    original = page.viewport_size
    try:
        page.set_viewport_size({'width':390,'height':844})
        page.goto(base+f'origin-share/?code=090111&origin=Brazil&from={first}&year={last}')
        page.wait_for_selector('#answer')
        page.get_by_role('button', name='Compare with Colombia', exact=True).click()
        expect(page.locator('#peer')).to_have_value('CO')
        expect(page.locator('#peer-report')).to_contain_text('Colombia')
        expect(page.locator('#legend span')).to_have_text(['Brazil','Colombia'])
        for year, (_, total, amounts, _) in figures.items():
            active = page.locator(f'.trend[data-year="{year}"]')
            if year in available:
                expect(active.locator('.mark strong')).to_have_text(
                    [f'{amounts[k] / total:.2%}' for k in ('BR','CO')])
        page.click('#cad-mode')
        earlier = available[-2]
        page.locator(f'.trend[data-year="{earlier}"]').press('Enter')
        expect(page.locator('#to')).to_have_value(earlier)
        expect(page.locator('#year-source')).to_have_attribute('href',source[earlier]['source'])
        amounts = figures[earlier][2]
        expect(page.locator('.trend[aria-pressed=true] strong')).to_have_text(
            [f'${amounts[k]:,}' for k in ('BR','CO')])
        page.click('#yearly summary')
        expect(page.locator('#annual article')).to_have_count(len(figures))
        for y in figures:
            expect(page.locator('#annual a', has_text=y)).to_have_attribute('href',source[y]['source'])
        query = parse_qs(urlsplit(page.url).query)
        assert query == {'code':['090111'],'origin':['Brazil'],'year':[earlier],'from':[first],
                         'peer':['CO'],'metric':['cad']}
        page.reload()
        expect(page.locator('#peer')).to_have_value('CO')
        expect(page.locator('#cad-mode')).to_have_attribute('aria-pressed','true')
        page.click('#swap-origin')
        expect(page.locator('#origin')).to_have_value('CO')
        expect(page.locator('#peer')).to_have_value('BR')
        page.click('#share-mode')
        page.select_option('#peer','')
        assert 'peer=' not in page.url and 'metric=' not in page.url
        expect(page.locator('#peer-report')).to_be_hidden()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.set_viewport_size({'width':320,'height':740})
        page.locator('#histories a[href*="271111"]').click()
        page.locator('.pair-open').click()
        expect(page.locator('#origin')).to_have_value('PE')
        expect(page.locator('#peer')).to_have_value('TT')
        expect(page.locator('#peer-report')).to_be_visible()
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    finally:
        if original:
            page.set_viewport_size(original)
