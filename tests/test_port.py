"""Check custom catalogue examples and page sizes independently of the saved edition."""
import json
from pathlib import Path
import sys
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from pages import search_form
from port import options


class CatalogueSettingsTests(unittest.TestCase):
    def test_extra_city_and_size(self):
        config=json.loads((ROOT/'config/browse.json').read_text())
        menu=config['catalogue']
        menu['page_size']=39
        menu['search_examples'].append(['Québec & area','Québec','','company'])
        index={'examples':[['080810','US','Apples']]}
        receipt={'checked_at':'2026-01-01','index_sha256':'0'*64}
        settings=options(config,index,receipt,{},'2024')
        html=search_form({},'./',{'2024':{}},settings=settings)
        self.assertIn('data-product="Québec" data-source="" data-needs-list="1">Québec &amp; area',html)
        self.assertEqual(settings['page_size'],39)
        for key in ('page_size','comparison_size','top_origins'):
            with self.subTest(key=key), self.assertRaises(ValueError):
                options({'catalogue':dict(menu,**{key:0})},index,receipt,{},'2024')
