from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import sys
from tempfile import TemporaryDirectory
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT/'scripts'), str(ROOT/'collectors')]
import origins
from origin_pages import verify_publication


class OriginTests(unittest.TestCase):
    def test_mixed_or_modified_origin_files_fail_before_publication(self):
        with TemporaryDirectory() as d:
            folder=Path(d)
            (folder/'origins').mkdir()
            heading=folder/'origins/0901.json'
            heading.write_bytes(b'{"090111":{}}\n')
            info=dict(checked_at='2026-12-17T15:28:13Z',years={'2025':{}})
            payload=origins.encode(dict(**info,products={'090111':[]},
                                        files={'0901':sha256(heading.read_bytes()).hexdigest()}))
            index=folder/'origin-index.json'
            index.write_bytes(payload)
            report=dict(**info,product_count=1,index_sha256=sha256(payload).hexdigest())
            receipt=folder/'origin-status.json'
            receipt.write_bytes(origins.encode(report))
            verify_publication(folder)
            index.write_bytes(payload.rstrip())
            with self.assertRaisesRegex(ValueError,'index checksum'):
                verify_publication(folder)
            index.write_bytes(payload)
            receipt.write_bytes(origins.encode(dict(report,product_count=2)))
            with self.assertRaisesRegex(ValueError,'coverage'):
                verify_publication(folder)
            receipt.write_bytes(origins.encode(report))
            heading.write_bytes(b'{}')
            with self.assertRaisesRegex(ValueError,'checksum failed for 0901'):
                verify_publication(folder)
            heading.unlink()
            with self.assertRaisesRegex(ValueError,'Missing'):
                verify_publication(folder)

    def table(self, digits=6, rows=None):
        cols = origins.HEADER[:6 if digits==2 else 8]
        cols[1] = 'HS'+str(digits)
        code = '0901110000'[:digits]
        if rows is None:
            rows = [f'2024{m},{code},BR,ON,,100'+(',5,KGM' if digits!=2 else '') for m in origins.MONTHS]
        stream = BytesIO(('\n'.join([','.join(cols)] + rows)).encode())
        return origins.aggregate(stream, '2024', digits, {'BR'}, {'090111'})

    def test_reconcile_all_tables(self):
        six, ten, two = self.table(), self.table(10), self.table(2)
        self.assertEqual(six[0][('090111','BR')],1200)
        origins.reconcile(six,ten,two)
        ten[0]['090111','BR'] += 1
        with self.assertRaisesRegex(ValueError,'product and origin'):
            origins.reconcile(six,ten,two)
        two[1]['202401','09'] -= 1
        with self.assertRaisesRegex(ValueError,'Monthly'):
            origins.reconcile(six,self.table(10),two)

    def test_bad_source(self):
        row='202401,090111,BR,ON,,100,5,KGM'
        for rows in ([row],[row,row],[row.replace('BR','??')],[row.replace(',100,',',-1,')],[row+',']):
            with self.subTest(rows=rows), self.assertRaises(ValueError):
                self.table(rows=rows)

    def test_custom_preset_and_checked_file(self):
        with TemporaryDirectory() as d:
            root=Path(d)
            (root/'config').mkdir()
            config=origins.settings(ROOT)
            config['examples'].append(['090111','CO','Coffee from Colombia'])
            (root/'config/origins.json').write_bytes(origins.encode(config))
            self.assertGreater(len(origins.settings(root)['examples']),len(origins.settings(ROOT)['examples']))
            config['years'].append(2021)
            (root/'config/origins.json').write_bytes(origins.encode(config))
            with self.assertRaises(ValueError):
                origins.settings(root)
        folder=ROOT/'data/origins'
        meta=json.loads((folder/'status.json').read_text())['years']['2024']
        data=origins.load(folder,'2024',meta)
        data['products']['090111'][1] += 1
        with self.assertRaisesRegex(ValueError,'denominator'):
            origins.validate(data,meta)
        with self.assertRaisesRegex(ValueError,'checksum'):
            origins.load(folder,'2024',dict(meta,saved_sha256='0'*64))
