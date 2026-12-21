import test from "node:test";
import assert from "node:assert/strict";
import {compareLists,comparisonCSV} from "../web/compare.mjs";

const x=["A Inc.","Toronto","Ontario"],y=["B Co","Vancouver","British Columbia"];
const sample=(firms,options={})=>({firms,national:firms.map((_,i)=>i),origins:{},description:"Coffee",description_source:"ISED",...options});

test("pair exact name, city and province across two lists without merging duplicate occurrences",()=>{
  const older=sample([x,x,y]),newer=sample([x,["B Co","Toronto","Ontario"],[...y.slice(0,2),"BC"],["A INC.","Toronto","Ontario"]]);
  const {groups,counts,wording}=compareLists(older,newer);
  assert.deepEqual(counts,[3,4]);
  assert.equal(wording,"same");
  assert.deepEqual(groups.both,[x]);
  assert.deepEqual(groups.earlier,[x,y]);
  assert.equal(groups.later.length,3);
});

test("a country uses only its own published entries, in that year’s order",()=>{
  const older=sample([x,y],{origins:{Brazil:[1],India:[0]}}),newer=sample([y,x],{origins:{Brazil:[0,1]}});
  const {groups}=compareLists(older,newer,"Brazil");
  assert.deepEqual(groups,{both:[y],later:[x],earlier:[]});
  assert.equal(compareLists(older,newer,"India").groups,null);
  assert.equal(compareLists(older,newer,"constructor").groups,null);
  assert.equal(compareLists(older,sample([])).groups,null);
});

test("flag changed wording and fallback descriptions separately",()=>{
  const earlier=sample([x]);
  assert.equal(compareLists(earlier,sample([x],{description:"Coffee and tea"})).wording,"different");
  const result=compareLists(earlier,sample([x],{description_source:"ISED 2023"}));
  assert.equal(result.wording,"missing");
  assert.deepEqual(result.labels,["Coffee",null]);
});

test("CSV includes both trade years, preserves HS zeroes, escapes cells and refuses missing lists",()=>{
  const earlier=sample([x]),later=sample([[ '=TEST,"quotes"', 'A, B', 'C']]);
  const csv=comparisonCSV(compareLists(earlier,later),["2023","2024"],"","090111");
  assert.equal(csv.split("\r\n").length,4);
  assert.match(csv,/HS 090111/);
  assert.ok(csv.includes(`"'=TEST,""quotes""","A, B","C","No","Yes"`));
  assert.throws(()=>comparisonCSV(compareLists(earlier,sample([])),["2023","2024"],"","090111"));
});

import {possibleVariants} from "../web/compare.mjs";
test("suggest similar spellings separately only when the full place and a single counterpart match",()=>{
  const old=["Café Inc.","Toronto","Ontario"],renamed=["CAFE INC","Toronto","Ontario"];
  const variants=possibleVariants({earlier:[old],later:[renamed]});
  assert.equal(variants.get(old),renamed);
  assert.equal(variants.get(renamed),old);
  assert.equal(possibleVariants({earlier:[old],later:[renamed,renamed]}).size,0);
  assert.equal(possibleVariants({earlier:[old],later:[["Cafe Inc.","Toronto","Ohio"]]}).size,0);
});

import {comparisonLink,listBars} from "../web/compare.mjs";

test("bar lengths share a scale and distinguish unmatched rows from missing lists",()=>{
  const older=sample([x,y]),newer=sample([x,y,x,y]);
  const bars=listBars(compareLists(older,newer));
  assert.deepEqual(bars[0],{total:2,parts:[{group:"both",count:2,width:50}]});
  assert.deepEqual(bars[1],{total:4,parts:[{group:"both",count:2,width:50},{group:"later",count:2,width:50}]});
  assert.deepEqual(listBars(compareLists(older,sample([]))),[]);
  const separate=listBars(compareLists(sample([x]),sample([y])));
  assert.deepEqual(separate.map(row=>row.parts[0].group),["earlier","later"]);
});

test("share URLs support additional years and preserve only comparison choices",()=>{
  const original="https://example.org/importtrail/records/hs-012345/?firm=omit-me#entry=omit-me";
  assert.equal(comparisonLink(original,["2024","2027"],"Trinidad & Tobago","earlier"),
    "https://example.org/importtrail/records/hs-012345/?from=2024&to=2027&origin=Trinidad+%26+Tobago&group=earlier#compare");
  assert.equal(comparisonLink(original,["2023","2026"],""),
    "https://example.org/importtrail/records/hs-012345/?from=2023&to=2026#compare");
});
