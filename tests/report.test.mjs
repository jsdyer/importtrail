import test from 'node:test';
import assert from 'node:assert/strict';
import {listURL, listCSV, citation} from '../web/report.mjs';

const country = 'Côte d’Ivoire';
const canonical = 'https://coolcode.ca/importtrail/records/hs-090111/2031/?firm=private#matching-firm';
const url = listURL(canonical,'2031',country);
const sample = {
  year:'2031',code:'090111',product:'Coffee',country,checked:'January 5, 2033',
  source:'https://example.org/workbook.xls',url,rows:[['=SUM(1,2)','A "quoted" address']]
};

test('list links retain only the chosen year and origin',()=>{
  const target = new URL(url);
  assert.deepEqual([...target.searchParams],[['year','2031'],['origin',country]]);
  assert.equal(target.hash,'#origins');
  assert.equal(listURL(canonical,'2031',''),canonical.split('?')[0]+'?year=2031#national');
});

test('citations identify the exact scope and workbook without listing names',()=>{
  const text = citation(sample);
  for (const item of [country,'1 entry','HS 090111','trade year 2031',sample.checked,sample.source,url])
    assert.ok(text.includes(item));
  assert.ok(!text.includes('SUM'));
});

test('CSV keeps HS leading zeroes, quotes punctuation and protects against spreadsheet formulas',()=>{
  const csv = listCSV(sample);
  assert.ok(csv.includes('"090111"'));
  assert.ok(csv.includes('"\'=SUM(1,2)","A ""quoted"" address"'));
  assert.ok(csv.includes('"'+country+'"'));
  assert.ok(csv.endsWith('"'+sample.source+'","'+url+'"\r\n'));
});
