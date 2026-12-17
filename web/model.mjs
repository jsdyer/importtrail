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
export function search(cards,names,query,sector,country="") {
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
  return [...matches.values()].sort((a,b)=>a.rank-b.rank||a.card.name.localeCompare(b.card.name));
}
