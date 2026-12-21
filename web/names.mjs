import { normalize, prepareNames } from './model.mjs';

// A broad query can match nearly the whole annual dictionary. When the caller
// provides the active origin, send only the winning evidence for each HS code
// back from the worker. Preserve search()'s first-hit order, including ties.
export function matchingNames(rows, query, country) {
  let term=normalize(query).trim();
  if (/^hs\s*\d/.test(term)) term=term.slice(2).trim();
  if (/^\d{4}[. -]\d{2}$/.test(term)) term=term.replace(/[. -]/,'');
  if (!term) return [];
  const words=term.split(/\s+/);
  const all=[], best=new Map();
  for (const row of rows) {
    const [text,name,refs]=row;
    if (!words.every(word=>text.includes(word))) continue;
    if (country===undefined) { all.push(row); continue; }
    for (const ref of refs) {
      const origin=Array.isArray(ref);
      if (country && (origin ? country!==name : !ref.origins?.includes(country))) continue;
      const code=origin ? ref[0] : (ref.code??ref);
      if (!best.has(code) || (text===term && best.get(code)[0]!==term)) {
        best.set(code,[text,name,[ref]]);
      }
    }
  }
  return country===undefined ? all : [...best.values()];
}

async function load(year, signal) {
  if (!/^\d{4}$/.test(year)) throw Error('Invalid trade year');
  const url=new URL('./data/names-'+year+'.json',import.meta.url);
  const options={signal,referrerPolicy:'no-referrer'};
  if (typeof DecompressionStream==='function') {
    try {
      const response=await fetch(url.href+'.gz',options);
      if (response.ok) {
        const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
        return await new Response(stream).json();
      }
    } catch (error) {
      if (signal.aborted) throw error;
      // Some hosts decompress the file during delivery. Try the plain JSON.
    }
  }
  const response=await fetch(url,options);
  if (!response.ok) throw Error('Name index unavailable');
  return response.json();
}

// Shared by the module worker and browsers which do not allow workers.
export function createReader(reply) {
  let index, active, edition, controller;
  function close() {
    controller?.abort();
    index=active=edition=controller=undefined;
  }
  async function lookup(request) {
    const {id,year,term,country}=request;
    if (year!==edition) close();
    edition=year;
    active=id;
    if (!index) {
      controller=new AbortController();
      index=load(year,controller.signal).then(data=>{
        if (!data || Array.isArray(data) || typeof data!=='object') throw Error('Invalid name index');
        const rows=prepareNames(data);
        if (!rows.length || rows.some(row=>!Array.isArray(row[2]))) throw Error('Invalid name records');
        return rows;
      });
    }
    try {
      const rows=await index;
      if (active===id) reply({id,rows:matchingNames(rows,term,country)});
    } catch {
      if (active!==id) return;
      close();
      reply({id,error:'Name index unavailable'});
    }
  }
  return {lookup,close};
}

export function createNameSearch() {
  let worker, reader, pending, edition, serial=0;
  let useWorker=typeof Worker==='function';
  function receive({id,rows,error}) {
    if (pending?.request.id!==id) return;
    if (error) pending.reject(Error(error));
    else pending.resolve(rows);
    pending=undefined;
  }
  function close() {
    worker?.terminate();
    reader?.close();
    pending?.resolve([]);
    worker=reader=pending=edition=undefined;
  }
  function local() {
    worker?.terminate();
    worker=undefined;
    useWorker=false;
    if (pending) {
      reader??=createReader(receive);
      reader.lookup(pending.request);
    }
  }
  function lookup(year,term,country) {
    year=String(year);
    if (year!==edition) close();
    if (!/^\d{4}$/.test(year)) return Promise.reject(Error('Invalid trade year'));
    edition=year;
    pending?.resolve([]);
    pending=undefined;
    if (!term.trim()) return Promise.resolve([]);
    const request={id:++serial,year,term,country};
    return new Promise((resolve,reject)=>{
      pending={request,resolve,reject};
      if (!useWorker) return local();
      try {
        if (!worker) {
          const channel=new Worker(new URL('./names-worker.mjs',import.meta.url),{type:'module'});
          worker=channel;
          channel.onmessage=event=>receive(event.data);
          channel.onerror=channel.onmessageerror=event=>{
            event.preventDefault();
            if (channel===worker) local();
          };
        }
        worker.postMessage(request);
      } catch { local(); }
    });
  }
  return {lookup,close};
}
