"""Confirm monthly bar navigation, editing and the privacy of local changes."""
from playwright.sync_api import expect


def check_customs(page, base):
    original = page.viewport_size
    try:
        page.set_viewport_size({'width': 390, 'height': 844})
        page.goto(base + 'customs-security/?example=steady')
        expect(page.locator('#agreement')).to_have_text('$10,000')
        url = page.url
        bars = page.locator('#months button')
        expect(bars).to_have_count(12)
        bars.first.press('End')
        expect(bars.last).to_be_focused()
        page.keyboard.press('ArrowLeft')
        expect(page.locator('#month-readout')).to_contain_text('Month 11')
        page.keyboard.press('Enter')
        field = page.locator('#balances input').nth(10)
        expect(field).to_be_focused()
        field.fill('48001')
        page.click('#review-amounts')
        expect(page.locator('#out')).to_be_focused()
        expect(page.locator('#deposit')).to_have_text('$48,001')
        expect(page.locator('#agreement')).to_have_text('$24,000.50')
        expect(page.locator('#peak-label')).to_contain_text('Month 11')
        expect(bars.nth(10)).to_have_accessible_name('Edit month 11, $48,001, peak balance')
        bars.first.click()
        field = page.locator('#balances input').first
        expect(field).to_be_focused()
        field.fill('-1')
        expect(field).to_have_attribute('aria-invalid', 'true')
        expect(page.locator('#out')).to_be_hidden()
        page.click('#review-amounts')
        expect(field).to_be_focused()
        field.fill('999999999999')
        page.click('#review-amounts')
        expect(page.locator('#agreement')).to_have_text('$10,000,000')
        assert page.url == url
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        page.reload()
        expect(page.locator('#agreement')).to_have_text('$10,000')
    finally:
        if original:
            page.set_viewport_size(original)
