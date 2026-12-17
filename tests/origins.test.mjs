import assert from 'node:assert/strict';
import test from 'node:test';
import {check,compare,csv,handoff,matchOrigin,pct,ranking} from '../web/origin-share/model.mjs';

const countries={BR:"Brazil",CO:"Colombia",US:"United States of America",ZX:"Unknown or unspecified",CA:"Canada"};
const years={2022:countries,2024:countries,2025:countries};
const values={
  2022:["Coffee",100,{BR:10,CO:90}],
  2024:["Coffee",200,{BR:40,CO:100,ZX:20,CA:40}],
  2025:["Different description",250,{BR:5,CO:245}],
};

test("Use every origin and compute percentage point changes before rounding",()=>{
  assert.equal(check(values,years),values);
  assert.equal(compare(values,"2022","2024","BR").change,10);
  assert.equal(compare(values,"2022","2024","BR").share,20);
  assert.deepEqual(ranking(values,"2022","2024").map(x=>x.id),["CO","BR","CA","ZX"]);
  assert.equal(compare(values,"2022","2024","CA").change,null);
  assert.equal(compare(values,"2022","2025","BR").change,null);
  assert.equal(pct(0,10),0);
  assert.equal(pct(0,0),null);
  assert.equal(pct(-1,10),null);
  assert.throws(()=>check({2022:["Coffee",101,{BR:10,CO:90}]},years));
  assert.throws(()=>check({2022:["Coffee",100,{AA:100}]},years));
});

test("Cross-tool context preserves six digits, trade year and origin",()=>{
  assert.equal(matchOrigin(years,["BR"],"brazil"),"BR");
  assert.equal(matchOrigin(years,["US"],"United States"),"US");
  assert.equal(matchOrigin(years,["US"],"Unknown"),undefined);
  const record={path:"records/hs-090111/",origins:{BR:"Brazil"}};
  const {listing,duty}=handoff("090111","2024","BR","Brazil",record);
  assert.equal(listing,"../records/hs-090111/?year=2024&origin=Brazil#origins");
  assert.equal(duty,"https://coolcode.ca/dutycheck/?code=090111&origin=Brazil&year=2024&classification=HS2022");
  assert.equal(handoff("090111","2024","ZX","Unknown",record).duty,null);
  assert.equal(handoff("090111","2024","US","United States",record).matched,false);
  assert.equal(handoff("090111","2025","US","United States",null).listing,null);
});

test("Download preserves explicit source and does not fill missing figures with zero",()=>{
  const rows=csv("090111",values,years,"2022");
  assert.ok(rows.includes('"2022","HS2022","090111","Coffee","CA","Canada","","100",""'));
  assert.ok(rows.includes('"2024","HS2022","090111","Coffee","BR","Brazil","40","200","20","2022","10"'));
  assert.ok(rows.includes("CIMT-CICM_Imp_2024.zip"));
});
