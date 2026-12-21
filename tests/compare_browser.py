"""Exercise the linked company comparison, including a one-year origin."""
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect


def check_comparison(page, base):
    previous = page.viewport_size
    try:
        page.set_viewport_size({"width": 390, "height": 844})
        route = base + 'records/hs-090111/?from=2023&to=2024&origin=Brazil#compare'
        page.goto(route)
        panel = page.locator('#compare')
        groups = panel.locator('.comparison-groups button')
        expect(groups).to_have_count(3)
        expect(panel.locator('.comparison-chart strong')).to_have_text(["8", "10"])
        assert panel.locator('.compare-rail [data-part="both"]').evaluate_all(
            'items => items.map(e=>e.style.width)') == ["50%", "50%"]
        panel.locator('[data-part="later"]').click()
        expect(panel.locator('[data-group="later"]')).to_have_attribute('aria-pressed', 'true')
        expect(panel.locator('.comparison-rows li')).to_have_count(5)
        panel.locator('.comparison-sources summary').click()
        sources = panel.locator('.comparison-sources a').filter(has_text='workbook')
        expect(sources).to_have_count(2)
        assert all('bycountry' in url for url in sources.evaluate_all('a=>a.map(e=>e.href)'))
        name = panel.locator('#comparison-find')
        name.fill('Debert')
        expect(panel.locator('[data-group="earlier"]')).to_have_attribute('aria-pressed', 'true')
        expect(panel.locator('.comparison-rows li')).to_have_count(1)
        expect(panel.locator('.comparison-rows li')).to_contain_text('Debert')
        name.press('Enter')
        expect(panel.locator('.comparison-rows a')).to_be_focused()
        page.evaluate("""() => {
            Object.defineProperty(navigator, 'clipboard', {configurable:true,
                value:{writeText:async text=>{window.linkText=text}}});
        }""")
        try:
            page.click('#copy-comparison')
            expect(page.locator('.comparison-copy')).to_contain_text('link copied')
            link = urlparse(page.evaluate('window.linkText'))
            assert link.fragment == "compare"
            assert parse_qs(link.query) == {
                'from': ['2023'], 'to': ['2024'], 'origin': ['Brazil'], 'group': ['earlier']}
            page.evaluate("()=>{navigator.clipboard.writeText=()=>Promise.reject()}")
            page.click('#copy-comparison')
            expect(page.locator('.comparison-copy input')).to_have_value(link.geturl())
        finally:
            page.evaluate("()=>{delete navigator.clipboard; delete window.linkText}")
        page.get_by_role('button', name='Clear group search').click()
        expect(name).to_be_focused()
        expect(panel.locator('.comparison-rows li')).to_have_count(3)
        page.set_viewport_size({"width": 320, "height": 750})
        page.select_option('#compare-origin', 'Germany')
        expect(panel.locator('.comparison-chart')).to_be_hidden()
        expect(panel.locator('#comparison-answer')).to_contain_text("No published list for 2024")
        expect(panel.locator('.comparison-rows')).to_be_hidden()
        expect(panel.locator('#compare-body>.links button')).to_be_hidden()
        panel.locator('.comparison-suggest').click()
        expect(panel.locator('#compare-origin')).to_have_value('')
        expect(panel.locator('.comparison-chart strong')).to_have_text(["11", "13"])
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    finally:
        if previous:
            page.set_viewport_size(previous)
