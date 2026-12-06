import test from 'node:test';
import assert from 'node:assert/strict';
import {examples,security} from '../web/customs-security/model.mjs';
test('same average, different enrolment security',()=>{
 assert.deepEqual(security(examples.steady),{peak:20000,mean:20000,deposit:20000,agreement:10000});
 assert.deepEqual(security(examples.rush),{peak:120000,mean:20000,deposit:120000,agreement:60000});
});
test('per-account floor, cap and invalid histories',()=>{
 assert.equal(security(examples.small).agreement,5000);
 assert.equal(security(examples.small).deposit,3000);
 assert.equal(security(examples.large).agreement,10000000);
 assert.equal(security(Array(12).fill(15000001)).agreement,7500000.5);
 assert.equal(security(Array(12).fill(15000001)).deposit,10000000);
 for(const bad of [[],Array(12).fill(0),Array(12).fill(NaN),Array(12).fill(-1)])assert.equal(security(bad),null);
});
