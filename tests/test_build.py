import csv
import gzip
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import re
import sys
import tempfile
import unittest
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'scripts'), str(ROOT/'collectors')]
from build import build, load
import origin_histories
from pages import BASE, overview, profile, route, search_indexes, embedded, neighbouring_reports
from catalogue import pack, expand
from refresh import extract, FILES

class ImportTrailTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.status = build()
        cls.products, cls.labels, cls.meta = load(ROOT)
        cls.dist = ROOT/'dist'

    def test_sitemap_contains_only_published_results_with_unique_canonicals(self):
        locs = [n.text for n in ElementTree.parse(self.dist/'sitemap.xml').findall('./{*}url/{*}loc')]
        histories = {BASE+'origin-share/'+origin_histories.path(p) for p in origin_histories.read_profiles(ROOT)}
        self.assertLessEqual(histories, set(locs))
        self.assertEqual(len(locs),self.status['product_year_count']+3+len(histories))
        self.assertEqual(len(locs),len(set(locs)))
        titles, headings = set(), set()
        for url in locs:
            self.assertTrue(url in histories or url.startswith(BASE+'records/') or url in (BASE+'customs-security/',BASE+'origin-share/'))
            page=(self.dist/url.removeprefix(BASE)/'index.html').read_text()
            self.assertIn(f'rel="canonical" href="{url}"', page)
            self.assertEqual(page.count('<h1>'),1)
            titles.add(re.search(r'<title>(.*?)</title>', page)[1])
            headings.add(re.search(r'<h1>(.*?)</h1>', page, re.S)[1])
            # The hub bundles its shared finder into this script on every ordinary page.
            self.assertIn('/assets/tool-metrics.js', page)
        self.assertEqual(len(titles), len(locs))
        self.assertEqual(len(headings), len(locs))
        home=(self.dist/'index.html').read_text()
        self.assertIn('"@type": "Dataset"',home)
        self.assertIn('https://coolcode.ca/maplelabel/records/quebec-cheese-and-coffee/', home)

    def test_origin_histories_cover_each_verified_year_and_keep_zeroes(self):
        profiles = origin_histories.read_profiles(ROOT)
        directory = self.dist/'origin-share'
        landing = (directory/'index.html').read_text()
        years = json.loads((self.dist/'data/origin-status.json').read_text())['years']
        for p in profiles:
            code, path = p['code'], origin_histories.path(p)
            self.assertIn(f'href="./{path}"', landing)
            report = (directory/path/'index.html').read_text()
            self.assertIn(escape(p['definition']), report)
            self.assertEqual(report.count('<table>'), len(years))
            self.assertIn(f'<link rel="icon" href="../../favicon.svg">', report)
            self.assertEqual(report.count('/assets/tool-metrics.js'), 1)
            for other in profiles:
                if p != other:
                    self.assertIn('href="../'+origin_histories.path(other)+'"', report)
            data = json.loads((self.dist/f'data/origins/{code[:4]}.json').read_text())[code]
            for year, (_, total, amounts, _) in data.items():
                table = report.split(f'<caption>{year} · Canadian imports</caption>')[1].split('</table>')[0]
                self.assertIn(f'<td>{total:,}</td><td>100%</td>', table)
                self.assertIn(years[year]['source'], report)
                top = sorted(amounts, key=lambda k: (-amounts[k], k))[:3]
                for k in top:
                    self.assertIn(f'?code={code}&amp;origin={k}&amp;year={year}', table)
                    self.assertIn(f'<td>{amounts[k]:,}</td><td>{amounts[k]/total:.1%}</td>', table)
                self.assertIn(f'<td>{total-sum(amounts[k] for k in top):,}</td>', table)

    def test_another_origin_history_and_changed_coverage(self):
        extra = dict(code='000123',slug='new-product',product='Beans & rice',definition='C & D',
                     scope='Scope',question='Question?',measure='gap',compare=['AA','BB'])
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            (root/'config').mkdir()
            config = root/'config/origin-histories.json'
            config.write_text(json.dumps(origin_histories.read_profiles(ROOT)+[extra]))
            profiles = origin_histories.read_profiles(root)
            self.assertEqual(profiles[-1], extra)
            config.write_text(json.dumps(profiles+[extra]))
            with self.assertRaises(ValueError):
                origin_histories.read_profiles(root)
        data = {'2022':['C & D',100,{'AA':60,'BB':30,'CC':10},None],
                '2023':['C & D',300,{'AA':120,'BB':150,'CC':30},None]}
        index = {'checked_at':'2024-01-01','years':{y:{'AA':'A','BB':'B','CC':'C'} for y in data}}
        def render():
            return origin_histories.history(extra,profiles,{'0001':{'000123':data}},index,
                                            {y:{'source':'https://example.com/'} for y in index['years']})[2]
        page = render()
        self.assertIn('beans &amp; rice', page)
        self.assertIn('down 20.0 percentage points', page)
        self.assertIn('rose by C$60', page)
        self.assertIn('B led the pair by C$30 in 2023', page)
        data['2023'][0] = 'Redefined'
        with self.assertRaises(ValueError):
            render()
        data['2023'][0] = extra['definition']
        data['2023'][1] = 299
        with self.assertRaises(ValueError):
            render()
        del data['2023']
        with self.assertRaises(ValueError):
            render()

    def test_related_reports_keep_the_selected_edition(self):
        by_path = {route(code, year, max(item['years'])): (code, year)
                   for code, item in self.products.items() for year in item['years']}
        links = neighbouring_reports(self.products)
        self.assertEqual(set(by_path.values()), set(links))
        for (code, year), targets in links.items():
            self.assertLessEqual(len(targets), 4)
            for sibling, path in targets:
                self.assertEqual(by_path[path], (sibling, year))
                self.assertEqual(code[:2], sibling[:2])
                self.assertNotEqual(code, sibling)
        # The latest report for a neighbour can be older or newer than this one's.
        products = {code: {'years': dict.fromkeys(yr)} for code, yr in [
            ('990001', ['2023']), ('990002', ['2023', '2025']),
            ('990003', ['2025']), ('980001', ['2023'])]}
        links = neighbouring_reports(products)
        self.assertEqual(links['990001','2023'], [('990002','records/hs-990002/2023/')])
        self.assertEqual(links['990002','2023'], [('990001','records/hs-990001/')])
        self.assertEqual(links['980001','2023'], [])
        page = (self.dist/'records/hs-090111/2023/index.html').read_text()
        self.assertIn('href="../../../records/hs-090121/2023/">HS 090121', page)
        self.assertIn('HS 090111 · Trade year 2023', page)

    def test_independent_lists_and_value_groups(self):
        from pages import highlights
        html = highlights(self.products, './', '2024')
        self.assertIn('79.35%', html)
        self.assertIn('2,009 entries', html)
        self.assertIn('0 national entries', html)
        self.assertIn('7 entries for Canadian re-imports', html)
        self.assertEqual(highlights({}, './', '2030'), '')
        for href in re.findall(r'href="([^"]+)"', html):
            path, anchor = href.split('#')
            self.assertIn(f'id="{anchor}"', (self.dist / path / 'index.html').read_text())

    def test_complete_value_search_in_every_retained_year(self):
        directory=self.dist/'data'
        receipt=json.loads((directory/'origin-status.json').read_text())
        for year in receipt['years']:
            snapshot=json.loads(gzip.decompress((ROOT/f'data/origins/{year}.json.gz').read_bytes()))
            raw=(directory/f'value-search-{year}.json').read_bytes()
            self.assertEqual(gzip.decompress((directory/f'value-search-{year}.json.gz').read_bytes()),raw)
            index=json.loads(raw)
            self.assertEqual(index['year'],year)
            self.assertEqual(set(index['countries']),set(snapshot['countries']))
            observed={code:keys for code,_,_,_,keys in index['rows']}
            self.assertEqual(len(observed),len(index['rows']))
            self.assertEqual(observed,{code:sorted(v[2]) for code,v in snapshot['products'].items()})
            self.assertIn('data-values="'+str(len(observed))+'"',(self.dist/'index.html').read_text())
        self.assertEqual(index['countries']['CA'],'Re-Imports (Canada)')
        self.assertEqual(index['countries']['US'],'United States')

    def test_origin_publication(self):
        folder=self.dist/'data'
        status=json.loads((folder/'origin-status.json').read_text())
        raw_index=(folder/'origin-index.json').read_bytes()
        self.assertEqual(status['index_sha256'],sha256(raw_index).hexdigest())
        index=json.loads(raw_index)
        self.assertEqual(len(index['products']),status['product_count'])
        self.assertEqual(index['checked_at'],status['checked_at'])
        self.assertEqual(list(index['years']),list(status['years']))
        self.assertEqual(set(index['files']),{code[:4] for code in index['products']})
        raw=(folder/'origins/0901.json').read_bytes()
        self.assertEqual(sha256(raw).hexdigest(),index['files']['0901'])
        coffee=json.loads(raw)['090111']
        for _,total,amounts,ised in coffee.values():
            self.assertEqual(sum(amounts.values()),total)
            if ised:
                self.assertTrue((self.dist/ised['path']/'index.html').exists())
        self.assertEqual(coffee['2024'][3]['origins']['BR'],'Brazil')
        self.assertEqual(coffee['2024'][3]['value'],self.products['090111']['years']['2024']['concentration'][-1][1])

    def test_green_coffee_evidence_in_static_markup(self):
        record=self.products['090111']['years']['2024']
        page=(self.dist/route('090111','2024',max(self.products['090111']['years']))/'index.html').read_text()
        self.assertEqual(record['concentration'][-1][-1],100.0)
        for count,value,share in record['concentration']:
            self.assertIn(f'{share:g}%', page)
            self.assertIn(f'${value:,}',page)
        national_names=[record['firms'][i][0] for i in record['national']]
        self.assertTrue(national_names)
        self.assertTrue(all(name.replace('&','&amp;') in page for name in national_names))
        self.assertIn('2023', self.products['090111']['years'])
        self.assertIn('Brazil',record['origins'])
        self.assertIn('Maple Label',page)

    def test_company_search_index_and_sensitive_script_escaping(self):
        extra={'999998':{'years':{'2022':{'description':'Token </script>', 'national':[0], 'origins':{}, 'firms':[['Café test','Québec','Québec']]}}}}
        label={'999998':['Example <beans>','Research']}
        meta={'years':{'2022':{'catalogue':'https://example.org','files':{}}},'checked_at':'2023-10-04T00:00:00Z'}
        page=overview(meta,extra,label,'./',directory=True)
        self.assertIn('Example &lt;beans&gt;',page)
        cards,names=search_indexes(extra,label,{})
        self.assertIn('Café test, Québec, Québec',names)
        self.assertIn('Token </script>',cards[0][-1])
        self.assertNotIn('</script>',embedded(cards))
        self.assertIn('2022',profile('999998','2022',extra['999998'],label,meta,'../../'))

    def test_unknown_codes_are_automatic_and_missing_year_labels_are_attributed(self):
        with tempfile.TemporaryDirectory() as temp:
            root=Path(temp)
            row={'description':'Example','firms':[['Example','Town','Region']],'national':[0],'origins':{}}
            empty={**row,'firms':[],'national':[]}
            pack(root/'data/chapters/2020',{'123456':{**row,'description':''},'123457':empty})
            pack(root/'data/chapters/2021',{'123456':empty,'123457':empty})
            products,labels=expand(root,{'years':{'2020':{},'2021':{}}},{})
            self.assertEqual(set(products),{'123456'})
            self.assertEqual(labels['123456'][0],'Example')
            self.assertEqual(products['123456']['years']['2020']['description_source'],'ISED 2021')
            self.assertEqual(products['123456']['years']['2021']['firms'],[])

    def test_generated_product_download_and_origin_chart(self):
        code='900580'
        product=json.loads((self.dist/f'data/products/{code}.json').read_text())
        self.assertEqual(product,self.products[code])
        report=product['years']['2024']
        page=(self.dist/route(code,'2024',max(product['years']))/'index.html').read_text()
        for i,(country,refs) in sorted(enumerate(report['origins'].items()),key=lambda pair:-len(pair[1][1]))[:10]:
            self.assertIn(f'href="#origin-{i}"',page)
            self.assertIn(f'id="origin-{i}"',page)
            self.assertIn(f'<b>{len(refs):,}</b>',page)

    def test_origin_evidence_survives_missing_description_and_national_row(self):
        with tempfile.TemporaryDirectory() as temp:
            files = [Path(temp)/f'{i}.csv' for i in range(3)]
            fields = ['HS6-SH6','COMPANY-ENTREPRISE','CITY-VILLE','PROVINCE_ENG','DATA_YEAR-ANNÉE_DES_DONNÉES']
            headers = [['HS6-SH6','DESCRIPTION_ENG'],fields,[*fields,'COUNTRY']]
            records = [[['012345','Official']],
                       [['012345','Alpha','Ottawa','Ontario','2020']],
                       [['012345','Alpha','Ottawa','Ontario','2020','Japan'],['012346','Beta','Toronto','Ontario','2020','Brazil']]]
            for path, header, rows in zip(files,headers,records):
                with path.open('w',newline='') as f:
                    writer=csv.writer(f); writer.writerow(header); writer.writerows(rows)
            result=extract(dict(zip(FILES,files)), '2020',{'012345':['One','Test'],'012346':['Two','Test']})
            self.assertEqual(result['012346']['description_source'],'Import Trail')
            self.assertEqual(result['012346']['national'],[])
            self.assertEqual(result['012346']['origins'],{'Brazil':[0]})
            self.assertEqual(result['012346']['firms'],[('Beta','Toronto','Ontario')])
            self.assertEqual(result['012345']['description_source'],'ISED')

if __name__=='__main__':
    unittest.main()
