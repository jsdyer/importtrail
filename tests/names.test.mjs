import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {prepareCards,prepareNames,search} from '../web/model.mjs';
import {createNameSearch,matchingNames} from '../web/names.mjs';

const names={
  'Brazil Coffee Co., Québec':[{code:'090111',origins:['Peru']},{code:'090112',origins:[]}],
  'BRÁZIL':[{code:'090112',origins:['Brazil']}],
  'Brazil':[['090111'],['090112']],
  'Québec Company, Halifax':[{code:'090111',origins:['Brazil']}],
  'HS 090111 Inc.':[{code:'090111',origins:[]}]
};
const rows=prepareNames(names);
const cards=prepareCards(['090111','090112'].map(code=>
  [code,'Beans','Food','2026',4,2,'',{Brazil:2,Peru:1}]));

test('Compact worker results preserve exact hits, accents and country-specific evidence',()=>{
  for (const term of ['b','Brazil','québec','QUEBEC   company','Brazil Halifax','HS 0901.11','coffee','']) {
    for (const origin of ['', 'Brazil', 'Peru', 'Unknown']) {
      const compact=matchingNames(rows,term,origin);
      assert.ok(compact.length<=cards.length);
      assert.deepEqual(search(cards,compact,term,'',origin),search(cards,rows,term,'',origin));
    }
  }
  assert.equal(matchingNames(rows,'brazil').length,3);
  assert.equal(matchingNames(rows,'HS 0901.11')[0][1],'HS 090111 Inc.');
  assert.equal(matchingNames(rows,'quebec','Brazil')[0][1],'Québec Company, Halifax');
  assert.equal(matchingNames(rows,'brazil','')[0][1],'Brazil');
});

test('One compressed request per active year, no term sent, interrupted requests settle',async t=>{
  const requests=[];
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    requests.push(String(url));
    assert.equal(options.referrerPolicy,'no-referrer');
    const compact=[Object.keys(names),[2,1,2,1,1],['090111','090112'],['Peru','Brazil'],
      [0,1,1,0,1,0,0],[1,0,1,-1,-1,1,0],[0,1,1]];
    return new Response(gzipSync(JSON.stringify(compact)));
  });
  const worker=createNameSearch();
  const first=worker.lookup(2026,'secret word','');
  const next=worker.lookup('2026','quebec','Brazil');
  assert.deepEqual(await first,[]);
  assert.deepEqual(await next,matchingNames(rows,'quebec','Brazil'));
  assert.deepEqual(await worker.lookup('2026','brazil'),matchingNames(rows,'brazil'));
  assert.equal(requests.length,1);
  assert.match(requests[0],/\/data\/names-2026\.compact\.gz$/);
  const changing=worker.lookup(2027,'brazil','');
  worker.close();
  assert.deepEqual(await changing,[]);
  await assert.rejects(worker.lookup('../2025','invalid'),/Invalid trade year/);
  assert.equal(requests.length,2);
  assert.deepEqual(await worker.lookup(2026,' '),[]);
  assert.equal(requests.length,2);
});

test('If compression or a worker is unavailable, read plain JSON and recover from a failed load',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  class BlockedWorker {
    postMessage(){queueMicrotask(()=>this.onerror({preventDefault(){}}));}
    terminate(){}
  }
  globalThis.Worker=BlockedWorker;
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'Worker',original);
    else delete globalThis.Worker;
  });
  let unavailable=true;
  t.mock.method(globalThis,'fetch',async url=>
    unavailable || String(url).endsWith('.gz') ? new Response('',{status:503}) : Response.json(names));
  const worker=createNameSearch();
  await assert.rejects(worker.lookup('2024','quebec'),/unavailable/);
  unavailable=false;
  assert.deepEqual(await worker.lookup('2024','quebec'),matchingNames(rows,'quebec'));
  worker.close();
});

test('A late worker message cannot replace a result from the new edition',async t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  const messages=[];
  class DelayedWorker {
    postMessage(request){messages.push(rows=>this.onmessage({data:{id:request.id,rows}}));}
    terminate(){}
  }
  globalThis.Worker=DelayedWorker;
  t.after(()=>{
    if (original) Object.defineProperty(globalThis,'Worker',original);
    else delete globalThis.Worker;
  });
  const worker=createNameSearch();
  const older=worker.lookup('2023','Brazil');
  const current=worker.lookup('2024','Brazil');
  messages[0](['old']);
  messages[1](['new']);
  assert.deepEqual(await older,[]);
  assert.deepEqual(await current,['new']);
  worker.close();
});
