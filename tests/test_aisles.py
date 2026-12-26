"""Grocery examples must reconcile even when the top two shares round to a tie."""
from copy import deepcopy
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'scripts'), str(ROOT/'collectors')]
from aisles import pair_history, render


class GroceryTests(unittest.TestCase):
    def setUp(self):
        self.spec = {'slug':'berries', 'title':'Berries', 'goods':[
            ['081010','Fresh'], ['081110','Frozen']]}
        countries = {'PE':'Peru', 'US':'United States of America', 'CL':'Chile'}
        self.index = {'checked_at':'2026-02-14T00:00:00Z',
                      'years':{'2025':countries, '2024':countries}}
        self.groups = {}
        self.meta = {}
        for code, label in self.spec['goods']:
            years = self.groups.setdefault(code[:4], {}).setdefault(code, {})
            for year in self.index['years']:
                self.meta[year] = {'source':'https://example.org/' + year}
                values = {'CL':250000, 'US':500000, 'PE':250001}
                if code == '081110':
                    values = {'PE':400000, 'US':200000, 'CL':400001}
                    if year == '2024':
                        values.update(PE=400001, CL=400000)
                years[year] = [label, 1000001, values, None]

    def test_order_and_narrow_gap(self):
        rows = pair_history(self.spec, self.groups, self.index)
        self.assertEqual(list(rows), ['2024', '2025'])
        self.assertEqual(rows['2024'][1]['top'][0][0], 'PE')
        self.assertEqual(rows['2025'][1]['top'][0][0], 'CL')
        self.assertEqual(rows['2025'][1]['gap'], 1)
        html = render([self.spec], self.groups, self.index, self.meta)
        self.assertIn('Chile led Peru by <b>$1</b>', html)
        self.assertIn('40.00%', html)
        self.assertIn('$1,000,001', html)
        self.assertIn('Fresh berries had the same leader', html)
        self.assertIn('Frozen berries had a different leader', html)
        self.assertIn('origin=CL&amp;peer=PE&amp;year=2025&amp;from=2024', html)

    def test_steady_leaders_are_distinguished(self):
        self.groups['0811']['081110']['2024'][2].update(PE=400000, CL=400001)
        html = render([self.spec], self.groups, self.index, self.meta)
        self.assertIn('Every year, the United States led fresh berries and Chile led frozen berries.', html)

    def test_add_product_without_changing_earlier_examples(self):
        extra = {'slug':'another', 'title':'More & more',
                 'goods':[['081010','Fresh'], ['081330','Dried']]}
        self.groups['0813'] = {'081330':deepcopy(self.groups['0811']['081110'])}
        html = render([self.spec, extra], self.groups, self.index, self.meta)
        self.assertIn('data-grocery="berries"', html)
        self.assertIn('data-grocery="another" hidden', html)
        self.assertIn('More &amp; more', html)
        self.assertIn('HS 081330', html)
        with self.assertRaises(ValueError):
            render([extra, extra], self.groups, self.index, self.meta)

    def test_no_invented_comparisons(self):
        for issue, record in [
            ('missing observation', None),
            ('changed definition', ['Fresh', 10, {'CL':6,'PE':4}, None]),
            ('inconsistent total', ['Frozen', 11, {'CL':6,'PE':4}, None]),
            ('single origin', ['Frozen', 10, {'CL':10}, None]),
            ('tied leaders', ['Frozen', 10, {'CL':5,'PE':5}, None]),
            ('tied runners up', ['Frozen', 10, {'CL':2,'PE':2,'US':6}, None]),
            ('zero runner up', ['Frozen', 10, {'CL':10,'PE':0}, None])
        ]:
            with self.subTest(issue=issue), self.assertRaises(ValueError):
                self.groups['0811']['081110']['2025'] = record
                pair_history(self.spec, self.groups, self.index)
