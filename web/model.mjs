export function normalize(value) {
  return String(value).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

export function matches(value, query) {
  const text = normalize(value);
  return normalize(query).trim().split(/\s+/).every(token => text.includes(token));
}

export function matchesProduct(fields, query) {
  return fields.some(field => matches(field, query));
}

// Only search within one field group. Joining a city to an unrelated origin would
// imply a trading relationship the national list cannot establish.
export function prepareCards(rows) {
  return rows.map(([code,name,sector,year,national,origins,keywords,countries={}]) => ({
    code,name,sector,year,national,origins,countries,
    text: normalize([code,name,sector,year,keywords].join(" ")),
    title: normalize(name)
  }));
}
export function prepareNames(rows) {
  return Object.entries(rows).map(([name,refs]) => [normalize(name),name,refs]);
}
export function prepareValues(data,year,expected) {
  if(data.year!==year||data.rows.length!==expected)throw Error("Incomplete value search");
  const seen=new Set();
  return data.rows.map(([code,name,sector,keywords,ids])=>{
    if(!/^\d{6}$/.test(code)||seen.has(code)||!ids.length)throw Error("Invalid trade product");
    seen.add(code);
    const countries=Object.fromEntries(ids.map(id=>{
      if(!Object.hasOwn(data.countries,id))throw Error("Unknown trade origin");
      return [data.countries[id],id];
    }));
    return {code,name,sector,year,countries,valueOnly:true,
      title:normalize(name),text:normalize([code,name,sector,year,keywords].join(" "))};
  });
}
export function search(cards,names,query,sector,country="",values=[]) {
  let term = normalize(query).trim();
  if (/^hs\s*\d/i.test(term)) term=term.slice(2).trim();
  if (/^\d{4}[. -]\d{2}$/.test(term)) term=term.replace(/[. -]/,"");
  const words=term.split(/\s+/);
  const has=text=>words.every(word=>text.includes(word));
  const matches=new Map();
  const byCode=new Map();
  for(const card of cards) {
    if(sector && card.sector!==sector) continue;
    if(country && !Object.hasOwn(card.countries,country))continue;
    byCode.set(card.code,card);
    if(has(card.text)){
      const rank=card.code===term||card.title===term?0:card.code.startsWith(term)||has(card.title)?1:2;
      matches.set(card.code,{card,rank});
    }
  }
  if(term) for(const [text,name,refs] of names) {
    if(!has(text)) continue;
    for(const ref of refs) {
      const origin=Array.isArray(ref),code=origin?ref[0]:(ref.code??ref);
      // Never infer that a firm's product was sourced from every listed country.
      if(country&&(origin?country!==name:!ref.origins?.includes(country)))continue;
      if(!byCode.has(code)) continue;
      const rank=text===term?3:4;
      if(matches.has(code)&&matches.get(code).rank<=rank) continue;
      matches.set(code,{card:byCode.get(code),rank,reason:name,origin});
    }
  }
  // Keep importer results primary. Never use a value observation as evidence
  // of company membership in a product or country list.
  for(const card of values){
    if(matches.has(card.code) || (sector && card.sector!==sector))continue;
    if(country && !Object.hasOwn(card.countries,country))continue;
    if(!has(card.text))continue;
    const rank=card.code===term||card.title===term?0:card.code.startsWith(term)||has(card.title)?1:2;
    // A match on Statistics Canada's description can still have an ISED
    // report under a different title. Keep that route when it is available.
    matches.set(card.code,{card:byCode.get(card.code)??card,rank});
  }
  return [...matches.values()].sort((a,b)=>a.rank-b.rank||a.card.name.localeCompare(b.card.name));
}
