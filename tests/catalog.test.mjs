import {test} from 'node:test';
import assert from 'node:assert/strict';
import {filterResults,resultCSV,resultURL} from '../web/catalog-model.mjs';

const base='https://example.org/importtrail/';
const card={code:'090111',year:'2023',name:'Green "coffee", beans',sector:'Plants and crops',countries:{Brazil:8},national:11,origins:7};
const list={card,reason:'A & B, Montréal, Quebec',origin:false};
const value={card:{code:'090112',year:'2025',name:'Decaf',sector:card.sector,valueOnly:true,countries:{Brazil:'BR'}}};

test('links preserve HS6, year, origin and exact published name',()=>{
  const firm=new URL(resultURL(list,'Brazil',base));
  assert.equal(firm.pathname,'/importtrail/records/hs-090111/');
  assert.deepEqual(Object.fromEntries(firm.searchParams),{year:'2023',origin:'Brazil',firm:list.reason});
  assert.equal(firm.hash,'#matching-firm');
  const country=new URL(resultURL({card,origin:true,reason:'Brazil'},'',base));
  assert.equal(country.hash,'#origins');
  assert.equal(country.search,'?year=2023&origin=Brazil');
  assert.equal(resultURL({card},'',base),base+'records/hs-090111/?year=2023');
});

test('value-only links use Statistics Canada origin codes, never company fragments',()=>{
  assert.equal(resultURL(value,'Brazil',base),base+'origin-share/?code=090112&year=2025&origin=BR');
  assert.equal(resultURL(value,'missing',base),base+'origin-share/?code=090112&year=2025');
  assert.deepEqual(filterResults([list,value],'values'),[value]);
  assert.deepEqual(filterResults([list,value],'lists'),[list]);
  assert.deepEqual(filterResults([value,list],''),[value,list]);
});

test('CSV exports every match, quoted newlines, safe cell prefixes and separate evidence',()=>{
  const rows=[...Array(30).fill(list),{card,reason:' =SUM(5,6)\ncompany'},value];
  const csv=resultCSV(rows,'Brazil',base);
  assert.match(csv,/"090111","2023","Green ""coffee"", beans"/);
  assert.ok(csv.includes('"Brazil","A & B, Montréal, Quebec","11","8","7"'));
  assert.ok(csv.includes("\"' =SUM(5,6)\ncompany\""));
  assert.ok(csv.includes('"Statistics Canada values only","Brazil","","","",""'));
  assert.equal(csv.split('\r\n').length,rows.length+2);
  assert.equal(csv.split(base).length,rows.length+1);
});
