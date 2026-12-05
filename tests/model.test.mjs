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
