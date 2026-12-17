import test from "node:test";
import assert from "node:assert/strict";
import { matches, matchesProduct } from "../web/model.mjs";

test("search matches words within one importer or product, across case and accents", () => {
  const fields = ["Café vert 090111", "Swiss Water Burnaby British Columbia", "Brazil"];
  assert.ok(matchesProduct(fields, "cafe 0901"));
  assert.ok(matchesProduct(fields, "BURNABY swiss"));
  assert.ok(matchesProduct(fields, "Brazil"));
  assert.ok(matchesProduct(fields, ""));
  assert.equal(matchesProduct(fields, "Brazil Burnaby"), false);
  assert.equal(matches("Québec", "<img onerror=alert()>"), false);
});

import { prepareCards, prepareNames, search } from "../web/model.mjs";
test("rank names before company matches and accept dotted customs codes",()=>{
  const cards=prepareCards([["847170","Storage units","Computers","2024",3,4,"hard drives"],
                             ["090111","Green coffee","Food","2024",2,3,""]]);
  const names=prepareNames({"Storage Units Inc, Québec":["090111"],"Brazil":[["090111"]]});
  assert.deepEqual(search(cards,names,"storage","").map(r=>r.card.code),["847170","090111"]);
  assert.equal(search(cards,names,"hard drives","")[0].card.code,"847170");
  assert.equal(search(cards,names,"HS 0901.11","")[0].card.code,"090111");
  assert.equal(search(cards,names,"Brazil","")[0].origin,true);
  assert.equal(search(cards,names,"quebec","")[0].reason,"Storage Units Inc, Québec");
  assert.equal(search(cards,names,"Brazil Quebec","").length,0);
  assert.equal(search(cards,names,"Brazil","Computers").length,0);
});

test("business must appear in the requested product and origin together",()=>{
  const cards=prepareCards([["090111","Green coffee","Food","2024",2,2,"",{"Brazil":1,"Colombia":1}]]);
  const names=prepareNames({"Example Inc, Québec":[{code:"090111",origins:["Colombia"]}],
    "Roaster Inc, Dartmouth":[{code:"090111",origins:["Brazil"]}],"Brazil":[["090111"]]});
  const chosen=q=>search(cards,names,q,"","Brazil");
  assert.equal(chosen("quebec").length,0);
  assert.equal(chosen("Dartmouth")[0].reason,"Roaster Inc, Dartmouth");
  assert.equal(chosen("coffee")[0].card.countries.Brazil,1);
  assert.equal(search(cards,names,"090111","","constructor").length,0);
});

import { prepareValues } from "../web/model.mjs";
test("Supplement missing product and origin lists with values without inventing company relationships",()=>{
  const rows=[["270900","Crude petroleum","Fuels","oil",["US"]],
              ["090111","Green coffee","Food","coffee",["BR","US"]]];
  const index={year:"2024",countries:{US:"United States",BR:"Brazil"},rows};
  const values=prepareValues(index,"2024",2);
  const cards=prepareCards([["090111","Green coffee","Food","2024",1,1,"",{"Brazil":1}]]);
  const names=prepareNames({"Firm A":[{code:"090111",origins:["Brazil"]}]});
  const results=(q,country="",sector="")=>search(cards,names,q,sector,country,values);
  for(const term of ["crude oil","HS 2709.00","270900"])
    assert.equal(results(term,"United States")[0].card.valueOnly,true);
  assert.equal(results("crude oil","Brazil").length,0);
  assert.equal(results("oil","","Food").length,0);
  assert.equal(results("Firm A","United States").length,0);
  assert.equal(results("coffee","United States")[0].card.valueOnly,true);
  assert.equal(results("coffee","Brazil").length,1);
  assert.equal(results("coffee","Brazil")[0].card.national,1);
  assert.throws(()=>prepareValues(index,"2023",2));
  assert.throws(()=>prepareValues(index,"2024",3));
  assert.throws(()=>prepareValues({...index,rows:[rows[0],rows[0]]},"2024",2));
  assert.throws(()=>prepareValues({...index,countries:{US:"United States"}},"2024",2));
});
