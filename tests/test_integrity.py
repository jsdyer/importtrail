import csv
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import sys
import unittest

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'collectors'))
from refresh import extract, FILES
from validation import check_coverage, verify


class SourceChecks(unittest.TestCase):
    def setUp(self):
        tmp=TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.files={name:Path(tmp.name)/f'{i}.csv' for i,name in enumerate(FILES)}
        fields=['HS6-SH6','COMPANY-ENTREPRISE','CITY-VILLE','PROVINCE_ENG','DATA_YEAR-ANNÉE_DES_DONNÉES']
        self.headers=[['HS6-SH6','DESCRIPTION_ENG'],fields,[*fields,'COUNTRY']]
        self.rows=[[['090111','Coffee']],
                   [['090111','A','Halifax','NS','2024'],['090111','B','Victoria','BC','2024']],
                   [['090111','A','Halifax','NS','2024','Brazil'],['090111','A','Halifax','NS','2024','Brazil'],
                    ['090111','B','Victoria','BC','2024','Brazil']]]
        self.audit={}

    def extract(self):
        for file,header,rows in zip(self.files.values(),self.headers,self.rows):
            with file.open('w',newline='') as stream:
                writer=csv.writer(stream)
                writer.writerow(header)
                writer.writerows(rows)
        return extract(self.files,'2024',audit=self.audit)

    def test_same_count_different_identity_and_cutoff(self):
        before=self.extract()
        audit=deepcopy(self.audit)
        self.assertEqual(audit['files']['origins'],dict(rows=3,excluded=0,repeated=1))
        self.rows[2].reverse()
        verify(self.extract(),audit)
        self.rows[2][0][1]='Changed'
        with self.assertRaisesRegex(ValueError,'do not match'):
            verify(self.extract(),audit)
        with self.assertRaisesRegex(ValueError,'changed'):
            check_coverage(before,self.extract())
        self.rows[2].pop(0)
        with self.assertRaisesRegex(ValueError,'smaller'):
            check_coverage(before,self.extract())

    def test_reject_shifted_headers_short_rows_and_fractional_year(self):
        self.rows[1][0][4]='2024.5'
        with self.assertRaises(ValueError):
            self.extract()
        self.rows[1][0].pop()
        with self.assertRaisesRegex(ValueError,'width'):
            self.extract()
        self.headers[1][1]='HS6-SH6'
        with self.assertRaisesRegex(ValueError,'columns'):
            self.extract()

    def test_conflicting_product_label_and_missing_chapter(self):
        self.extract()
        with self.assertRaisesRegex(ValueError,'do not match'):
            verify({},self.audit)
        self.rows[0].append(['090111','Another description'])
        with self.assertRaisesRegex(ValueError,'Repeated'):
            self.extract()
